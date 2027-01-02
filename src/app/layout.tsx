import type { Metadata, Viewport } from "next";
import { Space_Grotesk, Manrope, Geist_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { Header } from "@/components/layout/Header";
import { FooterGate } from "@/components/layout/FooterGate";
import { RequestAccessProvider } from "@/components/forms/RequestAccessProvider";
import { SITE } from "@/content/site";
import { JsonLd } from "@/components/seo/JsonLd";

const sans = Manrope({ variable: "--font-source", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const serif = Space_Grotesk({ variable: "--font-playfair", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: "Sabrina AI: Rebalance your private fund portfolio in seconds", template: "%s | Sabrina AI" },
  description:
    "Sabrina models secondary sales and financing against your objectives and constraints, shows its math, and routes approved deals to buyers.",
  openGraph: { siteName: "Sabrina AI", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#090b10", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} ${serif.variable}`}>
      {/* Browser extensions such as Grammarly add attributes to <body> before React loads. */}
      <body className="flex min-h-screen flex-col" suppressHydrationWarning>
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "Organization",
            name: SITE.name,
            url: SITE.url,
            sameAs: [SITE.linkedin],
          }}
        />
        <RequestAccessProvider>
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-paper">
            Skip to content
          </a>
          <Header />
          <main id="main" className="flex-1">
            {children}
          </main>
          <FooterGate />
        </RequestAccessProvider>
        <Analytics />
      </body>
    </html>
  );
}
