import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "light" | "gold";
type Size = "md" | "lg";

const base =
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60";
const sizes: Record<Size, string> = {
  md: "h-11 px-5 text-[0.95rem]",
  lg: "h-14 px-8 text-lg",
};
const variants: Record<Variant, string> = {
  primary: "bg-accent text-white shadow-[0_8px_25px_-8px_rgba(39,72,245,0.45)] hover:bg-accent-hover",
  secondary: "border border-line-2 bg-card text-ink hover:border-accent hover:text-accent",
  ghost: "text-ink hover:bg-ink/5",
  gold: "bg-gold text-paper hover:bg-gold-hover",
  light: "bg-white text-night hover:bg-night-ink",
};

type Common = { variant?: Variant; size?: Size; className?: string; children: ReactNode };

export function Button(
  props: Common & ({ href: string } & Omit<ComponentProps<typeof Link>, "href" | "className" | "children">),
): ReactNode;
export function Button(
  props: Common & ({ href?: undefined } & Omit<ComponentProps<"button">, "className" | "children">),
): ReactNode;
export function Button({ variant = "primary", size = "md", className = "", children, ...rest }: Common & Record<string, unknown>) {
  const cls = `${base} ${sizes[size]} ${variants[variant]} ${className}`;
  if (typeof rest.href === "string") {
    const { href, ...linkProps } = rest as { href: string } & Record<string, unknown>;
    return (
      <Link href={href} className={cls} {...linkProps}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" className={cls} {...(rest as ComponentProps<"button">)}>
      {children}
    </button>
  );
}
