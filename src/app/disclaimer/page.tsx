import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";
import { DISCLAIMER_DOC } from "@/content/legal";

export const metadata: Metadata = {
  title: "Disclaimer",
  description: "Disclaimer for the Sabrina AI website and products.",
  alternates: { canonical: "/disclaimer" },
};

export default function DisclaimerPage() {
  return <LegalPage title="Disclaimer" current="/disclaimer" blocks={DISCLAIMER_DOC} />;
}
