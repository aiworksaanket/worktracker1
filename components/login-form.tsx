"use client";

import { useEffect, useState } from "react";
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
import { createLoginClient } from "@/lib/supabase/login-client";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

const BRAND_RED = "#8b0000";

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
      className="relative z-10 w-[620px] max-w-[92vw] max-lg:w-[min(92vw,540px)]"
      style={{ flexShrink: 0 }}
    >
      <div
        className="bg-white"
        style={{
          padding: "40px 52px 44px",
          borderRadius: "6px",
          boxShadow: "0 10px 25px rgba(0,0,0,0.1)",
        }}
      >
        {/* Logo section */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex items-center gap-3">
            <Image
              src="/worktracker-logo.png"
              alt=""
              width={52}
              height={52}
              priority
              className="h-[52px] w-[52px] shrink-0 object-contain"
              aria-hidden="true"
            />
            <span
              style={{
                fontSize: "30px",
                fontWeight: 600,
                color: "#191c1e",
                lineHeight: 1.1,
              }}
            >
              WorkTracker
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: "16px" }}>
            <Label
              htmlFor="email"
              style={{
                display: "block",
                marginBottom: "9px",
                fontSize: "14px",
                fontWeight: 600,
                color: "#191c1e",
              }}
            >
              Email
            </Label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute top-1/2 -translate-y-1/2"
                strokeWidth={1.75}
                aria-hidden="true"
                style={{
                  left: "14px",
                  width: "16px",
                  height: "16px",
                  color: "#808080",
                }}
              />
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={{
                  width: "100%",
                  height: "49px",
                  paddingLeft: "41px",
                  paddingRight: "14px",
                  fontSize: "14px",
                  fontWeight: 400,
                  color: "#191c1e",
                  backgroundColor: "#ffffff",
                  border: "1px solid #d9d9d9",
                  borderRadius: "4px",
                  outline: "none",
                  boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                }}
              />
            </div>
          </div>

          <div style={{ marginBottom: "16px" }}>
            <Label
              htmlFor="password"
              style={{
                display: "block",
                marginBottom: "9px",
                fontSize: "14px",
                fontWeight: 600,
                color: "#191c1e",
              }}
            >
              Password
            </Label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute top-1/2 -translate-y-1/2"
                strokeWidth={1.75}
                aria-hidden="true"
                style={{
                  left: "14px",
                  width: "16px",
                  height: "16px",
                  color: "#808080",
                }}
              />
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{
                  width: "100%",
                  height: "49px",
                  paddingLeft: "41px",
                  paddingRight: "41px",
                  fontSize: "14px",
                  fontWeight: 400,
                  color: "#191c1e",
                  backgroundColor: "#ffffff",
                  border: "1px solid #d9d9d9",
                  borderRadius: "4px",
                  outline: "none",
                  boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute top-1/2 -translate-y-1/2"
                style={{
                  right: "13px",
                  padding: 0,
                  border: "none",
                  background: "transparent",
                  cursor: "pointer",
                  color: "#808080",
                  display: "flex",
                  alignItems: "center",
                }}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff style={{ width: "16px", height: "16px" }} strokeWidth={1.75} />
                ) : (
                  <Eye style={{ width: "16px", height: "16px" }} strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>

          <div
            className="flex items-center"
            style={{ marginBottom: "20px", minHeight: "22px" }}
          >
            <div className="flex items-center gap-2">
              <Checkbox
                id="remember-me"
                checked={rememberMe}
                onCheckedChange={(checked) => setRememberMe(checked === true)}
                className="border-[#8b0000] data-checked:border-[#8b0000] data-checked:bg-[#8b0000]"
              />
              <Label
                htmlFor="remember-me"
                className="cursor-pointer"
                style={{
                  fontSize: "14px",
                  fontWeight: 400,
                  color: "#45464d",
                }}
              >
                Remember me
              </Label>
            </div>
          </div>

          {error ? (
            <p
              role="alert"
              style={{
                marginBottom: "14px",
                fontSize: "13px",
                color: "#ba1a1a",
              }}
            >
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%",
              height: "47px",
              border: "none",
              borderRadius: "4px",
              backgroundColor: BRAND_RED,
              color: "#ffffff",
              fontSize: "15px",
              fontWeight: 600,
              cursor: loading ? "not-allowed" : "pointer",
              opacity: loading ? 0.65 : 1,
            }}
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
}
