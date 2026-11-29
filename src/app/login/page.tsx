import { isEmailAuthEnabled } from "@/lib/settings/system-settings";
import { LoginPageView, type LoginPageProps } from "@/components/auth/login-view";

export { LoginPageView as PreservedLoginPage } from "@/components/auth/login-view";

/**
 * Universal Login Page.
 *
 * Provides:
 * 1. Google OAuth (@diu.edu.bd) Single Sign-On.
 * 2. Runtime-controlled Email Authentication (OTP / Password) - toggleable via Admin Panel.
 */
export default async function LoginPage({ searchParams }: LoginPageProps = {}) {
  const params = searchParams ? await searchParams : {};
  const emailAuthEnabled = await isEmailAuthEnabled();

  return <LoginPageView searchParams={params} emailAuthEnabled={emailAuthEnabled} />;
}
