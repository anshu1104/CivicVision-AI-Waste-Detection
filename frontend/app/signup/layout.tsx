import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign Up — CivicVision",
};

export default function SignupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
