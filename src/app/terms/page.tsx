import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";
import { TERMS_DOC } from "@/content/legal";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms of Service for Sabrina AI.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return <LegalPage title="Terms of Service" current="/terms" blocks={TERMS_DOC} />;
}
