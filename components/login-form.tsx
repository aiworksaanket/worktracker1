"use client";

import { useState } from "react";
import Image from "next/image";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";

import {
  clearSessionOnlyCookie,
  getRememberMePreference,
  getRememberedEmail,
  setRememberMePreference,
  setRememberedEmail,
  setSessionOnlyCookie,
} from "@/lib/auth/remember-me";
import { APP_NAME } from "@/lib/brand";
import { createLoginClient } from "@/lib/supabase/login-client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InlineAlert } from "@/components/inline-alert";

/**
 * Reusable email/password login form (Client Component).
 *
 * Auth is handled by Supabase Auth via the browser client. On success we
 * refresh the router so the server-rendered protected layout re-runs with the
 * new session cookie. No signup flow — users are created manually in Supabase.
 */
export function LoginForm() {
  const [email, setEmail] = useState(() => getRememberedEmail());
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(() => getRememberMePreference());
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
      setError(
        signInError.message.toLowerCase().includes("invalid")
          ? "Incorrect email or password. Please try again."
          : "Unable to sign in right now. Please try again."
      );
      setLoading(false);
      return;
    }

    // Hard navigation so the new session cookie is picked up reliably.
    window.location.assign("/dashboard");
  }

  return (
    <div className="relative z-10 w-full max-w-[min(92vw,540px)] lg:max-w-[620px]">
      <div className="rounded-md border border-border bg-card px-8 py-10 shadow-md sm:px-12 sm:py-11">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex items-center gap-3">
            <Image
              src="/worktracker-logo.png"
              alt={APP_NAME}
              width={52}
              height={52}
              priority
              className="h-[52px] w-[52px] shrink-0 object-contain"
            />
            <span className="whitespace-nowrap text-[26px] font-semibold leading-tight tracking-tight text-foreground sm:text-[30px]">
              {APP_NAME}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email" className="text-sm font-semibold">
              Email
            </Label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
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
                className="h-12 rounded-md pl-10 pr-3.5 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="password" className="text-sm font-semibold">
              Password
            </Label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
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
                className="h-12 rounded-md pl-10 pr-10 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-sm p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff className="size-4" strokeWidth={1.75} />
                ) : (
                  <Eye className="size-4" strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>

          <div className="flex min-h-[22px] items-center gap-2">
            <Checkbox
              id="remember-me"
              checked={rememberMe}
              onCheckedChange={(checked) => setRememberMe(checked === true)}
              className="border-primary data-checked:border-primary data-checked:bg-primary"
            />
            <Label
              htmlFor="remember-me"
              className="cursor-pointer text-sm font-normal text-muted-foreground"
            >
              Remember me
            </Label>
          </div>

          {error ? <InlineAlert variant="error">{error}</InlineAlert> : null}

          <Button
            type="submit"
            disabled={loading}
            className="h-12 w-full bg-primary text-primary-foreground hover:brightness-110"
            size="lg"
          >
            {loading ? "Signing in..." : "Sign In"}
          </Button>
        </form>
      </div>
    </div>
  );
}
