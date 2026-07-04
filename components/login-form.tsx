"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";

import {
  clearSessionOnlyCookie,
  getRememberMePreference,
  getRememberedEmail,
  setRememberMePreference,
  setRememberedEmail,
  setSessionOnlyCookie,
} from "@/lib/auth/remember-me";
import { createLoginClient } from "@/lib/supabase/login-client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * Reusable email/password login form (Client Component).
 *
 * Auth is handled by Supabase Auth via the browser client. On success we
 * refresh the router so the server-rendered protected layout re-runs with the
 * new session cookie. No signup flow — users are created manually in Supabase.
 */
export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setRememberMe(getRememberMePreference());
    setEmail(getRememberedEmail());
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    setRememberMePreference(rememberMe);
    if (rememberMe) {
      clearSessionOnlyCookie();
      setRememberedEmail(email);
    } else {
      setSessionOnlyCookie();
    }

    const supabase = createLoginClient(rememberMe);
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      setError(signInError.message);
      setLoading(false);
      return;
    }

    // Hard navigation so the new session cookie is picked up reliably.
    window.location.assign("/dashboard");
  }

  return (
    <div
      className={cn(
        "relative z-10 w-full max-w-[420px]",
        "animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both"
      )}
    >
      <div className="rounded-2xl border border-border bg-card px-8 py-10 shadow-[0_10px_40px_-12px_rgba(25,28,30,0.12)] sm:px-10 sm:py-12">
        {/* Avatar placeholder */}
        <div className="mb-8 flex flex-col items-center">
          <div className="flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-full bg-muted">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-8 w-8 text-muted-foreground"
              aria-hidden="true"
            >
              <path d="M20 21a8 8 0 0 0-16 0" />
              <circle cx="12" cy="8" r="4" />
            </svg>
          </div>
          <div className="mt-3 h-0.5 w-9 rounded-full bg-primary" aria-hidden="true" />
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Label htmlFor="email" className="sr-only">
              Email
            </Label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 rounded-xl border-input bg-card pl-10 text-sm transition-shadow focus-visible:ring-primary/20"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="password" className="sr-only">
              Password
            </Label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11 rounded-xl border-input bg-card pl-10 pr-10 text-sm transition-shadow focus-visible:ring-primary/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Eye className="h-4 w-4" strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Checkbox
              id="remember-me"
              checked={rememberMe}
              onCheckedChange={(checked) =>
                setRememberMe(checked === true)
              }
              className="border-primary data-checked:border-primary"
            />
            <Label
              htmlFor="remember-me"
              className="cursor-pointer text-sm font-medium text-muted-foreground"
            >
              Remember me
            </Label>
          </div>

          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}

          <Button
            type="submit"
            disabled={loading}
            className="mt-1 h-11 w-full rounded-xl bg-primary text-sm font-semibold text-primary-foreground transition-all hover:bg-primary/90 hover:shadow-md active:scale-[0.99] disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign In"}
          </Button>
        </form>
      </div>
    </div>
  );
}
