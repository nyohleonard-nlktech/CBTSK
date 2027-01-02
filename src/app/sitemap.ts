import type { MetadataRoute } from "next";
import { mainNavigation } from "@/content/site";
import { siteUrl } from "@/lib/paths";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = mainNavigation.flatMap((item) => ("href" in item ? [item.href] : item.children.map((child) => child.href)));
  return ["", ...pages, "/privacy"].map((path) => ({ url: `${siteUrl}${path}`, changeFrequency: "monthly" }));
}
