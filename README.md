# davidebin.org

Sito personale di Davide Bin: pagina unica (lavoro + passioni) e blog scritto in Notion.
Costruito con [Astro](https://astro.build), ospitato su Cloudflare Pages. Niente WordPress, niente database da mantenere.

## Come funziona

```
Notion (scrivi)  →  GitHub (codice)  →  Cloudflare Pages (costruisce e pubblica)  →  www.davidebin.org
```

- **Testi della home**: `src/pages/index.astro`. Contatti, link e Partita IVA: `src/lib/site.js`.
- **Stile**: `src/styles/global.css`, con i valori del design system "Davide Bin".
- **Blog**: gli articoli con Stato = *Pubblicato* nel database Notion "Blog davidebin.org".
  A ogni compilazione `scripts/fetch-notion.mjs` li legge, scarica le immagini in `public/blog-img/`
  e li salva in `src/data/posts.json`.
- **Modulo contatti**: `functions/api/contatti.js` inoltra il messaggio a un webhook n8n.
- **Vecchi indirizzi WordPress**: generati in `dist/_redirects` (vedi `src/pages/redirects.txt.js`).

## Messa online (una volta sola)

### 1. GitHub
1. Crea un account su github.com, se non lo hai.
2. Crea un repository privato chiamato `davidebin-site`.
3. Carica il contenuto di questa cartella (trascinando i file nella pagina del repository, o con GitHub Desktop).
   Non serve caricare `node_modules/` né `dist/`.

### 2. Integrazione Notion (la chiave per leggere il blog)
1. Vai su notion.so/profile/integrations → **Nuova integrazione**, tipo *Interna*, nome "Sito davidebin.org".
   Permessi: solo **Lettura contenuti**.
2. Copia la chiave segreta (inizia con `ntn_`). **Non incollarla in chat né in un file del repository.**
3. Apri il database "Blog davidebin.org" in Notion → menu `•••` → **Connessioni** → aggiungi "Sito davidebin.org".

### 3. Cloudflare Pages
1. Crea un account su cloudflare.com (piano gratuito).
2. **Workers & Pages → Crea → Pages → Collega a Git** → scegli il repository `davidebin-site`.
3. Impostazioni di build:
   - Framework: **Astro**
   - Comando di build: `npm run build`
   - Cartella di output: `dist`
4. **Variabili d'ambiente** (Settings → Variables and secrets), tutte come *Secret* tranne la prima:
   | Nome | Valore |
   |---|---|
   | `NODE_VERSION` | `22` |
   | `NOTION_TOKEN` | la chiave dell'integrazione Notion |
   | `NOTION_DATABASE_ID` | `43ad92da375d814881a1e614c9ff094e` |
   | `CONTACT_WEBHOOK_URL` | l'URL del webhook n8n per il modulo contatti |
   | `CONTACT_WEBHOOK_SECRET` | una parola segreta a piacere, da controllare in n8n (facoltativa) |
5. Avvia il primo deploy. Il sito è visibile su un indirizzo `*.pages.dev` per controllarlo prima del passaggio.

### 4. Modulo contatti in n8n
Crea un workflow con un nodo **Webhook** (metodo POST). Riceve un JSON con
`nome`, `azienda`, `email`, `messaggio`, `pagina`, `ricevuto`.
Da lì: invio email a te, e se vuoi una scheda nel CRM Notion.
Se usi `CONTACT_WEBHOOK_SECRET`, controlla che l'intestazione `X-Webhook-Secret` corrisponda.

### 5. Aggiornare il blog quando pubblichi
Cloudflare → progetto → Settings → Builds → **Deploy hooks** → crea un hook "Notion" e copia l'URL.
Poi scegli tu come chiamarlo (una richiesta POST all'URL fa ripartire la build):
- un workflow n8n programmato (per esempio ogni ora, o ogni notte);
- un pulsante in Notion che chiama un webhook n8n, che a sua volta chiama il deploy hook.

### 6. Dominio davidebin.org (alla fine)
Il dominio è su Squarespace Domains (ex Google Domains).
In Cloudflare Pages → **Custom domains** → aggiungi `www.davidebin.org` e `davidebin.org`:
Cloudflare indica i record DNS da creare su Squarespace.
**Prima di toccare i DNS** controlla i record della posta (MX, SPF, DKIM) se usi davide@davidebin.org: non vanno cancellati.

## Lavorare in locale (facoltativo)

```bash
npm install
npm run dev        # anteprima su http://localhost:4321
npm run build      # compila in dist/
```
Senza `NOTION_TOKEN` il sito usa gli articoli già salvati in `src/data/posts.json`.

## Foto delle passioni
Metti le foto in `public/img/passioni/` e scrivi il percorso nel campo `img` della passione
in `src/pages/index.astro` (es. `img: '/img/passioni/moto.jpg'`). Senza foto la card mostra solo il testo.
