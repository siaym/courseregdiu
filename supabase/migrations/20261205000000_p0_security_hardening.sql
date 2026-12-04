-- ==============================================================================
-- Migration: 20261205000000_p0_security_hardening.sql
-- Description:
--   Comprehensive P0 Security Hardening:
--   1. Revoke blanket anon/PUBLIC routine execution & harden resolve_profile_by_email.
--   2. Remove auth.uid() fallback for orphan accounts in get_current_profile_id().
--   3. Enforce strict role-based & relationship authorization in atomic section RPCs
--      (enroll_section_atomic, drop_section_atomic, switch_section_atomic) + search_path.
--   4. Make registrations.advisor_id server-derived from advisor_assignments and
--      immutable for students; remove reliance on student-editable advisor_id in RLS.
--   5. Restore strict column-level protection on public.profiles via RLS + trigger.
--   6. Pin search_path = public, pg_temp on all SECURITY DEFINER functions.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. REVOKE BLANKET ROUTINE GRANTS FROM PUBLIC & ANON
-- ------------------------------------------------------------------------------

REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM anon;

-- ------------------------------------------------------------------------------
-- 2. HARDEN IDENTITY & ROLE RESOLVER HELPERS
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_current_profile_id()
RETURNS UUID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
SET row_security = off
AS $$
DECLARE
    v_profile_id UUID;
    v_jwt_email TEXT;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN NULL;
    END IF;

    -- 1. Direct match: auth.uid() is the canonical profile.id
    SELECT id INTO v_profile_id FROM public.profiles WHERE id = auth.uid();
    IF v_profile_id IS NOT NULL THEN
        RETURN v_profile_id;
    END IF;

    -- 2. Linked identity: personal Google auth account linked in authorized_emails
    SELECT profile_id INTO v_profile_id
    FROM public.authorized_emails
    WHERE auth_user_id = auth.uid() AND is_active = true
    LIMIT 1;
    IF v_profile_id IS NOT NULL THEN
        RETURN v_profile_id;
    END IF;

    -- 3. Match by verified email in JWT token
    v_jwt_email := TRIM(LOWER(COALESCE(auth.jwt() ->> 'email', '')));
    IF v_jwt_email <> '' THEN
        SELECT profile_id INTO v_profile_id
        FROM public.authorized_emails
        WHERE email = v_jwt_email AND is_active = true
        LIMIT 1;
        IF v_profile_id IS NOT NULL THEN
            RETURN v_profile_id;
        END IF;
    END IF;

    -- Do NOT fall back to auth.uid() when no canonical profile exists
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_current_user_role()
RETURNS user_role
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
SET row_security = off
AS $$
DECLARE
    v_role user_role;
    v_prof_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN NULL;
    END IF;

    v_prof_id := public.get_current_profile_id();
    IF v_prof_id IS NULL THEN
        RETURN NULL;
    END IF;

    SELECT role INTO v_role FROM public.profiles WHERE id = v_prof_id;
    RETURN v_role;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_current_user_department()
