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
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-4">
      {/* Subtle background decoration — non-interactive, low contrast */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -left-[20%] top-0 h-full w-[70%] rotate-[18deg] bg-gradient-to-br from-white/90 via-white/40 to-transparent" />
        <div
          className="absolute left-6 top-8 h-28 w-28 opacity-[0.35] sm:left-10 sm:top-12"
          style={{
            backgroundImage:
              "radial-gradient(circle, var(--border) 1px, transparent 1px)",
            backgroundSize: "10px 10px",
          }}
        />
        <div className="absolute -bottom-24 -right-24 h-72 w-72 rounded-full border border-border/25" />
        <div className="absolute -bottom-12 -right-12 h-48 w-48 rounded-full border border-border/20" />
        <div className="absolute bottom-6 right-6 h-28 w-28 rounded-full border border-border/15" />
      </div>

      <LoginForm />
    </main>
  );
}
