"use client";

import { useState } from "react";
import { Check, ChevronDown, Minus } from "lucide-react";
import { COMPARE_ROWS, PRICING_RULES as R, TIERS } from "@/content/pricing";
import { useRequestAccess } from "@/components/forms/RequestAccessProvider";
import { track } from "@/lib/analytics";

const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function TierCards() {
  const { open } = useRequestAccess();
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {TIERS.map((t) => (
        <div
          key={t.id}
          className={`relative flex flex-col rounded-3xl border p-7 ${t.featured ? "border-accent bg-card shadow-[var(--shadow-card)]" : "border-line bg-card"}`}
        >
          {t.featured && (
            <span className="absolute -top-3 left-7 rounded-full bg-accent px-3 py-1 font-mono text-[0.62rem] tracking-widest text-white uppercase">Most common</span>
          )}
          <p className="eyebrow">{t.name}</p>
          <p className="tnum mt-4 font-serif text-5xl leading-none tracking-tight">{t.price}</p>
          <p className="mt-1.5 text-sm text-ink-3">{t.unit}</p>
          <p className="mt-5 min-h-[3rem] text-ink-2">{t.audience}</p>
          <ul className="mt-6 flex-1 space-y-3 border-t border-line pt-6 text-[0.95rem]">
            {t.features.map((f) => (
              <li key={f} className="flex gap-3 text-ink-2">
                <Check className="mt-1 size-4 shrink-0 text-accent" aria-hidden />
                {f}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => open(t.source)}
            className={`mt-8 inline-flex h-12 cursor-pointer items-center justify-center rounded-full font-medium transition-colors duration-200 ${
              t.featured ? "bg-accent text-white hover:bg-accent-hover" : "border border-line-2 bg-paper text-ink hover:border-ink"
            }`}
          >
            {t.cta}
          </button>
        </div>
      ))}
    </div>
  );
}

/** Log-scale slider: $50mm → $25bn */
const MIN = Math.log10(50);
const MAX = Math.log10(25_000);
const toAum = (p: number) => Math.round(Math.pow(10, MIN + (p / 100) * (MAX - MIN)));
const toPos = (aum: number) => ((Math.log10(Math.max(aum, 50)) - MIN) / (MAX - MIN)) * 100;

export function FeeCalculator() {
  const { open } = useRequestAccess();
  const [aum, setAum] = useState(500); // $mm
  const [users, setUsers] = useState(1);
  const [expert, setExpert] = useState(false);
  const [touched, setTouched] = useState(false);

  const tier = aum < R.standardMax ? "Standard" : aum <= R.proMax ? "Pro" : "Enterprise";
  const bps = tier === "Pro" ? R.proBps : R.enterpriseBps;
  const addOn = tier === "Pro" ? R.expertAddOnBps.pro : tier === "Enterprise" ? R.expertAddOnBps.enterprise : 0;
  const effBps = bps + (expert && tier !== "Standard" ? addOn : 0);
  const annual = tier === "Standard" ? R.standardMonthlyPerUser * 12 * users : aum * 1_000_000 * (effBps / 10_000);
  const fmtAum = aum >= 1000 ? `$${(aum / 1000).toFixed(aum % 1000 === 0 ? 0 : 1)}bn` : `$${aum}mm`;

  const mark = () => {
    if (!touched) {
      setTouched(true);
      track("pricing_calculator_use");
    }
  };

  return (
    <div className="grid gap-px overflow-hidden rounded-3xl border border-line bg-line lg:grid-cols-[1.3fr_1fr]">
      <div className="bg-card p-7 sm:p-9">
        <label htmlFor="aum-range" className="eyebrow">Your assets under management</label>
        <p className="tnum mt-3 font-serif text-6xl leading-none tracking-tight">{fmtAum}</p>
        <input
          id="aum-range"
          type="range"
          min={0}
          max={100}
          step={0.5}
          value={toPos(aum)}
          aria-valuetext={fmtAum}
          style={{ ["--fill" as string]: `${toPos(aum)}%` }}
          onChange={(e) => {
            mark();
            setAum(toAum(Number(e.target.value)));
          }}
          className="range mt-8"
        />
        <div aria-hidden className="tnum relative mt-3 h-4 font-mono text-xs text-ink-3">
          {[
            ["$50mm", 50],
            ["$500mm", 500],
            ["$10bn", 10_000],
            ["$25bn", 25_000],
          ].map(([l, v], i, a) => (
            <span
              key={l}
              className="absolute"
              style={{ left: `${toPos(v as number)}%`, transform: i === 0 ? "none" : i === a.length - 1 ? "translateX(-100%)" : "translateX(-50%)" }}
            >
              {l}
            </span>
          ))}
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="aum-num" className="text-sm font-medium">Or enter AUM ($ millions)</label>
            <input
              id="aum-num"
              inputMode="numeric"
              value={aum}
              onChange={(e) => {
                mark();
                const n = Number(e.target.value.replace(/[^\d]/g, ""));
                setAum(Math.min(Math.max(n || 0, 0), 100_000));
              }}
              className="tnum mt-1.5 h-12 w-full rounded-xl border border-line-2 bg-card px-4 focus:border-accent"
            />
          </div>
          {tier === "Standard" ? (
            <div>
              <label htmlFor="users" className="text-sm font-medium">Users</label>
              <select
                id="users"
                value={users}
                onChange={(e) => {
                  mark();
                  setUsers(Number(e.target.value));
                }}
                className="mt-1.5 h-12 w-full cursor-pointer rounded-xl border border-line-2 bg-card px-4 focus:border-accent"
              >
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
          ) : (
            <label className="flex cursor-pointer items-start gap-3 self-end rounded-xl border border-line-2 bg-card p-4 text-sm">
              <input type="checkbox" checked={expert} onChange={(e) => { mark(); setExpert(e.target.checked); }} className="mt-0.5 size-4 cursor-pointer accent-[var(--color-accent)]" />
              <span>
                <span className="font-medium">Add expert team</span>
                <span className="block text-ink-3">+{addOn} bps per year</span>
              </span>
            </label>
          )}
        </div>
      </div>

      <div className="on-dark flex flex-col justify-between bg-night p-7 text-night-ink sm:p-9">
        <div>
          <p className="eyebrow !text-night-mute">Recommended plan</p>
          <p className="mt-3 font-serif text-4xl">{tier}</p>
          <p className="mt-8 eyebrow !text-night-mute">Estimated annual cost</p>
          <p aria-live="polite" className="tnum mt-2 font-serif text-6xl leading-none tracking-tight text-accent-bright">{usd(annual)}</p>
          <p className="mt-3 text-sm text-night-mute">
            {tier === "Standard"
              ? `${usd(R.standardMonthlyPerUser)} per user per month × ${users} user${users > 1 ? "s" : ""} × 12`
              : `${effBps} bps × ${fmtAum} AUM = ${usd(annual)}`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => open("pricing-calculator")}
          className="mt-8 inline-flex h-12 cursor-pointer items-center justify-center rounded-full bg-night-ink font-medium text-night transition-colors hover:bg-white"
        >
          Request Access
        </button>
        <p className="mt-3 text-xs text-night-mute">Estimate only. Final terms are confirmed in your agreement.</p>
      </div>
    </div>
  );
}

export function CompareTable() {
  const [openIt, setOpen] = useState(false);
  return (
    <div>
      <button
        type="button"
        aria-expanded={openIt}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line-2 bg-card px-5 font-medium transition-colors hover:border-ink"
      >
        {openIt ? "Hide" : "Compare"} all features
        <ChevronDown className={`size-4 transition-transform duration-200 ${openIt ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {openIt && (
        <div className="fade-up mt-6 overflow-x-auto rounded-2xl border border-line bg-card">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <caption className="sr-only">Feature comparison across plans</caption>
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="px-5 py-4" />
                {TIERS.map((t) => <th key={t.id} scope="col" className="px-5 py-4 text-sm font-medium">{t.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {COMPARE_ROWS.map((r) => (
                <tr key={r.label} className="border-b border-line last:border-0">
                  <th scope="row" className="px-5 py-3.5 text-sm font-medium">{r.label}</th>
                  {r.values.map((v, i) => (
                    <td key={i} className="px-5 py-3.5 text-[0.93rem] text-ink-2">
                      {v === true ? <Check className="size-4 text-accent" aria-label="Included" /> : v === false ? <Minus className="size-4 text-ink-3/60" aria-label="Not included" /> : v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
