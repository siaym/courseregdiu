-- ==============================================================================
-- Migration: 20261205020000_allow_nullable_section_id_in_submit_rpc.sql
-- Description:
--   Allows submit_student_registration_atomic() to accept NULL / synthetic
--   (non-UUID) section_id placeholders (e.g. when desired_section is entered
--   without a pre-seeded sections row), while still strictly validating
--   course_id, active semester_id, and any real UUID section_id.
-- ==============================================================================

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
    v_raw_section_id TEXT;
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

    -- Validate every course & optional UUID section BEFORE mutating any rows
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_course_id := (v_item ->> 'course_id')::UUID;
        v_raw_section_id := NULLIF(TRIM(COALESCE(v_item ->> 'section_id', '')), '');
        v_section_id := CASE
            WHEN v_raw_section_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            THEN v_raw_section_id::UUID
            ELSE NULL
        END;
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

        IF v_section_id IS NOT NULL THEN
            SELECT id, course_id, semester_id INTO v_section
            FROM public.sections WHERE id = v_section_id;
            IF NOT FOUND OR v_section.course_id IS DISTINCT FROM v_course_id OR v_section.semester_id IS DISTINCT FROM p_semester_id THEN
                RETURN jsonb_build_object('success', false, 'error', 'Selected section does not match course or active semester.');
            END IF;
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
        v_raw_section_id := NULLIF(TRIM(COALESCE(v_item ->> 'section_id', '')), '');
        v_section_id := CASE
            WHEN v_raw_section_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            THEN v_raw_section_id::UUID
            ELSE NULL
        END;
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
