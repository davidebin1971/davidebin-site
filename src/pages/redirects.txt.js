// Diventa dist/_redirects dopo la compilazione (vedi scripts/postbuild.mjs):
// porta i vecchi indirizzi di WordPress sulle nuove pagine, così i link già condivisi funzionano.
import { allPosts } from '../lib/posts.js';

const STATIC = [
  ['/work', '/#cosa-faccio'],
  ['/work/', '/#cosa-faccio'],
  ['/passions', '/#passioni'],
  ['/passions/', '/#passioni'],
  ['/about', '/#chi-sono'],
  ['/about/', '/#chi-sono'],
  ['/feed', '/rss.xml'],
  ['/feed/', '/rss.xml'],
  ['/category/*', '/blog/'],
  ['/author/*', '/#chi-sono'],
];

export function GET() {
  const lines = STATIC.map(([from, to]) => `${from} ${to} 301`);
  for (const p of allPosts()) {
    if (!p.oldUrl) continue;
    try {
      const from = new URL(p.oldUrl).pathname;
      const to = `/blog/${p.slug}/`;
      if (from !== to) {
        lines.push(`${from} ${to} 301`);
        if (from.endsWith('/')) lines.push(`${from.slice(0, -1)} ${to} 301`);
      }
    } catch { /* URL non valido: ignorato */ }
  }
  return new Response(lines.join('\n') + '\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