RETURNS VARCHAR(10)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
SET row_security = off
AS $$
DECLARE
    v_dept VARCHAR(10);
    v_prof_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN NULL;
    END IF;

    v_prof_id := public.get_current_profile_id();
    IF v_prof_id IS NULL THEN
        RETURN NULL;
    END IF;

    SELECT department_code INTO v_dept FROM public.profiles WHERE id = v_prof_id;
    RETURN v_dept;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_assigned_advisor_or_advisee(p_user_a UUID, p_user_b UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
SET row_security = off
AS $$
BEGIN
    IF p_user_a IS NULL OR p_user_b IS NULL THEN
        RETURN FALSE;
    END IF;

    RETURN EXISTS (
        SELECT 1 FROM public.advisor_assignments aa
        WHERE aa.is_active = true
          AND (
              (aa.advisor_id = p_user_a AND aa.student_id = p_user_b)
              OR (aa.student_id = p_user_a AND aa.advisor_id = p_user_b)
          )
    );
END;
$$;

-- ------------------------------------------------------------------------------
-- 3. HARDEN RESOLVE_PROFILE_BY_EMAIL RPC (NO ANON, NO EMPTY-JWT BYPASS)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.resolve_profile_by_email(p_email TEXT)
RETURNS TABLE (
    profile_id UUID,
    full_name TEXT,
    diu_id VARCHAR(30),
    role user_role,
    email_type VARCHAR(32),
    is_authorized BOOLEAN,
    deactivation_reason TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
SET row_security = off
AS $$
DECLARE
    v_norm_email TEXT;
    v_caller_role user_role;
    v_caller_jwt_email TEXT;
    v_auth_record RECORD;
    v_profile RECORD;
BEGIN
    v_norm_email := TRIM(LOWER(COALESCE(p_email, '')));
    v_caller_role := public.get_current_user_role();
    v_caller_jwt_email := TRIM(LOWER(COALESCE(auth.jwt() ->> 'email', '')));

    -- Strict Authorization Guard: Reject unauthenticated callers and non-admin callers
    -- without a matching verified JWT email.
    IF current_user <> 'service_role' THEN
        IF auth.uid() IS NULL THEN
            RAISE EXCEPTION 'Authentication required to resolve email identity.';
        END IF;

        IF v_caller_role IS DISTINCT FROM 'admin' THEN
            IF v_caller_jwt_email = '' OR v_norm_email <> v_caller_jwt_email THEN
                RAISE EXCEPTION 'Access denied: You can only resolve your own authenticated email identity.';
            END IF;
        END IF;
    END IF;

    SELECT * INTO v_auth_record FROM public.authorized_emails ae WHERE ae.email = v_norm_email;

    IF FOUND THEN
        SELECT * INTO v_profile FROM public.profiles p WHERE p.id = v_auth_record.profile_id;
        IF v_auth_record.is_active = false THEN
            RETURN QUERY SELECT
                v_profile.id,
                v_profile.full_name,
                v_profile.diu_id,
                v_profile.role,
                v_auth_record.email_type,
                false,
                'Account authorization has been deactivated by administrator'::TEXT;
            RETURN;
        END IF;

        RETURN QUERY SELECT
            v_profile.id,
            v_profile.full_name,
            v_profile.diu_id,
            v_profile.role,
            v_auth_record.email_type,
            true,
            NULL::TEXT;
        RETURN;
    END IF;

    IF v_norm_email LIKE '%@diu.edu.bd' THEN
        SELECT * INTO v_profile FROM public.profiles p WHERE p.email = v_norm_email;
        IF FOUND THEN
            RETURN QUERY SELECT
                v_profile.id,
                v_profile.full_name,
                v_profile.diu_id,
                v_profile.role,
                'primary_diu'::VARCHAR(32),
                true,
                NULL::TEXT;
            RETURN;
        ELSE
            RETURN QUERY SELECT
                NULL::UUID,
                NULL::TEXT,
                NULL::VARCHAR(30),
                'student'::user_role,
                'primary_diu'::VARCHAR(32),
                true,
                NULL::TEXT;
            RETURN;
        END IF;
    END IF;

    RETURN QUERY SELECT
        NULL::UUID,
        NULL::TEXT,
        NULL::VARCHAR(30),
        NULL::user_role,
        'unregistered_personal'::VARCHAR(32),
        false,
        'Personal email address is not authorized for institutional registration'::TEXT;
    RETURN;
END;
$$;

-- ------------------------------------------------------------------------------
-- 4. HARDEN PROFILES COLUMN PROTECTION (RLS + TRIGGER + ONBOARDING RPC)
-- ------------------------------------------------------------------------------

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile with strict column boundaries" ON public.profiles;

CREATE POLICY "Users can update own profile with strict column boundaries"
    ON public.profiles FOR UPDATE
    USING (public.get_current_profile_id() = id)
    WITH CHECK (
        public.get_current_profile_id() = id
        AND (
            public.get_current_user_role() = 'admin'
            OR (
                role = (SELECT p.role FROM public.profiles p WHERE p.id = public.get_current_profile_id())
                AND (cgpa IS NOT DISTINCT FROM (SELECT p.cgpa FROM public.profiles p WHERE p.id = public.get_current_profile_id()))
                AND (completed_credits IS NOT DISTINCT FROM (SELECT p.completed_credits FROM public.profiles p WHERE p.id = public.get_current_profile_id()))
                AND (batch IS NOT DISTINCT FROM (SELECT p.batch FROM public.profiles p WHERE p.id = public.get_current_profile_id()))
                AND (department_code IS NOT DISTINCT FROM (SELECT p.department_code FROM public.profiles p WHERE p.id = public.get_current_profile_id()))
                AND (email IS NOT DISTINCT FROM (SELECT p.email FROM public.profiles p WHERE p.id = public.get_current_profile_id()))
                AND (onboarding_completed IS NOT DISTINCT FROM (SELECT p.onboarding_completed FROM public.profiles p WHERE p.id = public.get_current_profile_id()))
            )
        )
    );

CREATE OR REPLACE FUNCTION public.check_profile_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
SET row_security = off
AS $$
BEGIN
    -- Service role and admin are exempted from column restrictions
    IF current_user = 'service_role' OR public.get_current_user_role() = 'admin' THEN
        RETURN NEW;
    END IF;

    -- Non-admin users cannot alter role, academic metrics, department, or email
    IF OLD.role IS DISTINCT FROM NEW.role THEN
        RAISE EXCEPTION 'Privilege escalation violation: User cannot modify profile role.';
    END IF;

    IF OLD.cgpa IS DISTINCT FROM NEW.cgpa OR OLD.completed_credits IS DISTINCT FROM NEW.completed_credits THEN
        RAISE EXCEPTION 'Academic record violation: CGPA and completed credits are university-controlled.';
    END IF;

    IF OLD.department_code IS DISTINCT FROM NEW.department_code THEN
        RAISE EXCEPTION 'Security violation: department_code can only be modified by an administrator.';
    END IF;

    IF OLD.email IS DISTINCT FROM NEW.email THEN
        RAISE EXCEPTION 'Security violation: primary email cannot be modified directly.';
    END IF;

    -- Batch, onboarding_completed, and diu_id may only be set via the trusted onboarding RPC
    IF current_setting('app.trusted_onboarding', true) IS DISTINCT FROM 'true' THEN
        IF OLD.batch IS DISTINCT FROM NEW.batch THEN
            RAISE EXCEPTION 'Security violation: batch cannot be modified directly.';
        END IF;

        IF OLD.onboarding_completed IS DISTINCT FROM NEW.onboarding_completed THEN
            RAISE EXCEPTION 'Security violation: onboarding_completed cannot be modified directly.';
        END IF;

        IF OLD.diu_id IS DISTINCT FROM NEW.diu_id THEN
            RAISE EXCEPTION 'Identity violation: DIU Student ID can only be set through onboarding or by an administrator.';
        END IF;
    ELSE
        -- Even inside trusted onboarding, once completed it cannot alter verified DIU ID
        IF OLD.onboarding_completed = true AND OLD.diu_id IS DISTINCT FROM NEW.diu_id THEN
            RAISE EXCEPTION 'Identity violation: Verified DIU Student ID cannot be modified without Registrar approval.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_student_onboarding(
    p_full_name TEXT,
    p_diu_id TEXT,
    p_batch TEXT
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
SET row_security = off
AS $$
DECLARE
    v_user_id UUID;
    v_existing_id UUID;
    v_already_onboarded BOOLEAN;
BEGIN
    v_user_id := public.get_current_profile_id();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
    END IF;

    SELECT onboarding_completed INTO v_already_onboarded
    FROM public.profiles
    WHERE id = v_user_id;

    IF v_already_onboarded = true THEN
        RETURN jsonb_build_object('success', false, 'error', 'Onboarding has already been completed for this profile.');
    END IF;

    -- Unified DIU Student ID regex format: Semester-Dept-Roll (e.g. 211-15-456 or 221-15-12345)
    IF p_diu_id !~ '^\d{3}-\d{2}-\d{3,6}$' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid DIU Student ID format. Expected format: XXX-XX-XXX (e.g. 211-15-456 or 221-15-12345)');
    END IF;

    SELECT id INTO v_existing_id FROM public.profiles WHERE diu_id = p_diu_id AND id <> v_user_id;
    IF v_existing_id IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'DIU Student ID is already registered to another account.');
    END IF;

    PERFORM set_config('app.trusted_onboarding', 'true', true);

    UPDATE public.profiles
    SET
        full_name = p_full_name,
        diu_id = p_diu_id,
        batch = p_batch,
        onboarding_completed = true,
        updated_at = timezone('utc'::text, now())
    WHERE id = v_user_id;

    RETURN jsonb_build_object('success', true);
END;
$$;

-- ------------------------------------------------------------------------------
-- 5. PROTECT REGISTRATIONS.ADVISOR_ID & ENFORCE AUTHORITATIVE ADVISOR ASSIGNMENT
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.enforce_registration_advisor_on_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
SET row_security = off
AS $$
DECLARE
    v_role user_role;
    v_assigned_advisor_id UUID;
BEGIN
    IF current_user = 'service_role' THEN
        RETURN NEW;
    END IF;

    v_role := public.get_current_user_role();
    IF v_role = 'admin' THEN
        RETURN NEW;
    END IF;

    -- Derive advisor_id strictly from active advisor_assignments, ignoring client-supplied advisor_id
    SELECT aa.advisor_id INTO v_assigned_advisor_id
    FROM public.advisor_assignments aa
    WHERE aa.student_id = NEW.student_id
      AND aa.semester_id = NEW.semester_id
      AND aa.is_active = true
    ORDER BY aa.created_at DESC
    LIMIT 1;

    NEW.advisor_id := v_assigned_advisor_id;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_registration_advisor_on_insert ON public.registrations;
CREATE TRIGGER trg_enforce_registration_advisor_on_insert
    BEFORE INSERT ON public.registrations
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_registration_advisor_on_insert();

CREATE OR REPLACE FUNCTION public.check_registration_state_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
SET row_security = off
AS $$
DECLARE
    v_role user_role;
    v_profile_id UUID;
BEGIN
    IF current_user = 'service_role' THEN
        RETURN NEW;
    END IF;

    v_role := public.get_current_user_role();
    v_profile_id := public.get_current_profile_id();

    IF v_role = 'admin' THEN
        RETURN NEW;
    END IF;

    IF v_profile_id IS NULL OR v_role IS NULL THEN
        RAISE EXCEPTION 'Access denied: Valid institutional profile and role required.';
    END IF;

    -- Immutability of core student and semester associations
    IF OLD.student_id IS DISTINCT FROM NEW.student_id THEN
        RAISE EXCEPTION 'Integrity violation: student_id cannot be modified.';
    END IF;
    IF OLD.semester_id IS DISTINCT FROM NEW.semester_id THEN
        RAISE EXCEPTION 'Integrity violation: semester_id cannot be modified.';
    END IF;

    -- Student state machine constraints
    IF v_role = 'student' THEN
        IF OLD.student_id <> v_profile_id THEN
            RAISE EXCEPTION 'Access denied: You can only update your own registration.';
        END IF;

        IF OLD.advisor_id IS DISTINCT FROM NEW.advisor_id THEN
            RAISE EXCEPTION 'Security violation: Students cannot modify assigned advisor.';
        END IF;

        IF NEW.status = 'approved' THEN
            RAISE EXCEPTION 'Security violation: Students cannot approve their own registration application.';
        END IF;

        IF OLD.status NOT IN ('draft', 'rejected') AND NEW.status <> OLD.status THEN
            RAISE EXCEPTION 'State violation: Submitted registrations can only be modified if returned for revision.';
        END IF;

        IF OLD.advisor_notes IS DISTINCT FROM NEW.advisor_notes OR OLD.reviewed_at IS DISTINCT FROM NEW.reviewed_at THEN
            RAISE EXCEPTION 'Security violation: Students cannot modify advisor review notes or review timestamps.';
        END IF;

        RETURN NEW;
    END IF;

    -- Advisor state machine constraints
    IF v_role = 'advisor' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.advisor_assignments aa
            WHERE aa.advisor_id = v_profile_id
              AND aa.student_id = OLD.student_id
              AND aa.semester_id = OLD.semester_id
              AND aa.is_active = true
        ) THEN
            RAISE EXCEPTION 'Access denied: You are not the assigned advisor for this student.';
        END IF;

        IF OLD.advisor_id IS DISTINCT FROM NEW.advisor_id THEN
            RAISE EXCEPTION 'Security violation: Advisor cannot reassign registration advisor_id.';
        END IF;

        IF OLD.status <> 'pending_advisor' AND NEW.status <> OLD.status THEN
            RAISE EXCEPTION 'State violation: Advisors can only transition registrations currently pending review.';
        END IF;

        IF NEW.status NOT IN ('approved', 'rejected', 'pending_advisor') THEN
            RAISE EXCEPTION 'Invalid status transition: Advisor can only approve or return for revision.';
        END IF;

        IF OLD.payment_cleared IS DISTINCT FROM NEW.payment_cleared OR OLD.submitted_at IS DISTINCT FROM NEW.submitted_at THEN
            RAISE EXCEPTION 'Security violation: Advisor cannot modify student payment clearance or submission timestamp.';
        END IF;

        RETURN NEW;
    END IF;

    -- Department head may act only for students in their department
    IF v_role = 'department_head' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = OLD.student_id
              AND p.department_code = public.get_current_user_department()
        ) THEN
            RAISE EXCEPTION 'Access denied: Student is outside your department.';
        END IF;
        RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Access denied: Unauthorized role for registration update.';
