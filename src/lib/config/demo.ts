/**
 * Production Mode Configuration
 *
 * Demo mode is permanently disabled. All users must authenticate via
 * institutional Google OAuth (@diu.edu.bd) or admin-authorized email sign-in.
 */
export function isDemoMode(): boolean {
  return false;
}

export const DEMO_MODE = false;
