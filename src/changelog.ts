/**
 * Novità dell'app («What's new»), dalla più recente. La versione è `2.0.<numero della PR>` (era `1.0.<numero della PR>` fino alla PR 71; la PR 72 è la 2.0.0).
 * Ogni PR aggiunge in cima una voce con la sua versione: la versione dell'app è quella della voce in cima (`APP_VERSION`).
 * Il file non importa nulla dall'app: lo legge anche `scripts/release-notes.mjs` (GitHub Release) con Node.
 */
export interface ChangeEntry {
  version: string
  /** AAAA-MM-GG, facoltativa per le voci più vecchie */
  date?: string
  title: { it: string; en: string }
  items: Array<{ it: string; en: string }>
}

export const CHANGELOG: ChangeEntry[] = [
  {
    version: '2.0.86', date: '2026-12-31',
    title: { it: 'Tutte le app Duo', en: 'All the Duo apps' },
    items: [
      { it: 'In Impostazioni → Info sull’app c’è il link a duoapps.it, la pagina di Zenitsu, Mochi e delle loro app.', en: 'Settings → About the app now links to duoapps.it, the page of Zenitsu, Mochi and their apps.' },
    ],
  },
  {
    version: '2.0.85', date: '2026-12-30',
    title: { it: 'Widget per iPhone, con la spunta', en: 'iPhone widget you can tick' },
    items: [
      { it: 'Reminder e azioni da fare sulla schermata Home dell’iPhone: si spuntano dal widget, senza aprire l’app. Si collega una volta da Impostazioni → Automazioni → «Widget per iPhone», con il codice che mostra il widget.', en: 'Reminders and to-dos on the iPhone Home Screen: tick them off from the widget, without opening the app. Connect it once in Settings → Automations → “iPhone widget”, with the code the widget shows.' },
      { it: 'Le stelle vanno a chi ha collegato il widget e gli altri ricevono la solita notifica; un secondo tocco annulla.', en: 'The stars go to whoever connected the widget and the others get the usual notification; a second tap undoes it.' },
    ],
  },
  {
    version: '2.0.83', date: '2026-12-27',
    title: { it: 'Pagina Reminders più pulita', en: 'Cleaner Reminders page' },
    items: [
      { it: 'Tolto il riquadro fisso per aggiungere un reminder dalla pagina Reminders: si aggiunge dal pulsante «+» (o dal pulsante nello stato vuoto).', en: 'Removed the inline add-reminder card from the Reminders page: use the “+” button (or the empty-state button) instead.' },
    ],
  },
  {
    version: '2.0.82', date: '2026-12-27',
    title: { it: 'Modulo dei reminder allineato', en: 'Aligned reminder form' },
    items: [
      { it: 'Il foglio «Nuovo reminder» usa la barra con «Annulla» e «Aggiungi» in alto e campi data/ora e priorità coerenti con gli altri moduli.', en: 'The “New reminder” sheet now uses the top bar with “Cancel” and “Add” and date/time and priority fields consistent with the other forms.' },
    ],
  },
  {
    version: '2.0.81', date: '2026-12-27',
    title: { it: 'Design allineato a Money Duo e Meal Duo', en: 'Design aligned with Money Duo and Meal Duo' },
    items: [
      { it: 'I campi dei moduli hanno lo stile outlined con l’etichetta sul bordo, i gruppi tonali nei fogli e la coppia di mascotte nella barra in alto e nella schermata iniziale.', en: 'Form fields now use the outlined style with the label in the border, tonal groups in sheets, and the mascot pair in the top bar and welcome screen.' },
    ],
  },
  {
    version: '2.0.80', date: '2026-12-26',
    title: { it: 'Iniziali al posto degli animaletti', en: 'Initials instead of animals' },
    items: [
      { it: 'Ogni persona ora è rappresentata dall’iniziale del suo nome, sul colore che ha scelto. Nella scheda del membro non si sceglie più l’animaletto.', en: 'Each person is now shown by the initial of their name, on the colour they picked. You no longer choose an animal in the member form.' },
    ],
  },
  {
    version: '2.0.79', date: '2026-12-26',
    title: { it: 'Inviti solo per email', en: 'Email-only invitations' },
    items: [
      { it: 'L’ID famiglia non c’è più: per far entrare qualcuno in casa inserisci la sua email Google in Impostazioni → Casa e membri. Chi è già nella casa resta dentro e non perde nulla.', en: 'The family ID is gone: to let someone into the house, enter their Google email in Settings → House and members. Anyone already in the house stays in and loses nothing.' },
    ],
  },
  {
    version: '2.0.78', date: '2026-12-24',
    title: { it: 'Nuovo indirizzo attivo', en: 'New address is live' },
    items: [
      { it: 'Clean Duo ora è su clean-duo.duoapps.it. Se l’avevi installata dal vecchio indirizzo, installala di nuovo da qui, accedi con Google e riattiva le notifiche: i dati restano nel tuo Google Drive.', en: 'Clean Duo is now at clean-duo.duoapps.it. If you installed it from the old address, install it again from here, sign in with Google and turn notifications back on: your data stays in your Google Drive.' },
    ],
  },
  {
    version: '2.0.77', date: '2026-12-24',
    title: { it: 'Presentazione più chiara', en: 'Clearer overview page' },
    items: [
      { it: 'La pagina «Cos’è Clean Duo» dice subito che si legge senza accedere.', en: 'The “About Clean Duo” page now says up front that it can be read without signing in.' },
    ],
  },
  {
    version: '2.0.76', date: '2026-12-24',
    title: { it: 'Stesso stile di Money Duo', en: 'Same style as Money Duo' },
    items: [
      { it: 'Clean Duo e Money Duo ora si assomigliano: carattere Google Sans Flex, arancio più acceso, schede senza ombra, selettori con la spunta e campi di testo con il bordo.', en: 'Clean Duo and Money Duo now look alike: Google Sans Flex typeface, brighter orange, cards without shadows, selectors with a check mark and outlined text fields.' },
      { it: 'In alto in «Oggi» ci sono i gattini, il simbolo di sincronizzazione, la campanella e l’ingranaggio delle Impostazioni, che prima si aprivano dall’avatar. Il filtro delle stanze è un selettore che scorre e i moduli si aprono dal basso, con «Salva» in alto.', en: 'At the top of “Today” you’ll find the cats, the sync symbol, the bell and the Settings gear, which used to open from your avatar. The room filter is now a scrolling selector, and forms open from the bottom with “Save” at the top.' },
      { it: 'Sul telefono la barra in basso e il «+» si nascondono scorrendo in giù e tornano risalendo.', en: 'On phones, the bottom bar and the “+” button hide as you scroll down and come back as you scroll up.' },
      { it: 'Nella modalità scura le voci scelte e i pulsanti secondari hanno un tono marrone; gli sfondi restano neri e antracite.', en: 'In dark mode, selected items and secondary buttons have a brown tone; backgrounds stay black and charcoal.' },
    ],
  },
  {
    version: '2.0.75', date: '2026-12-24',
    title: { it: 'Indirizzo invariato per ora', en: 'Address unchanged for now' },
    items: [
      { it: 'Il passaggio a clean-duo.duoapps.it è rimandato finché l’indirizzo non è attivo: l’app resta su quello di GitHub e si apre normalmente.', en: 'The move to clean-duo.duoapps.it is postponed until that address is live: the app stays on the GitHub address and opens normally.' },
    ],
  },
  {
    version: '2.0.73', date: '2026-12-24',
    title: { it: 'Nuovo indirizzo', en: 'New address' },
    items: [
      { it: 'Clean Duo ora vive su clean-duo.duoapps.it. Il vecchio indirizzo di GitHub reindirizza al nuovo: se l’app non si apre, reinstallala dal nuovo indirizzo, accedi di nuovo con Google e riattiva le notifiche.', en: 'Clean Duo now lives at clean-duo.duoapps.it. The old GitHub address redirects to the new one: if the app does not open, reinstall it from the new address, sign in with Google again and turn notifications back on.' },
      { it: 'Nella schermata di accesso ci sono i link a «Cos’è Clean Duo» e ai termini di utilizzo.', en: 'The sign-in screen now links to “About Clean Duo” and the terms of use.' },
    ],
  },
  {
    version: '2.0.0', date: '2026-12-23',
    title: { it: 'Clean Duo 2.0', en: 'Clean Duo 2.0' },
    items: [
      { it: 'La nuova veste Material 3 diventa la versione 2.0: navigazione che si adatta a telefono, tablet e computer, pulsanti e moduli rinnovati, animazioni più naturali.', en: 'The new Material 3 look becomes version 2.0: navigation that adapts to phone, tablet and computer, redesigned buttons and forms, more natural animations.' },
      { it: 'Nella modalità scura (Zenitsu) sfondi, schede e pulsanti secondari sono neri e grigi invece che marroni; l’arancio di Clean Duo resta. La modalità chiara non cambia.', en: 'In dark mode (Zenitsu), backgrounds, cards and secondary buttons are black and gray instead of brown; Clean Duo’s orange stays. Light mode is unchanged.' },
    ],
  },
  {
    version: '1.0.71', date: '2026-12-23',
    title: { it: 'Nuovo look Material 3', en: 'New Material 3 look' },
    items: [
      { it: 'Tutta l’app passa allo stile Material 3 di Google: colori ricavati dall’arancio di Clean Duo, in chiaro (Mochi) e in scuro (Zenitsu, ora con toni caldi).', en: 'The whole app moves to Google’s Material 3 style: colors derived from Clean Duo’s orange, in light (Mochi) and dark (Zenitsu, now with warm tones).' },
      { it: 'Navigazione che si adatta allo schermo: barra in basso con i nomi sul telefono, barra laterale compatta su tablet, menu laterale completo su computer.', en: 'Navigation that adapts to the screen: a labeled bottom bar on phones, a compact side rail on tablets, a full side menu on computers.' },
      { it: 'Nei moduli «Salva» è scritto per esteso; le conferme si aprono dentro l’app e i messaggi brevi compaiono in basso.', en: 'Forms now have a written “Save” button; confirmations open inside the app and short messages appear at the bottom.' },
    ],
  },
  {
    version: '1.0.70', date: '2026-12-23',
    title: { it: 'Liquid Glass più fedele', en: 'More faithful Liquid Glass' },
    items: [
      { it: 'Vetro più chiaro e trasparente, con un filo di luce sul bordo, anche in modalità scura.', en: 'Lighter, see-through glass with a thin rim of light, in dark mode too.' },
      { it: 'Animazioni più «liquide»: toccando un pulsante il vetro si gonfia e si accende di luce dal punto toccato, poi torna a posto con un rimbalzo; fogli, selettore e menu del «+» si muovono con una molla elastica.', en: 'More “liquid” animations: tapping a button makes the glass swell and light up from where you touched, then spring back; sheets, tab bar and the “+” menu move with an elastic spring.' },
    ],
  },
  {
    version: '1.0.69', date: '2026-12-23',
    title: { it: 'Fogli in stile Liquid Glass', en: 'Liquid Glass sheets' },
    items: [
      { it: 'Tutti i moduli (azione, stanza, membro, reminder, automazioni, contributi) hanno ora l’intestazione dei fogli iOS: la X in alto a sinistra annulla e il ✓ in alto a destra salva.', en: 'All forms (task, room, member, reminder, automations, contributors) now use the iOS sheet header: X at the top left cancels and ✓ at the top right saves.' },
    ],
  },
  {
    version: '1.0.68', date: '2026-12-22',
    title: { it: 'Controllo della versione', en: 'Version check' },
    items: [
      { it: 'Su ogni pull request un controllo automatico verifica che la versione (package.json e package-lock.json) sia 1.0.<numero PR> e che il changelog abbia la voce corrispondente.', en: 'Every pull request now runs an automatic check that the version (package.json and package-lock.json) is 1.0.<PR number> and that the changelog has the matching entry.' },
      { it: 'Aggiornamento automatico: la nuova versione si applica da sola appena apri l’app o quando va in background, mai mentre scrivi o hai un foglio aperto; altrimenti resta l’avviso «Aggiorna».', en: 'Automatic update: the new version applies by itself right after opening the app or when it goes to the background, never while you are typing or have a sheet open; otherwise the “Update” prompt stays.' },
    ],
  },
  {
    version: '1.0.67', date: '2026-12-22',
    title: { it: 'Task personali da API', en: 'Personal tasks via API' },
    items: [
      { it: 'Nuova automazione «Task personali da API»: un indirizzo segreto crea task nel tuo elenco personale (titolo, data, ora, priorità, note). Lo puoi chiamare da Claude, Alexa, Shortcuts o curl; il task compare alla prossima apertura dell’app.', en: 'New “Personal tasks via API” automation: a secret address creates tasks in your personal list (title, date, time, priority, notes). You can call it from Claude, Alexa, Shortcuts or curl; the task appears the next time the app opens.' },
    ],
  },
  {
    version: '1.0.65', date: '2026-12-21',
    title: { it: 'Niente più flash nelle stanze', en: 'No more flashing in rooms' },
    items: [
      { it: 'L’elenco delle stanze non lampeggia più quando lo apri: le carte compaiono subito, senza la doppia dissolvenza.', en: 'The rooms list no longer flashes when you open it: cards appear at once, without the double fade.' },
    ],
  },
  {
    version: '1.0.64', date: '2026-12-20',
    title: { it: 'Torna all’elenco stanze', en: 'Back to the rooms list' },
    items: [
      { it: 'Dentro una stanza, toccare «Stanze» nella barra o usare il tasto indietro del telefono riporta all’elenco delle stanze.', en: 'Inside a room, tapping “Rooms” in the bar or using the phone’s back button returns to the rooms list.' },
    ],
  },
  {
    version: '1.0.63', date: '2026-12-20',
    title: { it: 'I reminder anche in «Oggi»', en: 'Reminders in “Today” too' },
    items: [
      { it: 'Nella scheda Oggi compaiono anche i tuoi reminder di oggi e in ritardo, con il badge «Personale». Puoi spuntarli, modificarli o scorrerli come nella scheda Reminders.', en: 'The Today tab now also shows your reminders due today or late, with a “Personal” badge. Tick, edit or swipe them like in the Reminders tab.' },
    ],
  },
  {
    version: '1.0.62', date: '2026-12-20',
    title: { it: 'Swipe e statistiche sui task', en: 'Swipe and stats on tasks' },
    items: [
      { it: 'Scorri un task verso sinistra per modificarlo o eliminarlo, come nei reminder.', en: 'Swipe a task left to edit or delete it, like reminders.' },
      { it: 'Toccando un task si apre: una barra colorata mostra chi lo ha fatto di più nel mese (es. 70% Emilio, 30% Sara). Per modificarlo scorri o usa «Modifica».', en: 'Tap a task to expand it: a coloured bar shows who did it most this month (e.g. 70% Emilio, 30% Sara). To edit, swipe or use “Edit”.' },
    ],
  },
  {
    version: '1.0.61', date: '2026-12-18',
    title: { it: 'I task personali ora si chiamano Reminders', en: 'Personal tasks are now called Reminders' },
    items: [
      { it: 'La scheda «Task personali» ora si chiama «Reminders», anche nel tasto «+», nella barra laterale e nelle notifiche. I tuoi reminder restano quelli di prima.', en: 'The “Personal tasks” tab is now called “Reminders”, also in the “+” button, the sidebar and notifications. Your reminders are the same as before.' },
    ],
  },
  {
    version: '1.0.60', date: '2026-12-14',
    title: { it: 'Informativa sulla privacy completa', en: 'Complete privacy policy' },
    items: [
      { it: 'L\'informativa sulla privacy e sui cookie è più completa (dati usati, per quanto tempo, fornitori, diritti) e c\'è anche in inglese.', en: 'The privacy and cookie policy is more complete (data used, how long it is kept, providers, rights) and is now also in English.' },
      { it: 'Il codice di Clean Duo ha ora una licenza open source (MIT).', en: 'Clean Duo\'s code now has an open source licence (MIT).' },
      { it: 'Il link «Privacy e cookie» è anche nella prima pagina, prima di accedere, e apre la versione nella lingua dell\'app.', en: 'The “Privacy and cookies” link is also on the first page, before signing in, and opens the version in the app\'s language.' },
    ],
  },
  {
    version: '1.0.59', date: '2026-12-14',
    title: { it: 'Prove automatiche nel browser', en: 'Automatic browser checks' },
    items: [
      { it: 'Prima di ogni aggiornamento l\'app viene provata da sola in un browser vero: prima pagina, schede, completare un\'azione, task personali, tema, lingua e «Novità».', en: 'Before every update the app is tested automatically in a real browser: first page, tabs, completing a task, personal tasks, theme, language and “What\'s new”.' },
      { it: 'Su tablet e computer le voci della barra laterale si leggono meglio con i lettori di schermo, che ora sanno anche qual è la pagina aperta.', en: 'On tablets and computers, screen readers now read the sidebar entries better and know which page is open.' },
    ],
  },
  {
    version: '1.0.58', date: '2026-12-14',
    title: { it: 'Tolta la sincronizzazione con Google Calendar', en: 'Google Calendar sync removed' },
    items: [
      { it: 'Non c\'è più «Task personali su Google Calendar» e l\'app non chiede più a Google il permesso per il calendario. Gli eventi già creati restano nel tuo calendario: se non ti servono, cancellali da lì.', en: '“Personal tasks in Google Calendar” is gone and the app no longer asks Google for calendar permission. Events already created stay in your calendar: delete them there if you don\'t need them.' },
      { it: 'Per avere l\'avviso del calendario resta «Aggiungi al calendario» nella scheda di modifica di un task personale con scadenza.', en: 'To get a calendar alert, “Add to calendar” is still in the edit sheet of a personal task with a due date.' },
    ],
  },
  {
    version: '1.0.55', date: '2026-12-12',
    title: { it: 'Task personali su Google Calendar', en: 'Personal tasks in Google Calendar' },
    items: [
      { it: 'In Impostazioni › Notifiche puoi attivare «Task personali su Google Calendar»: i tuoi task personali con una data finiscono da soli nel tuo calendario Google. Con l\'ora hanno l\'avviso di Calendar all\'ora esatta, anche con l\'app chiusa; senza ora sono eventi di tutto il giorno. Se li modifichi l\'evento si aggiorna, se li completi o li elimini sparisce.', en: 'In Settings › Notifications you can turn on “Personal tasks in Google Calendar”: your personal tasks with a date go into your Google calendar automatically. With a time they get a Calendar alert at that exact time, even with the app closed; without one they are all-day events. Edit them and the event updates; complete or delete them and it disappears.' },
      { it: 'Attivandolo Google ti chiede il permesso di gestire gli eventi del tuo calendario.', en: 'When you turn it on, Google asks for permission to manage your calendar events.' },
      { it: 'Senza Google Calendar, nella scheda di modifica di un task con scadenza c\'è «Aggiungi al calendario»: crea un evento con avviso nel calendario del telefono.', en: 'Without Google Calendar, the edit sheet of a task with a due date has “Add to calendar”: it creates an event with an alert in your phone\'s calendar.' },
    ],
  },
  {
    version: '1.0.54', date: '2026-12-12',
    title: { it: 'Azioni con più stanze: scegli quali hai fatto', en: 'Tasks with several rooms: pick which ones you did' },
    items: [
      { it: 'Quando completi (o avvii) un\'azione che riguarda più stanze, l\'app ti chiede quali stanze hai fatto. È già scelta la stanza da cui hai premuto «completa»; dalla pagina Oggi sono già scelte le stanze in cui era da fare.', en: 'When you complete (or start) a task that covers several rooms, the app asks which rooms you did. The room you pressed “complete” from is already selected; from the Today page, the rooms where it was due are already selected.' },
      { it: 'Le stelle sono sempre quelle dell\'azione, una volta sola, quante che siano le stanze scelte.', en: 'The stars are always the task\'s, counted once, however many rooms you pick.' },
    ],
  },
  {
    version: '1.0.53', date: '2026-12-11',
    title: { it: 'Riepilogo e badge dei task personali', en: 'Personal tasks summary and badge' },
    items: [
      { it: 'In cima ai task personali c\'è un riepilogo come nella pagina Oggi: quanti ne hai da fare oggi, quanti sono in ritardo, quanti ne hai completati oggi con la barra della giornata, e quanti ne arrivano nei prossimi 7 giorni.', en: 'Personal tasks now open with a summary like the Today page: how many you have to do today, how many are late, how many you completed today with the day\'s progress bar, and how many are coming up in the next 7 days.' },
      { it: 'La scheda dei task personali nella barra in basso (e nella barra laterale) mostra il numero dei task in ritardo, contando anche quelli di oggi con l\'ora già passata.', en: 'The personal tasks tab in the bottom bar (and the sidebar) shows how many tasks are late, including today\'s ones whose time has passed.' },
    ],
  },
  {
    version: '1.0.52', date: '2026-12-11',
    title: { it: 'Task personali: ora con notifica, note, duplica ed elimina con lo swipe', en: 'Personal tasks: time with notification, notes, swipe to duplicate or delete' },
    items: [
      { it: 'Ai task personali puoi aggiungere un\'ora: a quell\'ora ti arriva una notifica (anche con l\'app chiusa, se il server delle notifiche è attivo). Se scegli l\'ora senza data, vale per oggi o, se è già passata, per domani.', en: 'You can add a time to personal tasks: at that time you get a notification (even with the app closed, if the notification server is on). If you pick a time without a date, it is for today or, if that time has passed, tomorrow.' },
      { it: 'Nella lista l\'ora compare accanto alla scadenza, i task di oggi con l\'ora vengono prima in ordine di ora, e quelli con l\'ora già passata diventano rossi.', en: 'In the list the time shows next to the due date, today\'s tasks with a time come first in time order, and those whose time has passed turn red.' },
      { it: 'Note nei task personali (una descrizione, dettagli, link) anche quando li crei, non solo quando li modifichi. Nella lista compaiono sotto il task su due righe e si aprono per intero con un tocco.', en: 'Notes on personal tasks (a description, details, links) also when you create them, not only when you edit them. In the list they show below the task on two lines and open in full with a tap.' },
      { it: 'Scorrendo un task personale verso sinistra compaiono «Duplica» ed «Elimina». Duplica c\'è anche nella scheda di modifica.', en: 'Swiping a personal task to the left shows “Duplicate” and “Delete”. Duplicate is also in the edit sheet.' },
    ],
  },
  {
    version: '1.0.51', date: '2026-12-10',
    title: { it: 'Impostazioni nell\'avatar in alto a destra', en: 'Settings in the avatar at the top right' },
    items: [
      { it: 'Le Impostazioni si aprono toccando il tuo avatar in alto a destra e non sono più nella barra in basso (né nella barra laterale su tablet e computer). L\'avatar c\'è in tutte le schede.', en: 'Settings now open by tapping your avatar at the top right and are no longer in the bottom bar (nor in the sidebar on tablet and computer). The avatar is on every tab.' },
    ],
  },
  {
    version: '1.0.50', date: '2026-12-10',
    title: { it: 'Task personali, Sfida più ordinata e completamenti riassegnabili', en: 'Personal tasks, a tidier Challenge page and reassignable completions' },
    items: [
      { it: 'Nuova scheda «Task personali», come Todoist: ognuno ha la sua lista, con scadenza (oggi, domani, prossima settimana o una data), priorità da 1 a 4, note e una sezione «Completati». Non danno stelle e ogni membro vede solo i propri.', en: 'New “Personal tasks” tab, like Todoist: everyone has their own list, with a due date (today, tomorrow, next week or a date), priority 1 to 4, notes and a “Completed” section. They give no stars and each member only sees their own.' },
      { it: 'In «Attività recenti», toccando un completamento puoi riassegnarlo del tutto a un altro membro: le stelle passano a lui. Funziona anche per i completamenti automatici.', en: 'In “Recent activity”, tapping a completion lets you fully reassign it to another member: the stars go to them. It also works for automatic completions.' },
      { it: 'Il tasto «+» ora chiede cosa aggiungere: una nuova azione di casa o un task personale (come in Money Duo).', en: 'The “+” button now asks what to add: a new house task or a personal task (like in Money Duo).' },
      { it: 'L\'avatar in alto a destra non cambia più il profilo.', en: 'The avatar at the top right no longer switches the profile.' },
      { it: 'Sfida: il premio del mese è una sola scheda che si apre per scegliere emoji e nome (si apre da sola finché non hai scelto un premio).', en: 'Challenge: the monthly prize is a single card that opens to choose the emoji and name (it opens by itself until you have chosen a prize).' },
      { it: 'Sfida: l\'andamento mese per mese sta in cima, solo nella vista «Quest\'anno». Tolto l\'obiettivo settimanale dalla Sfida.', en: 'Challenge: the month-by-month trend is at the top, only in the “This year” view. Removed the weekly goal from the Challenge page.' },
    ],
  },
  {
    version: '1.0.49', date: '2026-12-10',
    title: { it: 'Info sull\'app nelle Impostazioni', en: 'About the app in Settings' },
    items: [
      { it: 'Nelle Impostazioni c\'è la scheda «Info sull\'app»: logo, versione, il pulsante «Novità» per rivedere gli aggiornamenti e chi ha creato l\'app, con i link a LinkedIn e Instagram. Come in Trainer Team.', en: 'Settings now has an “About the app” card: logo, version, the “What\'s new” button to review updates, and who made the app, with LinkedIn and Instagram links. Like in Trainer Team.' },
    ],
  },
  {
    version: '1.0.48', date: '2026-12-10',
    title: { it: 'Avviso di aggiornamento con il tasto «Aggiorna»', en: 'Update notice with an “Update” button' },
    items: [
      { it: 'Quando c\'è una versione nuova compare in alto «Nuova versione disponibile» con «Aggiorna» e «Più tardi»: l\'app non si ricarica più da sola e non serve più chiuderla e riaprirla. Cerca gli aggiornamenti ogni ora e quando torni nell\'app.', en: 'When a new version is available, “New version available” appears at the top with “Update” and “Later”: the app no longer reloads by itself and you no longer have to close and reopen it. It checks for updates every hour and when you come back to the app.' },
    ],
  },
  {
    version: '1.0.47', date: '2026-12-09',
    title: { it: 'Salta le azioni con scadenza (e annulla dalla cronologia)', en: 'Skip scheduled tasks (and undo from history)' },
    items: [
      { it: 'Anche le azioni con scadenza (giornaliere, settimanali, mensili) che sono da fare o in ritardo hanno ora il pulsante «×»: tocca per saltarle. Escono dai to-do, non danno stelle, e la prossima scadenza si conta da ora come dopo un completamento. Un avviso dice quando tornano.', en: 'Scheduled tasks (daily, weekly, monthly) that are due or overdue now have the “×” button too: tap to skip them. They leave your to-do list, give no stars, and the next due date counts from now like after a completion. A message tells you when they come back.' },
      { it: 'Le salti compaiono in «Attività recenti» e si annullano da lì: l\'azione torna com\'era, con la scadenza di prima.', en: 'Skips appear in “Recent activity” and can be undone from there: the task goes back to how it was, with its previous due date.' },
    ],
  },
  {
    version: '1.0.46', date: '2026-12-09',
    title: { it: 'Sfida per mese e per anno, e il vincitore del mese', en: 'Challenge by month and year, and the month\'s winner' },
    items: [
      { it: 'Nella Sfida si vedono il mese in corso e l\'anno (non più la settimana); al posto delle ultime 6 settimane c\'è l\'andamento dell\'anno mese per mese.', en: 'The Challenge shows the current month and the year (no longer the week); instead of the last 6 weeks there is the year month by month.' },
      { it: 'Se cambi le stelle di un\'azione, i completamenti di questo mese si aggiornano: anche chi l\'ha fatta ha le stelle nuove. I mesi passati restano come erano.', en: 'If you change a task\'s stars, this month\'s completions update too: whoever did it gets the new stars. Past months stay as they were.' },
      { it: 'Dal primo del mese, sotto «Ciao …», un avviso dice chi ha vinto il mese appena finito (anche a pari merito) e il premio. Resta finché non lo chiudi.', en: 'From the 1st of the month, under “Hi …”, a banner says who won the month that just ended (ties included) and the prize. It stays until you close it.' },
    ],
  },
  {
    version: '1.0.44', date: '2026-12-07',
    title: { it: 'Togli dai to-do le azioni messe da automazioni, e meno operazioni sul server', en: 'Remove automation-triggered tasks from your to-do list, and fewer server operations' },
    items: [
      { it: 'Le azioni messe da fare da un\'automazione o dal completamento di un\'altra azione hanno ora il pulsante «×» accanto al completamento: le togli dai to-do senza completarle e tornano in attesa del prossimo segnale.', en: 'Tasks put on your to-do list by an automation or by another task being completed now have a “×” button next to the complete button: remove them without completing them and they go back to waiting for the next signal.' },
      { it: 'Il server delle notifiche usa molto meno l\'archivio KV di Cloudflare (il piano gratuito ammette 1000 elenchi al giorno e li stavamo finendo): il controllo ogni 5 minuti e la richiesta dei comandi da parte dell\'app non fanno più elenchi quando non c\'è nulla da fare. Nessun cambiamento visibile.', en: 'The notification server uses Cloudflare KV much less (the free plan allows 1000 list operations a day and we were running out): the 5-minute check and the app asking for commands no longer list anything when there is nothing to do. Nothing changes visibly.' },
    ],
  },
  {
    version: '1.0.43', date: '2026-12-05',
    title: { it: 'Alexa: risposta breve e istruzioni corrette', en: 'Alexa: shorter reply and correct instructions' },
    items: [
      { it: 'Quando apri la skill Alexa risponde solo «Dimmi.», non più con la frase lunga (l\'aiuto resta con gli esempi: «Alexa, aiuto»).', en: 'When you open the skill Alexa now just says “Dimmi.” (“Tell me.”) instead of the long sentence (help still gives examples: “Alexa, help”).' },
      { it: 'Corretti i testi: «Alexa, dì a…» è il comando degli annunci. Si dice «Alexa, apri Casa pulita» e poi il comando. Per riconoscere chi parla serve il permesso della personalizzazione sulla skill (spiegato nella guida).', en: 'Fixed the wording: “Alexa, tell…” is the announcement command. Say “Alexa, open Casa pulita” and then the command. Recognizing who is speaking needs the personalization permission on the skill (explained in the guide).' },
    ],
  },
  {
    version: '1.0.42', date: '2026-12-05',
    title: { it: 'Il logo di Alexa', en: 'The Alexa logo' },
    items: [
      { it: 'L\'automazione «Comandi vocali con Alexa» mostra il logo di Alexa al posto dell\'anello disegnato a mano.', en: 'The “Voice commands with Alexa” automation shows the Alexa logo instead of the hand-drawn ring.' },
    ],
  },
  {
    version: '1.0.41', date: '2026-12-05',
    title: { it: 'Alexa riconosce chi parla', en: 'Alexa knows who is speaking' },
    items: [
      { it: 'Alexa riconosce chi parla: la prima volta dì «Alexa, dì a Clean Duo sono Sara» e da lì le stelle di ciò che avvii o completi vanno a te.', en: 'Alexa knows who is speaking: the first time say “Alexa, tell Clean Duo I am Sara” and from then on the stars for what you start or complete go to you.' },
    ],
  },
  {
    version: '1.0.40', date: '2026-12-05',
    title: { it: 'Automazione dedicata ad Alexa e indirizzi copiabili solo da salvati', en: 'Dedicated Alexa automation and addresses copyable only once saved' },
    items: [
      { it: 'Nuova automazione «Comandi vocali con Alexa»: non serve collegare un’azione e ti dà direttamente l’indirizzo da incollare nella skill. L’azione la dici a voce.', en: 'New “Voice commands with Alexa” automation: no task to link, and it gives you the address to paste into the skill directly. You say the task out loud.' },
      { it: 'Gli indirizzi per Shortcuts e Alexa si costruiscono con quel che è salvato. Con modifiche non salvate non si possono copiare (prima potevi copiare un link incompleto); una nuova automazione mostra «Salva per ottenere gli indirizzi».', en: 'The Shortcuts and Alexa addresses are built from what is saved. With unsaved changes they cannot be copied (before, you could copy an incomplete link); a new automation shows “Save to get the addresses”.' },
    ],
  },
  {
    version: '1.0.39', date: '2026-12-04',
    title: { it: 'Comandi vocali con Alexa', en: 'Voice commands with Alexa' },
    items: [
      { it: 'Con una skill personale di Alexa puoi dire «Alexa, dì a Clean Duo ho avviato la lavastoviglie» (anche «ho finito…», «ho fatto…», «metti… da fare»): il comando arriva all\'app come quelli di Shortcuts.', en: 'With a personal Alexa skill you can say “Alexa, tell Clean Duo I started the dishwasher” (also “I finished…”, “I did…”, “put… on my to-do”): the command reaches the app like Shortcuts ones.' },
      { it: 'Puoi chiedere «cosa c\'è da fare oggi» e Alexa ti legge le azioni da fare. L\'indirizzo da usare è nella scheda dell\'automazione Shortcuts.', en: 'You can ask “what is there to do today” and Alexa reads out your to-do tasks. The address to use is in the Shortcuts automation sheet.' },
    ],
  },
  {
    version: '1.0.38', date: '2026-12-04',
    title: { it: 'Grafica Liquid Glass', en: 'Liquid Glass look' },
    items: [
      { it: 'Pulsanti, filtri, barra in basso e fogli diventano vetro traslucido che sfoca ciò che hanno dietro, con la luce sul bordo alto. Le schede restano piene, sotto.', en: 'Buttons, filters, the bottom bar and sheets are now translucent glass that blurs what is behind them, with a highlight on the top edge. Cards stay solid, underneath.' },
      { it: 'Lo sfondo ha macchie di colore morbide, così il vetro ha qualcosa da rifrangere. Le dimensioni di tutto restano le stesse.', en: 'The background has soft colour blobs so the glass has something to refract. All sizes stay the same.' },
    ],
  },
  {
    version: '1.0.37', date: '2026-12-04',
    title: { it: 'Il database va nella cartella _duoDB/moneyduo', en: 'The database goes in the _duoDB/moneyduo folder' },
    items: [
      { it: 'Un nuovo database su Drive non viene più creato nella cartella principale: finisce in «_duoDB/moneyduo», che viene creata se manca.', en: 'A new database on Drive is no longer created in the main folder: it goes in “_duoDB/moneyduo”, which is created if missing.' },
    ],
  },
  {
    version: '1.0.36', date: '2026-12-03',
    title: { it: 'Le nuove azioni non vanno subito da fare', en: 'New tasks are not to-do right away' },
    items: [
      { it: 'Una nuova azione non va più subito tra le cose da fare: la prima scadenza viene dopo un periodo (domani per una giornaliera, tra una settimana per una settimanale…).', en: 'A new task no longer goes straight to the to-do list: its first due date comes after one period (tomorrow for a daily one, in a week for a weekly one…).' },
      { it: 'Una nuova azione «Su richiesta» ci va solo quando la segni «da fare».', en: 'A new “On demand” task goes there only when you mark it as to do.' },
    ],
  },
  {
    version: '1.0.33', date: '2026-12-03',
    title: { it: 'Nuova barra in basso', en: 'New bottom bar' },
    items: [
      { it: 'La barra in basso torna a essere una capsula flottante, solo icone, con la voce attiva evidenziata.', en: 'The bottom bar is a floating capsule again, icons only, with the active tab highlighted.' },
    ],
  },
  {
    version: '1.0.31', date: '2026-12-03',
    title: { it: 'Comandi di Shortcuts più affidabili', en: 'More reliable Shortcuts commands' },
    items: [
      { it: 'Due comandi che arrivano nello stesso istante (per esempio due automazioni partite con la stessa notifica) non si perdono più.', en: 'Two commands arriving at the same moment (for example two automations triggered by the same notification) are no longer lost.' },
      { it: 'Un «finisci» che arriva subito dopo l’avvio viene ignorato, con un avviso nella scheda dell’automazione.', en: 'A “finish” that arrives right after the start is ignored, with a warning in the automation’s card.' },
      { it: 'La pagina Privacy indica ora chi gestisce l’app e come contattarlo.', en: 'The Privacy page now says who runs the app and how to get in touch.' },
    ],
  },
  {
    version: '1.0.30', date: '2026-11-30',
    title: { it: 'Grafica minimal', en: 'Minimal look' },
    items: [
      { it: 'Nuovo stile minimal, come Money Duo: sfondo a tinta unita, bottoni piatti e senza riflessi.', en: 'New minimal style, like Money Duo: solid background and flat buttons without shine.' },
      { it: 'La barra in basso occupa tutta la larghezza e i filtri delle stanze sono solo testo con una sottolineatura.', en: 'The bottom bar now spans the full width and the room filters are plain text with an underline.' },
    ],
  },
  {
    version: '1.0.29', date: '2026-11-29',
    title: { it: 'Novità a ogni aggiornamento', en: 'What’s new with every update' },
    items: [
      { it: 'Dopo ogni aggiornamento dell’app compare questa finestra con cosa è cambiato.', en: 'After every app update this window shows what has changed.' },
      { it: 'La versione è nelle Impostazioni, in fondo: toccala per rivedere tutte le novità.', en: 'The version is at the bottom of Settings: tap it to see all the changes again.' },
    ],
  },
  {
    version: '1.0.28', date: '2026-11-27',
    title: { it: 'Il premio si sceglie in Sfida', en: 'Pick the prize in Challenge' },
    items: [
      { it: 'Il premio del mese si decide ora nella pagina Sfida, sopra l’obiettivo settimanale.', en: 'The monthly prize is now chosen on the Challenge page, above the weekly goal.' },
    ],
  },
  {
    version: '1.0.27', date: '2026-11-26',
    title: { it: 'Chi ha dato una mano', en: 'Who lent a hand' },
    items: [
      { it: 'Nello storico, tocca il nome o l’avatar di chi ha completato per indicare chi ha contribuito: le stelle si dividono in parti uguali.', en: 'In the history, tap the name or avatar of whoever completed a task to say who contributed: the stars are split equally.' },
      { it: 'Le azioni «Su richiesta» già fatte mostrano «Ultima volta il …».', en: '“On demand” tasks that were already done show “Last completed on …”.' },
    ],
  },
  {
    version: '1.0.26', date: '2026-11-25',
    title: { it: 'Azioni in corso in cima', en: 'Running tasks on top' },
    items: [
      { it: 'Le azioni in corso stanno in una scheda che si apre e si chiude in cima a Oggi, con il gattino che spazza.', en: 'Running tasks live in a collapsible card at the top of Today, with the sweeping kitten.' },
    ],
  },
  {
    version: '1.0.25', date: '2026-11-25',
    title: { it: 'Più spazio in fondo alle liste', en: 'More room at the bottom of lists' },
    items: [{ it: 'Il tasto + non copre più l’ultima azione della lista.', en: 'The + button no longer covers the last task in the list.' }],
  },
  {
    version: '1.0.24', date: '2026-11-25',
    title: { it: 'Tastiera su iPhone', en: 'Keyboard on iPhone' },
    items: [{ it: 'Le schede restano sopra la tastiera, con il campo in uso sempre in vista.', en: 'Sheets stay above the keyboard, with the field in use always in view.' }],
  },
  {
    version: '1.0.18',
    title: { it: 'Comandi da Shortcuts e azioni senza assegnatario', en: 'Shortcuts commands and unassigned tasks' },
    items: [
      { it: 'Un’automazione di Shortcuts (iPhone) può avviare, completare, finire o segnare da fare un’azione chiamando un indirizzo.', en: 'A Shortcuts automation (iPhone) can start, complete, finish or mark a task as to do by calling an address.' },
      { it: 'Le azioni «in corso» senza assegnatario mostrano «Assegna a me»; «Completa ora» passa allo swipe.', en: 'Running tasks without an assignee show “Assign to me”; “Complete now” moves to the swipe.' },
    ],
  },
  {
    version: '1.0.17',
    title: { it: 'Inizio e fine ciclo (Roomba)', en: 'Cycle start and end (Roomba)' },
    items: [{ it: 'Un dispositivo come il Roomba può mettere un’azione «in corso» alla partenza e completarla alla fine, via IFTTT.', en: 'A device like the Roomba can set a task “running” when it starts and complete it when it ends, via IFTTT.' }],
  },
  {
    version: '1.0.16',
    title: { it: 'Notifiche push su Safari', en: 'Push notifications on Safari' },
    items: [{ it: 'Le notifiche arrivano anche con l’app aperta e la notifica di prova dice com’è andata davvero.', en: 'Notifications also arrive with the app open, and the test notification tells you what really happened.' }],
  },
  {
    version: '1.0.15',
    title: { it: 'Segna da fare', en: 'Mark as to do' },
    items: [{ it: 'Le azioni «Su richiesta» hanno un tasto per rimetterle tra le cose da fare.', en: '“On demand” tasks have a button to put them back on the to-do list.' }],
  },
  {
    version: '1.0.14',
    title: { it: 'Ingresso senza selettore', en: 'Joining without the file picker' },
    items: [{ it: 'Gli invitati entrano in casa accedendo con Google, senza il selettore di file e senza ID.', en: 'Invited people join the house by signing in with Google, without the file picker or any ID.' }],
  },
]