END;
$$;

-- Reconcile registrations RLS policies to use canonical get_current_profile_id() and advisor_assignments
DROP POLICY IF EXISTS "Advisors can view assigned student registrations" ON public.registrations;
CREATE POLICY "Advisors can view assigned student registrations"
    ON public.registrations FOR SELECT
    USING (
        public.get_current_user_role() = 'advisor'
        AND EXISTS (
            SELECT 1 FROM public.advisor_assignments aa
            WHERE aa.advisor_id = public.get_current_profile_id()
              AND aa.student_id = registrations.student_id
              AND aa.semester_id = registrations.semester_id
              AND aa.is_active = true
        )
    );

DROP POLICY IF EXISTS "Students can only insert draft registrations" ON public.registrations;
CREATE POLICY "Students can only insert draft registrations"
    ON public.registrations FOR INSERT
    WITH CHECK (
        public.get_current_profile_id() = student_id
        AND status = 'draft'
    );

DROP POLICY IF EXISTS "Students can update their own draft registrations" ON public.registrations;
CREATE POLICY "Students can update their own draft registrations"
    ON public.registrations FOR UPDATE
    USING (
        student_id = public.get_current_profile_id()
        AND status IN ('draft', 'rejected')
    )
    WITH CHECK (
        student_id = public.get_current_profile_id()
        AND status IN ('draft', 'pending_advisor')
    );

