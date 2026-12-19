// Cloudflare Pages Function: riceve il modulo contatti e crea una scheda nel database Notion
// "Contatti dal sito davidebin.org".
// Variabili d'ambiente (Cloudflare Pages → Settings → Variables and secrets):
//   NOTION_TOKEN        chiave dell'integrazione Notion (secret), con permesso "Inserisci contenuti"
//   NOTION_CONTACTS_DB  ID del database dei contatti (facoltativa: c'è già quello giusto qui sotto)

const DEFAULT_CONTACTS_DB = '43bd92da375d81f680c9c1195b87e683';

const back = (request, state) =>
  Response.redirect(new URL(`/?messaggio=${state}#contatti`, request.url).toString(), 303);

const clip = (v, max) => String(v ?? '').trim().slice(0, max);

// Notion accetta al massimo 2000 caratteri per blocco di testo
const chunks = (text, size = 1900) => {
  const out = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out.length ? out : [''];
};
const rich = (text) => chunks(text).map((c) => ({ type: 'text', text: { content: c } }));

export async function onRequestPost({ request, env }) {
  let form;
  try {
    form = await request.formData();
  } catch {
    return back(request, 'errore');
  }

  // Campo trappola per i bot: un umano non lo vede e non lo compila.
  if (clip(form.get('sito'), 200)) return back(request, 'inviato');

  const nome = clip(form.get('nome'), 120);
  const azienda = clip(form.get('azienda'), 160);
  const email = clip(form.get('email'), 200);
  // I browser inviano gli a capo come \r\n: li uniformo prima di dividere i paragrafi
  const messaggio = clip(String(form.get('messaggio') ?? '').replace(/\r\n?/g, '\n'), 5000);

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (!nome || !emailOk || !messaggio || !env.NOTION_TOKEN) {
    return back(request, 'errore');
  }

  const databaseId = (env.NOTION_CONTACTS_DB || DEFAULT_CONTACTS_DB).replace(/-/g, '');

  const page = {
    parent: { database_id: databaseId },
    properties: {
      Nome: { title: [{ type: 'text', text: { content: nome } }] },
      Azienda: { rich_text: azienda ? [{ type: 'text', text: { content: azienda } }] : [] },
      Email: { email },
      Messaggio: { rich_text: rich(messaggio.slice(0, 1900)) },
      Ricevuto: { date: { start: new Date().toISOString() } },
      Stato: { status: { name: 'Nuovo' } },
      Fonte: { select: { name: 'davidebin.org' } },
    },
    // Il testo completo va anche nel corpo della scheda, diviso in paragrafi
    children: messaggio.split(/\n{2,}/).filter(Boolean).slice(0, 90).map((p) => ({
      object: 'block',
      type: 'paragraph',
      paragraph: { rich_text: rich(p) },
    })),
  };

  try {
    const res = await fetch('https://api.notion.com/v1/pages', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.NOTION_TOKEN}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(page),
    });
    if (!res.ok) {
      console.error('Notion', res.status, await res.text());
      return back(request, 'errore');
    }
    return back(request, 'inviato');
  } catch (err) {
    console.error('Notion', err);
    return back(request, 'errore');
  }
}

export function onRequestGet({ request }) {
  return Response.redirect(new URL('/#contatti', request.url).toString(), 302);
}
