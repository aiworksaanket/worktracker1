import { Button } from "@/components/ui/button";

/**
 * Logout control.
 *
 * A plain form that POSTs to the sign-out Route Handler. Implemented as a
 * Server Component (no client JS required) to keep auth handling on the
 * server and isolated from future client tracker state.
 */
export function LogoutButton() {
  return (
    <form action="/auth/signout" method="post">
      <Button type="submit" variant="outline">
        Logout
      </Button>
    </form>
  );
}
