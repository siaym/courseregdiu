-- ==============================================================================
-- Migration: 20261205010000_atomic_registration_and_finalization.sql
-- Description:
--   1. Adds transactional RPC submit_student_registration_atomic() so student
--      registration upsert, item replacement, and submission happen atomically
--      in one PostgreSQL transaction.
--   2. Adds transactional RPC finalize_advisor_review_atomic() so advisor
--      approval/rejection validates assignment, pending_advisor state, and
--      section capacity/semester integrity atomically in one transaction.
--   3. Updates check_registration_state_transition() to support the trusted
--      atomic submission RPC while keeping direct PostgREST updates locked down.
-- ==============================================================================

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
    v_trusted_rpc BOOLEAN;
BEGIN
    IF current_user = 'service_role' THEN
        RETURN NEW;
    END IF;

    v_role := public.get_current_user_role();
    v_profile_id := public.get_current_profile_id();
    v_trusted_rpc := current_setting('app.trusted_registration_rpc', true) = 'true';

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

        IF NOT v_trusted_rpc AND OLD.advisor_id IS DISTINCT FROM NEW.advisor_id THEN
            RAISE EXCEPTION 'Security violation: Students cannot modify assigned advisor.';
        END IF;

        IF NEW.status = 'approved' THEN
            RAISE EXCEPTION 'Security violation: Students cannot approve their own registration application.';
        END IF;

        IF v_trusted_rpc THEN
            IF OLD.status = 'approved' THEN
                RAISE EXCEPTION 'State violation: Approved registrations cannot be modified by students.';
            END IF;
        ELSIF OLD.status NOT IN ('draft', 'rejected') AND NEW.status <> OLD.status THEN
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

