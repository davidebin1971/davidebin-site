import { defineConfig } from 'astro/config';

// Sito statico: Cloudflare Pages esegue `npm run build` e pubblica la cartella dist/.
export default defineConfig({
  site: 'https://www.davidebin.org',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
});