export const APP_VERSION = CHANGELOG[0].version

/** Confronta due versioni `x.y.z`: negativo se a < b. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] ?? 0) - (pb[i] ?? 0); if (d) return d }
  return 0
}

/** Le voci più nuove di `seen` (dalla più recente), al massimo `max`. */
export const entriesSince = (seen: string, max = 5): ChangeEntry[] => CHANGELOG.filter((e) => compareVersions(e.version, seen) > 0).slice(0, max)

/** Con la 1.0.28 non c'era ancora «What's new»: chi aggiorna da lì vede solo le novità successive. */
export const BASELINE_VERSION = '1.0.28'

/** Cosa mostrare all'apertura: niente per chi installa ora; le novità dall'ultima versione vista per gli altri. */
export function pendingNews(seen: string | null, hadData: boolean): ChangeEntry[] {
  if (seen === APP_VERSION) return []
  if (seen) return entriesSince(seen)
  return hadData ? entriesSince(BASELINE_VERSION) : []
}

/** Testo (Markdown) della GitHub Release di una versione, in italiano e inglese; null se la versione non c'è. */
export function releaseNotes(version: string): string | null {
  const e = CHANGELOG.find((x) => x.version === version)
  if (!e) return null
  const list = (k: 'it' | 'en') => e.items.map((i) => `- ${i[k]}`).join('\n')
  return [`## ${e.title.it}`, '', list('it'), '', `### English — ${e.title.en}`, '', list('en'), ''].join('\n')
}
