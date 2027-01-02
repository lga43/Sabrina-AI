import type { MetadataRoute } from "next";
import { SITE } from "@/content/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["/", "/pricing", "/insights", "/our-story", "/request-access", "/contact", "/login", "/disclaimer", "/privacy", "/terms"];
  return paths.map((p) => ({ url: `${SITE.url}${p === "/" ? "" : p}` }));
}
