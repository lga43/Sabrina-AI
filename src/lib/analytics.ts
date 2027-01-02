import { track as vaTrack } from "@vercel/analytics";

type Props = Record<string, string | number | boolean>;

/** Thin wrapper so the provider can change. Never pass PII (names, emails, firms). */
export function track(event: string, props?: Props) {
  try {
    vaTrack(event, props);
  } catch {
    /* analytics must never break the UI */
  }
}
