// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

import { CODES, ErreurSituLab, VERS_EXTENSION } from '../commun/protocole.js';
import { evaluer, prochaineEcheance, purger } from '../commun/regles.js';
import * as commandes from './commandes.js';
import * as demandes from './demandes.js';
import { listerOnglets, obtenirPage } from './lecture.js';
import * as liaison from './liaison.js';
import { ecrire, lire, modifier } from './magasin.js';
import * as observateur from './observateur.js';
import { rafraichir, rafraichirTout } from './pastille.js';

/** Point d'entrée : branche les écouteurs, puis remet l'état d'aplomb. */

const ALARME = 'situlab-minute';

/** @type {Record<string, (p: any) => any>} */
const REQUETES = {
  [VERS_EXTENSION.PAGE]: obtenirPage,
  [VERS_EXTENSION.ONGLETS]: listerOnglets,
  [VERS_EXTENSION.ANNULER]: ({ demande }) => ({ annulee: demandes.annuler(String(demande)) }),
};

// Les écouteurs s'inscrivent au premier tour, sinon Chromium ne réveille pas le service worker.
observateur.ecouter();
commandes.ecouter();

demandes.brancher(() => void rafraichirTout());
liaison.brancher({
  requete: async (methode, params) => {
    if (!Object.hasOwn(REQUETES, methode)) throw new ErreurSituLab(CODES.METHODE, 'Méthode inconnue.');
    return REQUETES[methode](params);
  },
  changement: (code) => {
    if (code !== 'prete') demandes.toutRefuser('Le dialogue avec le navigateur est fermé.');
    void rafraichirTout();
  },
});

chrome.tabs.onUpdated.addListener((id, changement, onglet) => {
  if (changement.url) void oublierSiRefuse(id, changement.url);
  if (changement.url || changement.status) void rafraichir(id, onglet.url);
});
chrome.tabs.onRemoved.addListener((id) => observateur.oublierOnglet(id));
chrome.windows.onRemoved.addListener((id) => demandes.fenetreFermee(id));

chrome.storage.onChanged.addListener((changements, zone) => {
  if (zone === 'local' && changements.regles) void appliquerRegles();
});

chrome.alarms.onAlarm.addListener(async ({ name }) => {
  if (name !== ALARME) return;
  await expirer();
  await liaison.etablir();
});

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') void chrome.runtime.openOptionsPage();
});
// Sans cet abonnement, rien ne lancerait la liaison à l'ouverture du navigateur.
chrome.runtime.onStartup.addListener(() => {});

/** Une application peut mener à une page refusée sans recharger : son relevé réseau s'efface. */
async function oublierSiRefuse(/** @type {number} */ id, /** @type {string} */ url) {
  if (evaluer(await lire('regles'), url).etat === 'refuse') observateur.oublierOnglet(id);
}

/** @type {ReturnType<typeof setTimeout> | undefined} */
let echeance;

/** Une décision change : scripts de page, icônes et prochaine échéance suivent aussitôt. */
async function appliquerRegles() {
  await observateur.aligner().catch(() => {});
  await rafraichirTout();
  clearTimeout(echeance);
  const date = prochaineEcheance(await lire('regles'));
  if (date !== null) echeance = setTimeout(expirer, Math.min(date - Date.now() + 50, 2 ** 31 - 1));
}

async function expirer() {
  const regles = await lire('regles');
  if (purger(regles).length !== regles.length) await modifier('regles', (l) => purger(l));
  else if (regles.some((/** @type {any} */ r) => r.expire !== null)) await rafraichirTout();
}

async function demarrer() {
  await ecrire('demandes', []);
  await modifier('activites', (l) => l.map((/** @type {any} */ a) =>
    a.etat === 'encours' ? { ...a, etat: 'echec', fin: Date.now(), bilan: 'Interrompu.' } : a));
  await modifier('regles', (l) => purger(l));
  await appliquerRegles();
  await chrome.alarms.create(ALARME, { periodInMinutes: 1 });
  await liaison.etablir();
}

void demarrer();
