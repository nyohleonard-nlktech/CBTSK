import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/paths";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/apply/", "/admin", "/student", "/teach", "/referee"] },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
