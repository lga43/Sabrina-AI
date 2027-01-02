"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { NAV } from "@/content/site";
import { Wordmark } from "@/components/ui/Logo";
import { RequestAccessButton, useRequestAccess } from "@/components/forms/RequestAccessProvider";

export function Header() {
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const { open } = useRequestAccess();

  // Close the mobile menu on navigation (adjust state during render, not in an effect)
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMenu(false);
  }

  useEffect(() => {
    document.documentElement.style.overflow = menu ? "hidden" : "";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [menu]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const link = "px-3 py-2 text-sm font-semibold text-ink transition-colors hover:text-accent";

  if (pathname.startsWith("/chat")) return null;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/80 backdrop-blur-lg">
      <div className="mx-auto flex h-[72px] w-full max-w-[1200px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" aria-label="Sabrina AI home" className="rounded-lg">
          <Wordmark />
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-5 lg:flex">
          {NAV.map((item) => {
            const active = item.href === "/" ? pathname === "/" : !item.href.includes("#") && pathname.startsWith(item.href);
            return (
              <Link key={item.href} href={item.href} className={`${link} ${active ? "!text-accent" : ""}`} aria-current={active ? "page" : undefined}>
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          <Link href="/chat?auth=login" className={`${link} hidden sm:inline-flex`}>
            Log In
          </Link>
          <RequestAccessButton source="header" className="hidden !h-9 !px-4 !text-sm sm:inline-flex">
            Request Access
          </RequestAccessButton>
          <button
            type="button"
            aria-label={menu ? "Close menu" : "Open menu"}
            aria-expanded={menu}
            onClick={() => setMenu((v) => !v)}
            className="inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-ink/5 lg:hidden"
          >
            {menu ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
        </div>
      </div>

      {menu && (
        <div className="fade-up fixed inset-x-0 bottom-0 top-[72px] z-30 overflow-y-auto bg-paper px-4 pt-4 pb-10 lg:hidden">
          <nav aria-label="Mobile" className="flex flex-col">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className="border-b border-line py-4 font-serif text-2xl font-semibold text-ink">
                {item.label}
              </Link>
            ))}
            <Link href="/chat?auth=login" className="border-b border-line py-4 font-serif text-2xl font-semibold text-ink">
              Log In
            </Link>
          </nav>
          <button
            type="button"
            onClick={() => {
              setMenu(false);
              open("header-mobile");
            }}
            className="mt-8 inline-flex h-14 w-full cursor-pointer items-center justify-center rounded-full bg-accent text-lg font-semibold text-white"
          >
            Request Access
          </button>
        </div>
      )}
    </header>
  );
}
