# 🧹 Clean Duo

Web app **PWA mobile-first** per gestire le faccende di casa in modo **gamificato**:
stanze con indicatore di pulizia, azioni ricorrenti, stelle, classifica settimanale/mensile e premio.
Il database è **un singolo file JSON su Google Drive**, condiviso tra i membri della casa. Nessun backend.

- **Stack:** React 19 · Vite · TypeScript · Tailwind CSS · Framer Motion · Lucide · `vite-plugin-pwa`
- **Design:** *Material Design 3* con i principi di M3 Expressive. I colori nascono da un solo seed (`#B0520F`): `npm run theme -- #RRGGBB` rigenera `src/theme/colors.css` (poi aggiorna i colori della barra di stato in `index.html`, `src/lib/theme.ts` e `vite.config.ts`: un test controlla che coincidano). Tipografia, forme, elevazione, stati e motion sono in `src/theme/tokens.css`; Tailwind li espone come classi (`bg-primary`, `rounded-lg`, `text-title-large`…). Temi: **Modalità Mochi** (chiara), **Modalità Zenitsu** (scura) o automatica, in Impostazioni → Aspetto.
- **Prima pagina:** «Accedi con Google». Dopo l'accesso la casa viene ritrovata su Drive; se non c'è si crea o ci si unisce con il Picker. «Prova senza accedere» apre la demo con dati di esempio salvati in locale.

---

## Sviluppo locale

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # build di produzione (tsc + vite + service worker)
npm run preview
```

Le credenziali Google si inseriscono dall'app (**Impostazioni → Google Drive**) oppure si precompilano con un file `.env.local`
(vedi `.env.example`).

---

## Versioni e «Novità»
L'app ha una versione `2.0.N`, dove **N è il numero della pull request** (la 2.0.0 è la PR 72; fino alla PR 71 le versioni erano `1.0.N`). La versione corrente è quella della voce in cima a `src/changelog.ts` (`APP_VERSION`); compare in **Impostazioni → Info sull'app** (con il logo, la tagline, il pulsante «Novità» e i riferimenti dell'autore, in `src/lib/about.ts`).

Dopo ogni aggiornamento l'app mostra una finestra «Novità» con le voci successive all'ultima versione vista (chi installa l'app per la prima volta non la vede); da «Info sull'app» il pulsante «Novità» riapre tutta la cronologia.

**Aggiornamenti dell'app**: quando c'è una versione nuova compare in alto l'avviso «Nuova versione disponibile» con «Aggiorna» e «Più tardi» (`src/components/UpdatePrompt.tsx`): l'app si aggiorna da sola solo nei momenti sicuri (appena aperta, prima che tocchi qualcosa, o quando va in background; mai con un foglio aperto o una bozza, vedi `src/lib/updateGuard.ts`); altrimenti resta l'avviso. Cerca aggiornamenti ogni ora e a ogni ritorno in primo piano; l'avviso non compare se c'è un foglio aperto. Dopo l'aggiornamento si apre la finestra «Novità».

**Release automatiche**: a ogni merge su `main`, `.github/workflows/release.yml` crea (se manca) il tag `v2.0.N` e la GitHub Release con il testo della voce in cima al changelog (`scripts/release-notes.mjs`).

**Controlli e dipendenze**: su ogni PR la CI (`.github/workflows/ci.yml`) esegue test, build, `npm audit` (solo avviso) e le prove nel browser (e2e, sotto); Dependabot (`.github/dependabot.yml`) apre ogni settimana una PR raggruppata con gli aggiornamenti minori e patch, e a parte quelli di sicurezza.

**Ogni PR aggiunge in cima a `src/changelog.ts` una voce** con la propria versione (`2.0.<numero della PR>`), un titolo e le novità in italiano e in inglese: un test (`src/changelog.test.ts`) controlla che le voci siano complete e in ordine e che `package.json`, `package-lock.json` e la voce in cima abbiano la stessa versione. Il workflow `.github/workflows/version-check.yml` controlla su ogni PR (tranne quelle di Dependabot) che la versione sia `1.0.<numero PR>` e che la voce esista.

**Prove nel browser (e2e)**: gli script in `e2e/` aprono l'app in un Chromium vero con Playwright, nella demo locale (nessun account Google): prima pagina, schede, completare un'azione, reminders, tema e lingua, «Novità». In locale:

```bash
npm run build && npx vite preview --port 4173 &
npm install --no-save playwright@1.63.0 && npx playwright install chromium
node e2e/tabs.cjs            # uno script; con una cartella come argomento salva anche gli screenshot
```

Un nuovo script va aggiunto all'elenco nel job `e2e` di `.github/workflows/ci.yml`.

## Deploy su GitHub Pages

1. Pubblica il repository su GitHub e vai su **Settings → Pages → Build and deployment → Source: _GitHub Actions_**.
2. Fai push su `main`: il workflow `.github/workflows/deploy.yml` esegue build e deploy.
3. Il `base` path (`/<nome-repo>/`) è calcolato automaticamente da `vite.config.ts` (override con la variabile `VITE_BASE`).
4. L'app sarà su `https://<tuo-utente>.github.io/<nome-repo>/`.
   **Dominio personalizzato (clean-duo.duoapps.it):** si imposta in *Settings → Pages → Custom domain* (nessun file `CNAME` nel repo) e si imposta la variabile Actions `VITE_BASE=/` (vuota = `/<nome-repo>/`, indirizzo github.io). Serve un record DNS CNAME `clean-duo` → `<tuo-utente>.github.io` (zona Cloudflare); poi *Enforce HTTPS* e aggiorna origini OAuth, referrer della chiave API e `ALLOWED_ORIGINS` del Worker (tenendo anche le vecchie).
