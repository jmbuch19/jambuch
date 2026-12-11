import type { MetadataRoute } from "next";

// /robots.txt. Everything public may be read; the admin panel, the API and sign-in are not
// pages for crawlers. Private-link pages (invites, confirmations, reports) carry noindex
// themselves and are not listed in the sitemap.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/auth/"] }],
    sitemap: "https://jambuch.in/sitemap.xml",
    host: "https://jambuch.in",
  };
}
