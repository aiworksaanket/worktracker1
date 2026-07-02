import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { LoginForm } from "@/components/login-form";

/**
 * Public login route.
 *
 * If a valid session already exists, send the user straight to the dashboard.
 * Otherwise render the login form. The proxy also guards routes, but this
 * server check avoids briefly showing the form to authenticated users.
 */
export default async function LoginPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/dashboard");
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <LoginForm />
    </main>
  );
}
