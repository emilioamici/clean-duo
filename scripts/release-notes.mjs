#!/usr/bin/env node
// Per le GitHub Release (vedi .github/workflows/release.yml), prendendo i dati da src/changelog.ts (che non importa nulla dall'app):
//   node scripts/release-notes.mjs           → stampa la versione corrente dell'app (APP_VERSION)
//   node scripts/release-notes.mjs 1.0.31    → stampa le note (Markdown) di quella versione
import { APP_VERSION, releaseNotes } from '../src/changelog.ts'

const version = process.argv[2]
if (!version) { console.log(APP_VERSION); process.exit(0) }
const notes = releaseNotes(version)
if (!notes) { console.error(`Nessuna voce di changelog per la versione ${version}`); process.exit(1) }
console.log(notes)
