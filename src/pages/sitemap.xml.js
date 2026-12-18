import { allPosts } from '../lib/posts.js';
import { SITE } from '../lib/site.js';

export function GET() {
  const urls = ['/', '/blog/', '/privacy/', ...allPosts().map((p) => `/blog/${p.slug}/`)];
  const body = urls.map((u) => `<url><loc>${SITE.url}${u}</loc></url>`).join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
}
