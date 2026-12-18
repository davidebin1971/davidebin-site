// Legge gli articoli "Pubblicato" dal database Notion del blog e li salva in src/data/posts.json.
// Le immagini (anche quelle collegate al vecchio WordPress) vengono scaricate in public/blog-img/,
// così il sito non dipende da link esterni che possono scadere.
//
// Variabili d'ambiente (in Cloudflare Pages → Settings → Variables):
//   NOTION_TOKEN        chiave dell'integrazione Notion (secret)
//   NOTION_DATABASE_ID  ID del database "Blog davidebin.org"
// Senza NOTION_TOKEN lo script non tocca posts.json: il sito si compila con gli articoli già salvati.

import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const TOKEN = process.env.NOTION_TOKEN;
const DATABASE_ID = (process.env.NOTION_DATABASE_ID || '43ad92da375d814881a1e614c9ff094e').replace(/-/g, '');
const API = 'https://api.notion.com/v1';
const OUT_JSON = path.resolve('src/data/posts.json');
const IMG_DIR = path.resolve('public/blog-img');

if (!TOKEN) {
  console.log('[notion] NOTION_TOKEN assente: uso gli articoli già salvati in src/data/posts.json');
  process.exit(0);
}

async function notion(endpoint, { method = 'GET', body } = {}, attempt = 1) {
  const res = await fetch(`${API}${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Notion-Version': '2022-06-28',
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 429 && attempt < 5) {
    const wait = Number(res.headers.get('retry-after') || 1) * 1000;
    await new Promise((r) => setTimeout(r, wait));
    return notion(endpoint, { method, body }, attempt + 1);
  }
  if (!res.ok) throw new Error(`Notion ${res.status} su ${endpoint}: ${await res.text()}`);
  return res.json();
}

async function queryAll() {
  const pages = [];
  let cursor;
  do {
    const data = await notion(`/databases/${DATABASE_ID}/query`, {
      method: 'POST',
      body: {
        filter: { property: 'Stato', status: { equals: 'Pubblicato' } },
        sorts: [{ property: 'Data', direction: 'descending' }],
        start_cursor: cursor,
        page_size: 100,
      },
    });
    pages.push(...data.results);
    cursor = data.has_more ? data.next_cursor : undefined;
  } while (cursor);
  return pages;
}

async function childrenOf(blockId) {
  const blocks = [];
  let cursor;
  do {
    const q = cursor ? `?page_size=100&start_cursor=${cursor}` : '?page_size=100';
    const data = await notion(`/blocks/${blockId}/children${q}`);
    for (const b of data.results) {
      if (b.has_children && b.type !== 'child_page' && b.type !== 'child_database') {
        b.children = await childrenOf(b.id);
      }
      blocks.push(b);
    }
    cursor = data.has_more ? data.next_cursor : undefined;
  } while (cursor);
  return blocks;
}

// ---------- Immagini ----------
const downloaded = new Map();
async function localImage(url) {
  if (!url) return '';
  if (downloaded.has(url)) return downloaded.get(url);
  const clean = url.split('?')[0];
  const ext = (path.extname(clean).toLowerCase().match(/^\.(jpe?g|png|gif|webp|avif|svg)$/) || ['.jpg'])[0];
  const name = createHash('sha1').update(clean).digest('hex').slice(0, 16) + ext;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    await mkdir(IMG_DIR, { recursive: true });
    await writeFile(path.join(IMG_DIR, name), Buffer.from(await res.arrayBuffer()));
    const local = `/blog-img/${name}`;
    downloaded.set(url, local);
    return local;
  } catch (err) {
    console.warn(`[notion] immagine non scaricata (${err.message}): ${clean}`);
    // Un file Notion scade dopo un'ora: meglio nessuna immagine che un link rotto.
    const fallback = /amazonaws\.com|notion-static|secure\.notion/.test(url) ? '' : url;
    downloaded.set(url, fallback);
    return fallback;
  }
}
const fileUrl = (f) => (f?.type === 'external' ? f.external?.url : f?.file?.url) || '';

// ---------- Testo ----------
const esc = (s = '') => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = (rt = []) => rt.map((t) => t.plain_text).join('');
function rich(rt = []) {
  return rt.map((t) => {
    let s = esc(t.plain_text).replace(/\n/g, '<br>');
    const a = t.annotations || {};
    if (a.code) s = `<code>${s}</code>`;
    if (a.bold) s = `<strong>${s}</strong>`;
    if (a.italic) s = `<em>${s}</em>`;
    if (a.strikethrough) s = `<s>${s}</s>`;
    if (a.underline) s = `<u>${s}</u>`;
    const href = t.href || t.text?.link?.url;
    if (href) s = `<a href="${esc(href)}">${s}</a>`;
    return s;
  }).join('');
}

async function figure(b) {
  const data = b.image;
  const src = await localImage(fileUrl(data));
  if (!src) return '';
  const cap = plain(data.caption);
  return { src, alt: cap, html: `<figure><img src="${esc(src)}" alt="${esc(cap)}" loading="lazy">${cap ? `<figcaption>${rich(data.caption)}</figcaption>` : ''}</figure>` };
}

async function render(blocks = []) {
  let html = '';
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const t = b.type;
    const v = b[t] || {};
    const kids = b.children ? await render(b.children) : '';

    if (t === 'bulleted_list_item' || t === 'numbered_list_item' || t === 'to_do') {
      const tag = t === 'numbered_list_item' ? 'ol' : 'ul';
      let items = '';
      while (i < blocks.length && blocks[i].type === t) {
        const c = blocks[i];
        const inner = c.children ? await render(c.children) : '';
        const box = t === 'to_do' ? `<input type="checkbox" disabled${c.to_do.checked ? ' checked' : ''}> ` : '';
        items += `<li>${box}${rich(c[t].rich_text)}${inner}</li>`;
        i++;
      }
      i--;
      html += `<${tag}>${items}</${tag}>`;
      continue;
    }

    if (t === 'image') {
      // Immagini consecutive senza didascalia → galleria
      const run = [];
      while (i < blocks.length && blocks[i].type === 'image') { run.push(blocks[i]); i++; }
      i--;
      const figs = (await Promise.all(run.map(figure))).filter(Boolean);
      if (figs.length > 1 && figs.every((f) => !f.alt)) {
        html += `<div class="gallery">${figs.map((f) => `<a href="${esc(f.src)}"><img src="${esc(f.src)}" alt="" loading="lazy"></a>`).join('')}</div>`;
      } else {
        html += figs.map((f) => f.html).join('');
      }
      continue;
    }

    switch (t) {
      case 'paragraph': { const r = rich(v.rich_text); if (r) html += `<p>${r}</p>`; html += kids; break; }
      case 'heading_1': case 'heading_2': html += `<h2>${rich(v.rich_text)}</h2>`; html += kids; break;
      case 'heading_3': html += `<h3>${rich(v.rich_text)}</h3>`; html += kids; break;
      case 'quote': html += `<blockquote><p>${rich(v.rich_text)}</p>${kids}</blockquote>`; break;
      case 'callout': html += `<div class="callout">${v.icon?.emoji ? `<span aria-hidden="true">${v.icon.emoji}</span>` : ''}<div><p>${rich(v.rich_text)}</p>${kids}</div></div>`; break;
      case 'toggle': html += `<details><summary>${rich(v.rich_text)}</summary>${kids}</details>`; break;
      case 'divider': html += '<hr>'; break;
      case 'code': html += `<pre><code>${esc(plain(v.rich_text))}</code></pre>`; break;
      case 'column_list': html += `<div class="columns">${kids}</div>`; break;
      case 'column': html += `<div>${kids}</div>`; break;
      case 'table': {
        const rows = (b.children || []).map((r, ri) => {
          const cellTag = ri === 0 && v.has_column_header ? 'th' : 'td';
          return `<tr>${r.table_row.cells.map((c) => `<${cellTag}>${rich(c)}</${cellTag}>`).join('')}</tr>`;
        }).join('');
        html += `<table>${rows}</table>`;
        break;
      }
      case 'video': case 'embed': case 'bookmark': case 'link_preview': case 'file': case 'pdf': {
        const url = v.url || fileUrl(v);
        if (url && !/amazonaws\.com/.test(url)) html += `<p><a href="${esc(url)}">${esc(plain(v.caption) || url)}</a></p>`;
        break;
      }
      default:
        if (kids) html += kids;
    }
  }
  return html;
}

const prop = (p, name) => p.properties?.[name];
const slugify = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function main() {
  const pages = await queryAll();
  console.log(`[notion] ${pages.length} articoli pubblicati`);
  const posts = [];
  for (const p of pages) {
    const title = plain(prop(p, 'Titolo')?.title);
    const slug = slugify(plain(prop(p, 'Slug')?.rich_text) || title);
    if (!title || !slug) continue;
    const coverProp = prop(p, 'Copertina')?.files?.[0];
    const cover = await localImage(fileUrl(coverProp) || fileUrl(p.cover));
    const blocks = await childrenOf(p.id);
    const html = await render(blocks);
    const words = html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
    posts.push({
      title,
      slug,
      date: prop(p, 'Data')?.date?.start || p.created_time.slice(0, 10),
      category: prop(p, 'Categoria')?.select?.name || '',
      excerpt: plain(prop(p, 'Estratto')?.rich_text),
      cover,
      oldUrl: prop(p, 'Vecchio URL')?.url || '',
      readingMinutes: Math.max(1, Math.round(words / 200)),
      html,
    });
  }
  // Se Notion risponde vuoto per errore di permessi, non cancellare il blog: avvisa e tieni il vecchio file.
  if (posts.length === 0) {
    const old = JSON.parse(await readFile(OUT_JSON, 'utf8').catch(() => '[]'));
    if (old.length) {
      console.warn("[notion] nessun articolo letto: tengo quelli salvati. Controlla che l'integrazione abbia accesso al database.");
      return;
    }
  }
  await writeFile(OUT_JSON, JSON.stringify(posts, null, 2));
  console.log(`[notion] salvati ${posts.length} articoli in src/data/posts.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