DROP POLICY IF EXISTS "Advisors can update assigned pending registrations" ON public.registrations;
CREATE POLICY "Advisors can update assigned pending registrations"
    ON public.registrations FOR UPDATE
    USING (
        public.get_current_user_role() = 'advisor'
        AND EXISTS (
            SELECT 1 FROM public.advisor_assignments aa
            WHERE aa.advisor_id = public.get_current_profile_id()
              AND aa.student_id = registrations.student_id
              AND aa.semester_id = registrations.semester_id
              AND aa.is_active = true
        )
        AND status = 'pending_advisor'
    )
    WITH CHECK (
        public.get_current_user_role() = 'advisor'
        AND status IN ('approved', 'rejected', 'pending_advisor')
    );

-- Reconcile registration_items RLS policies to prevent unassigned advisors or non-draft student edits
DROP POLICY IF EXISTS "Students can modify items in draft registrations" ON public.registration_items;
DROP POLICY IF EXISTS "Students can modify items only in draft registrations" ON public.registration_items;
CREATE POLICY "Students can modify items only in draft registrations"
    ON public.registration_items FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.registrations r
            WHERE r.id = registration_items.registration_id
              AND r.student_id = public.get_current_profile_id()
              AND r.status IN ('draft', 'rejected')
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.registrations r
            WHERE r.id = registration_items.registration_id
              AND r.student_id = public.get_current_profile_id()
              AND r.status IN ('draft', 'rejected')
        )
    );

