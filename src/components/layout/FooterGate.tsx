"use client";

import { usePathname } from "next/navigation";
import { Footer } from "./Footer";

/** The chat dashboard has its own footer, so the marketing footer is hidden there. */
export function FooterGate() {
  const pathname = usePathname();
  if (pathname.startsWith("/chat")) return null;
  return <Footer />;
}
