// Dopo `astro build`: rinomina i file che Cloudflare Pages legge con un nome che inizia per "_".
import { rename, access } from 'node:fs/promises';

const pairs = [['dist/redirects.txt', 'dist/_redirects']];
for (const [from, to] of pairs) {
  try {
    await access(from);
    await rename(from, to);
    console.log(`[postbuild] ${from} → ${to}`);
  } catch {
    console.warn(`[postbuild] ${from} non trovato`);
  }
}
