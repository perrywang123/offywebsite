import { sitemapEntries } from "@/server/catalog/sitemap";

export const dynamic = "force-dynamic";

function xml(s: string) {
  return s.replace(
    /[<>&"']/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!,
  );
}

export async function GET() {
  try {
    const entries = await sitemapEntries();
    const body =
      `<?xml version="1.0" encoding="UTF-8"?>` +
      `<urlset xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">` +
      entries
        .map((e) => {
          const lastmod = e.lastModified ? `<lastmod>${xml(e.lastModified)}</lastmod>` : "";
          const image = e.image
            ? `<image:image><image:loc>${xml(e.image)}</image:loc>${e.imageTitle ? `<image:title>${xml(e.imageTitle)}</image:title>` : ""}</image:image>`
            : "";
          const href = xml(e.url);
          const links = Object.entries(e.alternates.languages)
            .map(
              ([lang, link]) =>
                `<xhtml:link rel="alternate" hreflang="${xml(lang)}" href="${xml(link)}"/>`,
            )
            .join("");
          return `<url><loc>${href}</loc>${lastmod}${links}${image}</url>`;
        })
        .join("") +
      `</urlset>`;
    return new Response(body, {
      headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch {
    return new Response("Sitemap temporarily unavailable", {
      status: 503,
      headers: { "Cache-Control": "no-store", "Retry-After": "60" },
    });
  }
}