-- ------------------------------------------------------------------------------
-- 6. HARDEN ATOMIC SECTION RPCS (EXPLICIT ROLE AUTHORIZATION + RELATIONSHIP CHECKS)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.enroll_section_atomic(
    p_registration_id UUID,
    p_section_id UUID
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
SET row_security = off
AS $$
DECLARE
    v_profile_id UUID;
    v_role user_role;
    v_reg public.registrations%ROWTYPE;
    v_section public.sections%ROWTYPE;
    v_item_id UUID;
    v_existing_item public.registration_items%ROWTYPE;
    v_existing_course_item RECORD;
BEGIN
    v_profile_id := public.get_current_profile_id();
    v_role := public.get_current_user_role();

    IF v_profile_id IS NULL OR v_role IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication and valid profile required');
    END IF;

    -- 1. Fetch registration
    SELECT * INTO v_reg FROM public.registrations WHERE id = p_registration_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Registration application not found');
    END IF;

    -- 2. Explicit role-based authorization
    IF v_role = 'student' THEN
        IF v_reg.student_id <> v_profile_id OR v_reg.status NOT IN ('draft', 'rejected') THEN
            RETURN jsonb_build_object('success', false, 'error', 'Access denied or invalid registration status: ' || v_reg.status);
        END IF;
    ELSIF v_role = 'advisor' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.advisor_assignments aa
            WHERE aa.advisor_id = v_profile_id
              AND aa.student_id = v_reg.student_id
              AND aa.semester_id = v_reg.semester_id
              AND aa.is_active = true
        ) OR v_reg.status <> 'pending_advisor' THEN
            RETURN jsonb_build_object('success', false, 'error', 'Access denied: Not assigned advisor or registration not pending review');
        END IF;
    ELSIF v_role = 'department_head' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = v_reg.student_id
              AND p.department_code = public.get_current_user_department()
        ) THEN
            RETURN jsonb_build_object('success', false, 'error', 'Access denied: Student is outside your department');
        END IF;
    ELSIF v_role = 'admin' THEN
        NULL;
    ELSE
        RETURN jsonb_build_object('success', false, 'error', 'Unauthorized role');
    END IF;

    -- 3. Concurrency Lock: Acquire exclusive row lock on the section
    SELECT * INTO v_section
    FROM public.sections
    WHERE id = p_section_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Section not found');
    END IF;

    IF v_section.semester_id IS DISTINCT FROM v_reg.semester_id THEN
        RETURN jsonb_build_object('success', false, 'error', 'Section does not belong to the registration semester');
    END IF;

    -- 4. Check for existing enrollment in this exact section
    SELECT * INTO v_existing_item
    FROM public.registration_items
    WHERE registration_id = p_registration_id AND section_id = p_section_id;

    IF FOUND THEN
        RETURN jsonb_build_object('success', true, 'message', 'Already enrolled in this section');
    END IF;

    -- 5. Check for duplicate course enrollment
    SELECT ri.id, s.section_number INTO v_existing_course_item
    FROM public.registration_items ri
    JOIN public.sections s ON s.id = ri.section_id
    WHERE ri.registration_id = p_registration_id
      AND s.course_id = v_section.course_id
      AND ri.status = 'enrolled'
    LIMIT 1;

    IF FOUND THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Already enrolled in Section ' || v_existing_course_item.section_number || ' for this course. Switch section instead.'
        );
    END IF;

    -- 6. Strict Capacity Enforcement Under Concurrency
    IF v_section.enrolled_count >= v_section.capacity THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Section ' || v_section.section_number || ' is fully enrolled (' || v_section.capacity || '/' || v_section.capacity || ' seats taken)'
        );
    END IF;

    -- 7. Atomic Seat Reservation & Item Insertion
    UPDATE public.sections
    SET enrolled_count = enrolled_count + 1
    WHERE id = p_section_id;

    INSERT INTO public.registration_items (
        id,
        registration_id,
        section_id,
        status,
        created_at
    )
    VALUES (
        gen_random_uuid(),
        p_registration_id,
        p_section_id,
        'enrolled',
        timezone('utc'::text, now())
    )
    RETURNING id INTO v_item_id;

    RETURN jsonb_build_object(
        'success', true,
        'item_id', v_item_id,
        'enrolled_count', v_section.enrolled_count + 1,
        'capacity', v_section.capacity
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.drop_section_atomic(
    p_registration_id UUID,
    p_section_id UUID
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
SET row_security = off
AS $$
DECLARE
    v_profile_id UUID;
    v_role user_role;
    v_reg public.registrations%ROWTYPE;
BEGIN
    v_profile_id := public.get_current_profile_id();
    v_role := public.get_current_user_role();

    IF v_profile_id IS NULL OR v_role IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication and valid profile required');
    END IF;

    SELECT * INTO v_reg FROM public.registrations WHERE id = p_registration_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Registration application not found');
    END IF;

    IF v_role = 'student' THEN
        IF v_reg.student_id <> v_profile_id OR v_reg.status NOT IN ('draft', 'rejected') THEN
            RETURN jsonb_build_object('success', false, 'error', 'Access denied or invalid registration status: ' || v_reg.status);
        END IF;
    ELSIF v_role = 'advisor' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.advisor_assignments aa
            WHERE aa.advisor_id = v_profile_id
              AND aa.student_id = v_reg.student_id
              AND aa.semester_id = v_reg.semester_id
              AND aa.is_active = true
        ) OR v_reg.status <> 'pending_advisor' THEN
            RETURN jsonb_build_object('success', false, 'error', 'Access denied: Not assigned advisor or registration not pending review');
        END IF;
    ELSIF v_role = 'department_head' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = v_reg.student_id
              AND p.department_code = public.get_current_user_department()
        ) THEN
            RETURN jsonb_build_object('success', false, 'error', 'Access denied: Student is outside your department');
        END IF;
    ELSIF v_role = 'admin' THEN
        NULL;
    ELSE
        RETURN jsonb_build_object('success', false, 'error', 'Unauthorized role');
    END IF;

    -- Acquire exclusive row lock
    PERFORM 1 FROM public.sections WHERE id = p_section_id FOR UPDATE;

    DELETE FROM public.registration_items
    WHERE registration_id = p_registration_id AND section_id = p_section_id;

    IF FOUND THEN
        UPDATE public.sections
        SET enrolled_count = GREATEST(0, enrolled_count - 1)
        WHERE id = p_section_id;
    END IF;

    RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.switch_section_atomic(
    p_registration_id UUID,
    p_old_section_id UUID,
    p_new_section_id UUID
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
SET row_security = off
AS $$
DECLARE
    v_profile_id UUID;
    v_role user_role;
    v_reg public.registrations%ROWTYPE;
    v_old_section public.sections%ROWTYPE;
    v_new_section public.sections%ROWTYPE;
    v_first_id UUID;
    v_second_id UUID;
BEGIN
    v_profile_id := public.get_current_profile_id();
    v_role := public.get_current_user_role();

    IF v_profile_id IS NULL OR v_role IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication and valid profile required');
    END IF;

    SELECT * INTO v_reg FROM public.registrations WHERE id = p_registration_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Registration application not found');
    END IF;

    IF v_role = 'student' THEN
        IF v_reg.student_id <> v_profile_id OR v_reg.status NOT IN ('draft', 'rejected') THEN
            RETURN jsonb_build_object('success', false, 'error', 'Access denied or invalid registration status: ' || v_reg.status);
        END IF;
    ELSIF v_role = 'advisor' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.advisor_assignments aa
            WHERE aa.advisor_id = v_profile_id
              AND aa.student_id = v_reg.student_id
              AND aa.semester_id = v_reg.semester_id
              AND aa.is_active = true
        ) OR v_reg.status <> 'pending_advisor' THEN
            RETURN jsonb_build_object('success', false, 'error', 'Access denied: Not assigned advisor or registration not pending review');
        END IF;
    ELSIF v_role = 'department_head' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = v_reg.student_id
              AND p.department_code = public.get_current_user_department()
        ) THEN
            RETURN jsonb_build_object('success', false, 'error', 'Access denied: Student is outside your department');
        END IF;
    ELSIF v_role = 'admin' THEN
        NULL;
    ELSE
        RETURN jsonb_build_object('success', false, 'error', 'Unauthorized role');
    END IF;

    IF p_old_section_id = p_new_section_id THEN
        RETURN jsonb_build_object('success', true, 'new_section_id', p_new_section_id);
    END IF;

    -- Lock sections in sorted UUID order to avoid deadlocks
    IF p_old_section_id < p_new_section_id THEN
        v_first_id := p_old_section_id;
        v_second_id := p_new_section_id;
    ELSE
        v_first_id := p_new_section_id;
        v_second_id := p_old_section_id;
    END IF;

    PERFORM 1 FROM public.sections WHERE id = v_first_id FOR UPDATE;
    PERFORM 1 FROM public.sections WHERE id = v_second_id FOR UPDATE;

    SELECT * INTO v_old_section FROM public.sections WHERE id = p_old_section_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Original section not found');
    END IF;

    SELECT * INTO v_new_section FROM public.sections WHERE id = p_new_section_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Target section not found');
    END IF;

    -- Validate course & semester relationships
    IF v_old_section.course_id IS DISTINCT FROM v_new_section.course_id THEN
        RETURN jsonb_build_object('success', false, 'error', 'Target section belongs to a different course');
    END IF;

    IF v_old_section.semester_id IS DISTINCT FROM v_reg.semester_id
       OR v_new_section.semester_id IS DISTINCT FROM v_reg.semester_id THEN
        RETURN jsonb_build_object('success', false, 'error', 'Section does not belong to the registration semester');
    END IF;

    -- Check capacity of new section
    IF v_new_section.enrolled_count >= v_new_section.capacity THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'New Section ' || v_new_section.section_number || ' is full (' || v_new_section.capacity || '/' || v_new_section.capacity || ')'
        );
    END IF;

    -- Update registration item
    UPDATE public.registration_items
    SET section_id = p_new_section_id
    WHERE registration_id = p_registration_id AND section_id = p_old_section_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Original enrolled section item not found');
    END IF;

    -- Decrement old, increment new
    UPDATE public.sections SET enrolled_count = GREATEST(0, enrolled_count - 1) WHERE id = p_old_section_id;
    UPDATE public.sections SET enrolled_count = enrolled_count + 1 WHERE id = p_new_section_id;

    RETURN jsonb_build_object('success', true, 'new_section_id', p_new_section_id);
