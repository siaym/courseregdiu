-- Allow students to update and resubmit their own registrations when returned for revision ('rejected')
-- Aligns RLS policy with check_registration_state_transition() trigger (which permits OLD.status IN ('draft', 'rejected'))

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
