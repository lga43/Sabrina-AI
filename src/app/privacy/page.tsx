import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";
import { PRIVACY_DOC } from "@/content/legal";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Sabrina Technologies collects, uses, shares and protects information.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return <LegalPage title="Privacy Policy" current="/privacy" updated="November 1, 2026" blocks={PRIVACY_DOC} />;
}
