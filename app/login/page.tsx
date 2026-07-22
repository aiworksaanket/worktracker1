import { redirect } from "next/navigation";
import type { Metadata } from "next";

import { createClient } from "@/lib/supabase/server";
import { LoginForm } from "@/components/login-form";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: {
    absolute: APP_NAME,
  },
};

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

  const leftBlocks = [
    ["PR", "SA"],
    ["VI", "HI"],
    ["DI", "HA"],
    ["SW", "AD"],
  ];

  const rightBlocks = [
    ["KA", "AV"],
    ["HR", "JA"],
    ["HE", "AB"],
    ["PR", "PO"],
  ];

  return (
    <main className="relative flex h-[100vh] w-[100vw] items-center justify-center overflow-hidden bg-white">
      {/* Layered soft gradient background — background only */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            background: `
              radial-gradient(circle at 50% 45%, rgba(255,255,255,1) 0%, rgba(255,255,255,1) 30%, rgba(255,255,255,0.92) 50%, rgba(255,255,255,0.78) 72%, rgba(255,255,255,0) 100%),
              radial-gradient(circle at 92% 18%, rgba(214,35,35,0.259) 0%, rgba(214,35,35,0.173) 28%, rgba(214,35,35,0.058) 55%, rgba(214,35,35,0) 72%),
              radial-gradient(circle at 90% 78%, rgba(214,35,35,0.173) 0%, rgba(214,35,35,0.101) 35%, rgba(214,35,35,0.029) 58%, rgba(214,35,35,0) 78%),
              radial-gradient(circle at 8% 20%, rgba(220,226,233,1) 0%, rgba(220,226,233,0.547) 35%, rgba(220,226,233,0.115) 58%, rgba(220,226,233,0) 72%),
              #ffffff
            `,
          }}
        />
        <div
          className="absolute -right-[10%] -top-[15%] h-[85%] w-[75%]"
          style={{
            background:
              "radial-gradient(circle, rgba(252,238,238,1) 0%, rgba(251,231,231,1) 22%, rgba(249,226,226,0.55) 42%, rgba(247,220,220,0.17) 62%, rgba(247,220,220,0) 78%)",
            filter: "blur(80px)",
          }}
        />
        <div
          className="absolute -right-[5%] bottom-[-10%] h-[70%] w-[65%]"
          style={{
            background:
              "radial-gradient(circle, rgba(210,40,40,0.23) 0%, rgba(210,40,40,0.13) 40%, rgba(210,40,40,0.043) 62%, rgba(210,40,40,0) 78%)",
            filter: "blur(100px)",
          }}
        />
        <div
          className="absolute -left-[8%] top-[5%] h-[90%] w-[50%]"
          style={{
            background:
              "radial-gradient(circle, rgba(245,247,250,1) 0%, rgba(225,230,236,0.89) 35%, rgba(210,216,224,0.32) 55%, rgba(225,230,236,0) 72%)",
            filter: "blur(80px)",
          }}
        />
      </div>

      {/* Top-right dot pattern */}
      <div
        className="pointer-events-none absolute right-[6%] top-[7%] h-[72px] w-[72px] max-lg:h-14 max-lg:w-14"
        aria-hidden="true"
        style={{
          opacity: 0.18,
          backgroundImage:
            "radial-gradient(circle, #787878 1.5px, transparent 1.5px)",
          backgroundSize: "10px 10px",
        }}
      />

      {/* Bottom-left dot pattern */}
      <div
        className="pointer-events-none absolute bottom-[22%] left-[5%] h-[72px] w-[72px] max-lg:h-14 max-lg:w-14"
        aria-hidden="true"
        style={{
          opacity: 0.18,
          backgroundImage:
            "radial-gradient(circle, #787878 1.5px, transparent 1.5px)",
          backgroundSize: "10px 10px",
        }}
      />

      {/* Bottom-left watermark */}
      <p
        className="pointer-events-none absolute left-0 select-none font-semibold leading-none tracking-tight max-lg:text-[72px] max-sm:text-[48px]"
        aria-hidden="true"
        style={{
          bottom: "-28px",
          fontSize: "120px",
          fontWeight: 600,
          color: "rgba(110,110,110,0.08)",
        }}
      >
        {APP_NAME}
      </p>

      {/* Left decorative blocks — desktop only, low opacity */}
      <div
        className="pointer-events-none absolute top-1/2 hidden -translate-y-1/2 opacity-20 lg:left-[8%] lg:grid"
        aria-hidden="true"
        style={{
          gridTemplateColumns: "126px 126px",
          gap: "12px",
        }}
      >
        {leftBlocks.flat().map((label) => (
          <DecorativeBlock key={`left-${label}`} label={label} />
        ))}
      </div>

      {/* Right decorative blocks — desktop only, low opacity */}
      <div
        className="pointer-events-none absolute top-1/2 hidden -translate-y-1/2 opacity-20 lg:right-[8%] lg:grid"
        aria-hidden="true"
        style={{
          gridTemplateColumns: "126px 126px",
          gap: "12px",
        }}
      >
        {rightBlocks.flat().map((label, index) => (
          <DecorativeBlock key={`right-${label}-${index}`} label={label} />
        ))}
      </div>

      <LoginForm />
    </main>
  );
}

function DecorativeBlock({ label }: { label: string }) {
  return (
    <div
      className="flex items-center justify-center"
      style={{
        width: "126px",
        height: "126px",
        borderRadius: "8px",
        background: "rgba(255,255,255,0.264)",
        border: "1px solid rgba(255,255,255,0.336)",
        backdropFilter: "blur(6px)",
        WebkitBackdropFilter: "blur(6px)",
        fontSize: "26px",
        fontWeight: 500,
        color: "rgba(120,120,120,0.336)",
        letterSpacing: "0.02em",
      }}
    >
      {label}
    </div>
  );
}