END;
$$;

-- ------------------------------------------------------------------------------
-- 7. PIN SEARCH_PATH ON REMAINING SECURITY DEFINER TRIGGER FUNCTIONS
-- ------------------------------------------------------------------------------

ALTER FUNCTION public.handle_new_user() SET search_path = public, pg_temp;

-- ------------------------------------------------------------------------------
-- 8. EXPLICIT LEAST-PRIVILEGE ROUTINE EXECUTION GRANTS
-- ------------------------------------------------------------------------------

GRANT EXECUTE ON FUNCTION public.get_current_profile_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_current_user_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_current_user_department() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_assigned_advisor_or_advisee(UUID, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_profile_by_email(TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.complete_student_onboarding(TEXT, TEXT, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.enroll_section_atomic(UUID, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.drop_section_atomic(UUID, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.switch_section_atomic(UUID, UUID, UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_student_assigned_to_advisor_profile(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_student_advisor_from_rules(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_assign_student_advisor(UUID, UUID, UUID, TEXT, TEXT, TEXT, UUID, TEXT) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 9. REVOKE ANON TABLE PRIVILEGES ON SENSITIVE TABLES (DEFENSE IN DEPTH)
-- ------------------------------------------------------------------------------

REVOKE ALL ON TABLE public.profiles FROM anon;
REVOKE ALL ON TABLE public.authorized_emails FROM anon;
REVOKE ALL ON TABLE public.email_authorization_audit FROM anon;
REVOKE ALL ON TABLE public.admin_audit_logs FROM anon;
REVOKE ALL ON TABLE public.advisor_profiles FROM anon;
REVOKE ALL ON TABLE public.advisor_assignments FROM anon;
REVOKE ALL ON TABLE public.advisor_assignment_rules FROM anon;
REVOKE ALL ON TABLE public.advisor_roster_imports FROM anon;
REVOKE ALL ON TABLE public.registrations FROM anon;
REVOKE ALL ON TABLE public.registration_items FROM anon;
REVOKE ALL ON TABLE public.payment_clearances FROM anon;
