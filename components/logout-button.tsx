import { Button } from "@/components/ui/button";

/**
 * Logout control.
 *
 * A plain form that POSTs to the sign-out Route Handler. Implemented as a
 * Server Component (no client JS required) to keep auth handling on the
 * server and isolated from future client tracker state.
 */
export function LogoutButton({ className }: { className?: string }) {
  return (
    <form action="/auth/signout" method="post" className="w-full">
      <Button type="submit" variant="outline" className={className ?? "w-full"}>
        Logout
      </Button>
    </form>
  );
}