5. *(Facoltativo)* In **Settings → Secrets and variables → Actions → Variables** crea `VITE_GOOGLE_CLIENT_ID`,
   `VITE_GOOGLE_API_KEY`, `VITE_GOOGLE_APP_ID` per averle già precompilate nella build.
   Sono identificativi pubblici (finiscono comunque nel JavaScript), non segreti.

### Installazione come app
- **iOS (Safari):** Condividi → *Aggiungi alla schermata Home*.
- **Android (Chrome):** menu ⋮ → *Installa app*.

---

## Configurare Google Cloud (passo-passo)

### 1. Crea il progetto
1. Vai su <https://console.cloud.google.com/> e accedi.
2. Selettore progetti (in alto) → **Nuovo progetto** → nome es. `clean-duo` → **Crea**.

### 2. Abilita le API
**API e servizi → Libreria**, cerca e abilita:
- **Google Drive API**
- **Google Picker API** (serve per far aprire all'altro membro il file condiviso, vedi sotto)

### 3. Schermata di consenso OAuth
1. **API e servizi → Schermata consenso OAuth** (o *Google Auth Platform → Branding*).
2. Tipo utente: **Esterno**. Compila nome app (`Clean Duo`), email di assistenza e email dello sviluppatore.
3. **Ambiti (Scopes)** → aggiungi `https://www.googleapis.com/auth/drive.file`.
   È uno scope *non sensibile*: l'app vede **solo** i file che crea o che l'utente apre con il Picker, mai il resto del Drive.
4. **Utenti di test**: finché l'app è in modalità *Testing* aggiungi le email Google di **tutti i membri della casa**.
   (In alternativa premi *Pubblica app*: con solo `drive.file` non serve la verifica di Google.)

### 3b. Pubblicare l'app (consigliato)
Se resta in *Testing* i token di rinnovo scadono dopo 7 giorni. In *Google Auth Platform → Branding* compila: nome app, email di assistenza, **home page** `https://<utente>.github.io/<repo>/`, **informativa sulla privacy** `https://<utente>.github.io/<repo>/privacy.html` (inclusa nell'app), email dello sviluppatore. Poi *Pubblico → Pubblica app*. Con il solo scope `drive.file` non serve la verifica di Google.

### 4. Ottieni il Client ID
1. **Credenziali → Crea credenziali → ID client OAuth**.
2. Tipo applicazione: **Applicazione web**.
3. **Origini JavaScript autorizzate** — aggiungi *solo l'origine, senza percorso e senza `/` finale*:
   - `https://<tuo-utente>.github.io`
   - `http://localhost:5173` (per lo sviluppo)
4. Non servono URI di reindirizzamento (si usa il token model di Google Identity Services).
5. Copia il **Client ID** (`xxxx.apps.googleusercontent.com`).

### 5. API Key e App ID per il Picker (consigliato per la condivisione)
1. **Credenziali → Crea credenziali → Chiave API**. Poi *Limita chiave*:
   - *Limitazioni applicazione* → **Referrer HTTP** → `https://<tuo-utente>.github.io/*` (e `http://localhost:5173/*`);
   - *Limitazioni API* → solo **Google Picker API**.
2. L'**App ID** è il **numero del progetto** (Dashboard → *Informazioni sul progetto*, cifre tipo `123456789012`).

### 6. Inserisci le credenziali nell'app
Apri l'app → **Impostazioni → Google Drive → Configura credenziali Google** → incolla Client ID, API Key e App ID → *Salva*.

---

## Creare la casa e collegare il secondo membro

### Membro 1 (crea la casa)
1. Impostazioni → **Accedi con Google**.
2. Dai un nome alla casa e premi **Crea su Drive**: viene creato `cleanduo-db.json` nel tuo Drive.
   > Se avevi già creato la casa con una versione precedente, il file ha un altro nome: rinominalo in `cleanduo-db.json` direttamente su Drive e l'app lo ritroverà al prossimo accesso.
3. Sotto *Invita via email* inserisci l'email Google del partner → riceve l'accesso **in scrittura** al file
   (via Drive API `permissions.create`). Puoi anche copiare l'**ID del file**.
4. Aggiungi i membri (o lascia che ciascuno usi **Aggiungi me**).

### Membro 2 (si unisce)
1. Il membro 1 apre *Impostazioni → Sincronizzazione*, invita l'email del partner e gli manda il **link d'invito** (pulsante di condivisione accanto al link): ha la forma `https://<utente>.github.io/<repo>/#join=<id del file>`.
2. Il partner apre il link, preme **Accedi con Google** e poi **Scegli il file e unisciti**: il selettore di Google mostra **solo** il file della casa, un tocco e l'app ottiene il permesso di aprirlo (si fa una volta sola).
3. Viene aggiunto da solo tra i membri (con il nome del suo account Google, che può cambiare) e la casa si apre.

Senza link: *Accedi con Google → Scegli il database della casa* (selettore con «Condivisi con me») oppure incolla l'ID del file.

> **Su iPhone** il selettore di Google può mostrare «Can't access your Google Account… cookie»: è Safari che blocca i cookie di terze parti. Si risolve accedendo con l'**accesso persistente** (login con pagina intera, vedi `worker/README.md`) oppure consentendo i cookie per il sito in *Impostazioni → Safari*.

> ⚠️ **Perché il Picker?** Con lo scope ristretto `drive.file` un'app può accedere a un file creato da qualcun altro
> **solo dopo che l'utente lo ha scelto con il Google Picker**. Incollare l'ID funziona solo se quell'account ha già
> "aperto" il file con l'app (ad esempio il proprietario, o dopo una prima selezione col Picker). Per questo servono API Key e App ID.
> L'ID da solo basta sul secondo dispositivo del *proprietario*.

Da quel momento tutti leggono e scrivono lo stesso JSON. Se la tua email coincide con quella di un membro, l'app ti riconosce da sola;
altrimenti tocca **Sono io** accanto al tuo nome.

---

## Lingue, temi e notifiche

- **Lingue:** italiano e inglese (*Impostazioni → Aspetto*; «Automatico» segue il telefono).
- **Temi:** Modalità Mochi, Modalità Zenitsu o automatico.
- **Notifiche:** una campanella nell'app avvisa quando un altro completa o crea un'azione o entra un nuovo membro; in più un promemoria giornaliero delle azioni da fare (orario a scelta). Con l'app in primo piano compaiono come avviso, con l'app chiusa servono il server delle notifiche e l'email nel profilo.
- **Azioni con durata** (es. asciugatrice): nel form dell'azione si imposta la durata; il tap la avvia, resta «in corso» e alla fine si completa da sola (stelle a chi l'ha avviata) e arriva a tutti la notifica «Il task … è finito». Con l'app chiusa la notifica la invia il Worker (può arrivare con fino a 5 minuti di ritardo, il cron gira ogni 5 minuti); con l'app aperta è immediata.
- **Dipendenze tra azioni**: un'azione può partire «dopo un'altra». Resta in attesa (in *Prossime*, con «In attesa di …») e finisce tra le cose da fare quando l'altra viene completata o, se è a tempo, quando il tempo è finito. Dopo averla completata torna in attesa del prossimo completamento. Esempio: Asciugatrice (a tempo) → Stendere i panni.
- **Automazioni con i dispositivi (Tuya)**: collega un dispositivo (es. un distributore di crocchette): quando segnala qualcosa un'azione di Clean Duo va da sola tra le cose da fare e la casa riceve una notifica. Si configura in *Impostazioni → Automazioni*; richiede il Worker con le chiavi Tuya (vedi `worker/README.md`).
- **Note**: ogni azione può avere delle note (istruzioni, come si fa, quando farla). Nella lista compaiono in una riga che si apre con un tocco.
- **Azioni in più stanze**: un'azione può appartenere a più stanze, ognuna con il proprio ultimo completamento (la barra di pulizia di ogni stanza dipende dalla *sua* data). Dalla pagina **Oggi** il completamento vale per **tutte** le stanze; dalla **singola stanza** solo per quella; dal form dell'azione («Completa per stanza») si sceglie stanza per stanza. Le stelle sono sempre quelle dell'azione, una sola volta per completamento. Una stanza aggiunta dopo parte «mai fatta» (da fare); eliminando una stanza le azioni con più stanze restano, quelle con una sola si eliminano.
- **Icona per azione**: ogni azione può avere un'icona propria (circa 55 tra cui scegliere); di default usa quella della stanza.
- **Accesso persistente:** senza «Riconnetti» ogni ora.

Notifiche con l'app chiusa e accesso persistente richiedono un piccolo server gratuito su Cloudflare Workers: vedi **[worker/README.md](worker/README.md)**. Senza, tutto il resto funziona.

## Come funziona la sincronizzazione

| Evento | Cosa succede |
|---|---|
| Apertura app / ritorno in primo piano / ritorno online / ogni 60 s | Sync automatica |
| Ogni azione (completa, modifica…) | Salvataggio in cache locale + sync dopo ~0,8 s |
| Pulsante **Sync** (nell'intestazione o in Impostazioni) | Sync manuale |
| Offline | Si lavora sulla cache `localStorage`; le modifiche vengono inviate al ritorno della rete |

**Conflitti / race condition.** Prima di scrivere l'app rilegge il file e ne confronta la `version` di Drive:
1. legge file remoto + versione;
2. **unisce** locale e remoto (per entità, ultima modifica vince; i completamenti non si perdono mai: `lastCompletedAt` e contatori prendono il massimo; i log si uniscono per id; le cancellazioni usano "lapidi");
3. scrive solo se la versione remota è ancora quella letta, altrimenti ripete (max 5 tentativi).

Se due persone completano **la stessa azione quasi contemporaneamente** (< 2 minuti) conta un solo completamento: le stelle non vengono assegnate due volte.

**Sessione Google.** Senza il server il token OAuth dura ~1 ora: alla scadenza l'app tenta un rinnovo silenzioso e, se il browser lo blocca, compare **Riconnetti** (i dati locali non vanno persi). Con il server (accesso persistente) la sessione si rinnova da sola.

---

## Come si calcola la pulizia

- Ogni azione ha una **scadenza** (ultimo completamento + ricorrenza; per le settimanali con giorni specifici, il prossimo giorno scelto).
- Pulizia azione = tempo residuo / durata del ciclo (100% appena completata → 0% a scadenza passata).
- Pulizia stanza = media delle azioni **pesata per le stelle** (difficoltà). Colore da rosso a verde.
- Le azioni *una tantum* completate finiscono in archivio.

## Struttura

```
worker/                         server notifiche + accesso persistente (Cloudflare Worker)
src/
  i18n/                         italiano/inglese
  types.ts                      Room, Task, Member, ActivityLog, AppDatabase
  lib/clean.ts                  scadenze, ricorrenze, % pulizia
  lib/merge.ts                  merge anti-conflitto
  lib/demo.ts                   dati di esempio
  services/googleDriveService.ts  GIS OAuth, Drive v3, Picker, condivisione
  store/AppContext.tsx          stato, cache locale, sync
  store/UiContext.tsx           navigazione, sheet, completamento + animazione
  components/                   Oggi, Stanze, Sfida, Impostazioni, componenti Material 3
```

## Risoluzione problemi

- **`redirect_uri_mismatch` / `origin_mismatch`**: l'URL dell'app non è tra le *Origini JavaScript autorizzate* (solo origine, es. `https://utente.github.io`).
- **`access_denied` / app non verificata**: aggiungi la tua email tra gli *Utenti di test* oppure pubblica l'app.
- **404 aprendo il file del partner**: usa il Picker (vedi nota sopra).
- **Icone PWA**: sorgente in `assets/icon-source.jpg`, rigenerabili con `npm run icons` (richiede Python + Pillow).

---

## Licenza

Codice rilasciato con [licenza MIT](LICENSE). Privacy e cookie: [informativa](public/privacy.html).
