"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { submitLead, type LeadState } from "@/app/actions";
import { track } from "@/lib/analytics";
import { FACTS } from "@/content/site";

const ROLES = [
  "Portfolio manager",
  "CIO or head of private markets",
  "GP or fund finance",
  "Secondary advisor",
  "Other",
];
const AUM = ["Under $500mm", "$500mm to $10bn", "Over $10bn", "Prefer not to say"];

const field =
  "mt-1.5 h-12 w-full rounded-xl border border-line-2 bg-paper-2 px-4 text-[0.97rem] text-ink placeholder:text-ink-3/70 transition-colors focus:border-accent";
const dark = "!border-night-line !bg-night-2 !text-night-ink placeholder:!text-night-mute/70 focus:!border-accent-bright";

export function LeadForm({
  source,
  variant = "compact",
  tone = "light",
}: {
  source: string;
  variant?: "compact" | "full";
  tone?: "light" | "dark";
}) {
  const [state, action, pending] = useActionState<LeadState, FormData>(submitLead, { status: "idle" });
  const started = useRef(false);
  const [emailWarn, setEmailWarn] = useState("");
  const d = tone === "dark";
  const cls = `${field} ${d ? dark : ""}`;
  const label = `text-sm font-medium ${d ? "text-night-ink" : "text-ink"}`;
  const err = (k: keyof NonNullable<LeadState["fieldErrors"]>) => state.fieldErrors?.[k];

  const ok = state.status === "success";
  useEffect(() => {
    if (ok) track("form_submit", { source });
  }, [ok, source]);

  if (ok) {
    return (
      <div role="status" className={`flex items-start gap-4 rounded-2xl border p-6 ${d ? "border-night-line bg-night-2" : "border-line bg-card"}`}>
        <CheckCircle2 className={`mt-0.5 size-6 shrink-0 ${d ? "text-accent-bright" : "text-accent"}`} aria-hidden />
        <div>
          <p className="font-serif text-2xl">Thanks. We have your request.</p>
          <p className={`mt-2 ${d ? "text-night-mute" : "text-ink-2"}`}>We reply within {FACTS.replyTime}. Check your inbox for a note from our team.</p>
        </div>
      </div>
    );
  }

  return (
    <form
      action={action}
      onFocus={() => {
        if (!started.current) {
          started.current = true;
          track("form_start", { source });
        }
      }}
      onSubmit={() => track("form_attempt", { source })}
      noValidate
      className="space-y-4"
    >
      <input type="hidden" name="source" value={source} />
      {/* honeypot */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${source}-name`} className={label}>Full name</label>
          <input id={`${source}-name`} name="name" autoComplete="name" required className={cls} aria-invalid={!!err("name")} aria-describedby={err("name") ? `${source}-name-e` : undefined} />
          {err("name") && <p id={`${source}-name-e`} className="mt-1.5 text-sm text-[#ff9d8a]">{err("name")}</p>}
        </div>
        <div>
          <label htmlFor={`${source}-email`} className={label}>Work email</label>
          <input
            id={`${source}-email`}
            name="email"
            type="email"
            autoComplete="email"
            required
            className={cls}
            aria-invalid={!!err("email") || !!emailWarn}
            aria-describedby={`${source}-email-e`}
            onBlur={(e) => {
              const dom = e.target.value.split("@")[1]?.toLowerCase();
              setEmailWarn(dom && ["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com", "aol.com"].includes(dom) ? "Please use your work email so we can verify your firm." : "");
            }}
          />
          <p id={`${source}-email-e`} className="mt-1.5 min-h-0 text-sm text-[#ff9d8a] empty:hidden">{err("email") ?? emailWarn}</p>
        </div>
        <div>
          <label htmlFor={`${source}-firm`} className={label}>Firm</label>
          <input id={`${source}-firm`} name="firm" autoComplete="organization" required className={cls} aria-invalid={!!err("firm")} />
          {err("firm") && <p className="mt-1.5 text-sm text-[#ff9d8a]">{err("firm")}</p>}
        </div>
        <div>
          <label htmlFor={`${source}-role`} className={label}>Role</label>
          <select id={`${source}-role`} name="role" required defaultValue="" className={`${cls} cursor-pointer`} aria-invalid={!!err("role")}>
            <option value="" disabled>Select your role</option>
            {ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
          {err("role") && <p className="mt-1.5 text-sm text-[#ff9d8a]">{err("role")}</p>}
        </div>
      </div>

      {variant === "full" && (
        <>
          <div>
            <label htmlFor={`${source}-aum`} className={label}>Assets under management <span className={d ? "text-night-mute" : "text-ink-3"}>(optional)</span></label>
            <select id={`${source}-aum`} name="aum" defaultValue="" className={`${cls} cursor-pointer`}>
              <option value="">Select a range</option>
              {AUM.map((r) => <option key={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={`${source}-goal`} className={label}>What do you want to solve? <span className={d ? "text-night-mute" : "text-ink-3"}>(optional)</span></label>
            <textarea id={`${source}-goal`} name="goal" rows={4} maxLength={1500} className={`${cls} h-auto py-3`} placeholder="For example: raise $100M this quarter without realizing a loss." />
          </div>
        </>
      )}

      {state.status === "error" && state.message && !state.fieldErrors && (
        <p role="alert" className="rounded-xl bg-[#ff9d8a]/10 px-4 py-3 text-sm text-[#ffb4a5]">{state.message}</p>
      )}

      <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
        <button
          type="submit"
          disabled={pending}
          onClick={() => {
            if (state.status === "error") track("form_error", { source });
          }}
          className={`inline-flex h-12 cursor-pointer items-center justify-center rounded-full px-7 font-medium transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${d ? "bg-night-ink text-night hover:bg-white" : "bg-accent text-white hover:bg-accent-hover"}`}
        >
          {pending ? "Sending…" : "Request Access"}
        </button>
        <p className={`text-sm ${d ? "text-night-mute" : "text-ink-3"}`}>We reply within {FACTS.replyTime}.</p>
      </div>
    </form>
  );
}
