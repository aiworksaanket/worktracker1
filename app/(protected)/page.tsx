import { redirect } from "next/navigation";

/** Authenticated app root — always land on the dashboard. */
export default function ProtectedHomePage() {
  redirect("/dashboard");
}