CREATE OR REPLACE FUNCTION public.submit_student_registration_atomic(
    p_semester_id UUID,
    p_previous_section TEXT,
    p_desired_section TEXT,
    p_is_paid BOOLEAN,
    p_payment_reference TEXT,
    p_items JSONB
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
    v_assigned_advisor_id UUID;
    v_reg_id UUID;
    v_existing_status registration_status;
    v_now TIMESTAMPTZ := timezone('utc'::text, now());
    v_item JSONB;
    v_course_id UUID;
    v_section_id UUID;
    v_course RECORD;
    v_section RECORD;
    v_seen_courses UUID[] := ARRAY[]::UUID[];
    v_course_type TEXT;
BEGIN
    v_profile_id := public.get_current_profile_id();
    v_role := public.get_current_user_role();

    IF v_profile_id IS NULL OR v_role IS DISTINCT FROM 'student' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: Enrolled student authentication required.');
    END IF;

    IF p_is_paid IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Payment declaration (Paid / Unpaid) is required.');
    END IF;

    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) < 1 OR jsonb_array_length(p_items) > 20 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Select between 1 and 20 course sections to submit.');
    END IF;

    -- Verify active semester
    IF NOT EXISTS (
        SELECT 1 FROM public.semesters s
        WHERE s.id = p_semester_id AND s.is_active = true
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Selected semester is not the active registration semester.');
    END IF;

    -- Derive authoritative advisor from advisor_assignments
    SELECT aa.advisor_id INTO v_assigned_advisor_id
    FROM public.advisor_assignments aa
    WHERE aa.student_id = v_profile_id
      AND aa.semester_id = p_semester_id
      AND aa.is_active = true
    ORDER BY aa.created_at DESC
    LIMIT 1;

    -- Lock any existing registration for this student + semester
    SELECT r.id, r.status INTO v_reg_id, v_existing_status
    FROM public.registrations r
    WHERE r.student_id = v_profile_id AND r.semester_id = p_semester_id
    FOR UPDATE;

    IF FOUND THEN
        IF v_existing_status = 'approved' THEN
            RETURN jsonb_build_object('success', false, 'error', 'Your registration for this semester has already been approved.');
        END IF;
        IF v_existing_status NOT IN ('draft', 'rejected', 'pending_advisor') THEN
            RETURN jsonb_build_object('success', false, 'error', 'Registration cannot be modified in status: ' || v_existing_status);
        END IF;
    END IF;

    -- Validate every course & section BEFORE mutating any rows
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_course_id := (v_item ->> 'course_id')::UUID;
        v_section_id := (v_item ->> 'section_id')::UUID;
        v_course_type := COALESCE(v_item ->> 'course_type', 'general');

        IF v_course_type NOT IN ('general', 'retake') THEN
            RETURN jsonb_build_object('success', false, 'error', 'Invalid course classification.');
        END IF;

        IF v_course_id = ANY(v_seen_courses) THEN
            RETURN jsonb_build_object('success', false, 'error', 'Duplicate course detected in registration submission.');
        END IF;
        v_seen_courses := array_append(v_seen_courses, v_course_id);

        SELECT id, code, title, credits, category, is_active INTO v_course
        FROM public.courses WHERE id = v_course_id;
        IF NOT FOUND OR v_course.is_active = false THEN
            RETURN jsonb_build_object('success', false, 'error', 'One or more selected courses are unavailable or inactive.');
        END IF;

        SELECT id, course_id, semester_id INTO v_section
        FROM public.sections WHERE id = v_section_id;
        IF NOT FOUND OR v_section.course_id IS DISTINCT FROM v_course_id OR v_section.semester_id IS DISTINCT FROM p_semester_id THEN
            RETURN jsonb_build_object('success', false, 'error', 'Selected section does not match course or active semester.');
        END IF;
    END LOOP;

    PERFORM set_config('app.trusted_registration_rpc', 'true', true);

    IF v_reg_id IS NOT NULL THEN
        UPDATE public.registrations
        SET
            status = 'pending_advisor',
            advisor_id = v_assigned_advisor_id,
            previous_section = TRIM(p_previous_section),
            desired_section = TRIM(p_desired_section),
            payment_cleared = p_is_paid,
            payment_reference = p_payment_reference,
            submitted_at = v_now,
            updated_at = v_now
        WHERE id = v_reg_id;
    ELSE
        INSERT INTO public.registrations (
            student_id,
            semester_id,
            status,
            advisor_id,
            previous_section,
            desired_section,
            payment_cleared,
            payment_reference,
            submitted_at,
            updated_at
        )
        VALUES (
            v_profile_id,
            p_semester_id,
            'pending_advisor',
            v_assigned_advisor_id,
            TRIM(p_previous_section),
            TRIM(p_desired_section),
            p_is_paid,
            p_payment_reference,
            v_now,
            v_now
        )
        RETURNING id INTO v_reg_id;
    END IF;

    DELETE FROM public.registration_items WHERE registration_id = v_reg_id;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_course_id := (v_item ->> 'course_id')::UUID;
        v_section_id := (v_item ->> 'section_id')::UUID;
        v_course_type := COALESCE(v_item ->> 'course_type', 'general');

        SELECT id, code, title, credits, category INTO v_course
        FROM public.courses WHERE id = v_course_id;

        INSERT INTO public.registration_items (
            registration_id,
            section_id,
            course_id,
            course_code_snapshot,
            course_title_snapshot,
            credits_snapshot,
            category_snapshot,
            classification,
            course_type,
            status
        )
        VALUES (
            v_reg_id,
            v_section_id,
            v_course_id,
            v_course.code,
            v_course.title,
            v_course.credits,
            COALESCE(v_course.category, 'CORE'),
            v_course_type,
            v_course_type,
            'enrolled'
        );
    END LOOP;

    RETURN jsonb_build_object(
        'success', true,
        'registration_id', v_reg_id,
        'submitted_at', v_now
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.finalize_advisor_review_atomic(
    p_registration_id UUID,
    p_decision TEXT,
    p_notes TEXT DEFAULT NULL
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
    v_now TIMESTAMPTZ := timezone('utc'::text, now());
    v_sec RECORD;
BEGIN
    v_profile_id := public.get_current_profile_id();
    v_role := public.get_current_user_role();

    IF v_profile_id IS NULL OR v_role IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication and valid profile required.');
    END IF;

    IF v_role NOT IN ('advisor', 'department_head', 'admin') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: Advisor or administrative privileges required.');
    END IF;

    IF p_decision NOT IN ('approved', 'rejected') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid advisor decision.');
    END IF;

    SELECT * INTO v_reg
    FROM public.registrations
    WHERE id = p_registration_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Registration application not found.');
    END IF;

    IF v_role = 'advisor' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.advisor_assignments aa
            WHERE aa.advisor_id = v_profile_id
              AND aa.student_id = v_reg.student_id
              AND aa.semester_id = v_reg.semester_id
              AND aa.is_active = true
        ) THEN
            RETURN jsonb_build_object('success', false, 'error', 'Forbidden: You are not assigned to this student.');
        END IF;
    ELSIF v_role = 'department_head' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = v_reg.student_id
              AND p.department_code = public.get_current_user_department()
        ) THEN
            RETURN jsonb_build_object('success', false, 'error', 'Forbidden: Student is outside your department.');
        END IF;
    END IF;

    IF v_reg.status <> 'pending_advisor' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Registration is not pending advisor review (current status: ' || v_reg.status || ').');
    END IF;

    IF p_decision = 'approved' THEN
        -- Lock sections in deterministic order and verify semester + capacity integrity
        FOR v_sec IN
            SELECT s.id, s.section_name, s.semester_id, s.enrolled_count, s.capacity
            FROM public.registration_items ri
            JOIN public.sections s ON s.id = ri.section_id
            WHERE ri.registration_id = p_registration_id
              AND ri.status <> 'dropped'
              AND ri.section_id IS NOT NULL
            ORDER BY s.id
            FOR UPDATE OF s
        LOOP
            IF v_sec.semester_id IS DISTINCT FROM v_reg.semester_id THEN
                RETURN jsonb_build_object('success', false, 'error', 'Section ' || v_sec.section_name || ' does not belong to the registration semester.');
            END IF;
            IF v_sec.enrolled_count > v_sec.capacity THEN
                RETURN jsonb_build_object('success', false, 'error', 'Section ' || v_sec.section_name || ' exceeds capacity (' || v_sec.enrolled_count || '/' || v_sec.capacity || ').');
            END IF;
        END LOOP;
    END IF;

    UPDATE public.registrations
    SET
        status = p_decision::registration_status,
        reviewed_at = v_now,
        advisor_notes = NULLIF(TRIM(COALESCE(p_notes, '')), ''),
        updated_at = v_now
    WHERE id = p_registration_id;

    RETURN jsonb_build_object(
        'success', true,
        'registration_id', p_registration_id,
        'status', p_decision,
        'reviewed_at', v_now
    );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_student_registration_atomic(UUID, TEXT, TEXT, BOOLEAN, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_student_registration_atomic(UUID, TEXT, TEXT, BOOLEAN, TEXT, JSONB) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.finalize_advisor_review_atomic(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finalize_advisor_review_atomic(UUID, TEXT, TEXT) TO authenticated, service_role;
