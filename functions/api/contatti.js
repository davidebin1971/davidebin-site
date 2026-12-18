// Cloudflare Pages Function: riceve il modulo contatti e lo inoltra a un webhook n8n.
// Variabili d'ambiente (Cloudflare Pages → Settings → Variables and secrets):
//   CONTACT_WEBHOOK_URL     URL del webhook n8n che riceve il messaggio (secret)
//   CONTACT_WEBHOOK_SECRET  facoltativa: inviata nell'intestazione X-Webhook-Secret, da controllare in n8n

const back = (request, state) =>
  Response.redirect(new URL(`/?messaggio=${state}#contatti`, request.url).toString(), 303);

const clip = (v, max) => String(v ?? '').trim().slice(0, max);

export async function onRequestPost({ request, env }) {
  let form;
  try {
    form = await request.formData();
  } catch {
    return back(request, 'errore');
  }

  // Campo trappola per i bot: un umano non lo vede e non lo compila.
  if (clip(form.get('sito'), 200)) return back(request, 'inviato');

  const data = {
    nome: clip(form.get('nome'), 120),
    azienda: clip(form.get('azienda'), 160),
    email: clip(form.get('email'), 200),
    messaggio: clip(form.get('messaggio'), 5000),
    pagina: 'davidebin.org',
    ricevuto: new Date().toISOString(),
  };

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email);
  if (!data.nome || !emailOk || !data.messaggio || !env.CONTACT_WEBHOOK_URL) {
    return back(request, 'errore');
  }

  try {
    const res = await fetch(env.CONTACT_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(env.CONTACT_WEBHOOK_SECRET ? { 'X-Webhook-Secret': env.CONTACT_WEBHOOK_SECRET } : {}),
      },
      body: JSON.stringify(data),
    });
    return back(request, res.ok ? 'inviato' : 'errore');
  } catch {
    return back(request, 'errore');
  }
}

export function onRequestGet({ request }) {
  return Response.redirect(new URL('/#contatti', request.url).toString(), 302);
}
