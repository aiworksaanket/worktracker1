import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Campaign Pacing",
};

export default function PacingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
