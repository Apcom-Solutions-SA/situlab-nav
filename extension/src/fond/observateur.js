// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

import { analyser } from '../commun/adresse.js';
import { evaluer, motifsDiagnostic } from '../commun/regles.js';
import { lire } from './magasin.js';

/**
 * Relevé réseau et console des pages où le diagnostic est autorisé, depuis leur
 * ouverture. Rien n'est retenu ailleurs. Tout reste en mémoire vive et disparaît
 * avec l'onglet.
 */

/** @typedef {import('../../../types/situlab').RequeteReseau} RequeteReseau */

const MAX = 300;
const SCRIPTS = ['situlab-recepteur', 'situlab-collecteur'];
const FILTRE = { urls: ['http://*/*', 'https://*/*'] };

/** @type {Map<number, Map<string, RequeteReseau>>} */
const releves = new Map();
/** Onglets suivis le temps d'un chargement, avec la seule origine accordée. @type {Map<number, string>} */
const ponctuels = new Map();

/** @type {Promise<unknown>} */
let file = Promise.resolve();
/** @param {() => void | Promise<void>} f */
const enOrdre = (f) => (file = file.then(f).catch(() => {}));

/** À appeler au premier tour du service worker, pour ne manquer aucun évènement. */
export function ecouter() {
  chrome.webRequest.onBeforeRequest.addListener((d) => {
    enOrdre(async () => {
      if (d.type === 'main_frame') {
        const { etat } = evaluer(await lire('regles'), d.url);
        const ponctuel = etat !== 'refuse' && ponctuels.has(d.tabId) &&
          ponctuels.get(d.tabId) === analyser(d.url)?.origine;
        if (ponctuel || etat === 'diagnostic') releves.set(d.tabId, new Map());
        else releves.delete(d.tabId);
      }
      const r = releves.get(d.tabId);
      if (!r) return;
      if (r.size >= MAX) elaguer(r);
      r.set(d.requestId, {
        methode: d.method, adresse: d.url, genre: d.type, statut: 0, duree: 0, taille: 0,
        erreur: '', cache: false, date: Math.round(d.timeStamp),
      });
    });
    return undefined;
  }, FILTRE);

  chrome.webRequest.onCompleted.addListener((d) => {
    enOrdre(() => {
      const r = releves.get(d.tabId)?.get(d.requestId);
      if (!r) return;
      const taille = d.responseHeaders?.find((h) => h.name.toLowerCase() === 'content-length')?.value;
      Object.assign(r, {
        statut: d.statusCode, duree: Math.round(d.timeStamp - r.date),
        taille: Number(taille) || 0, cache: d.fromCache,
      });
    });
  }, FILTRE, ['responseHeaders']);

  chrome.webRequest.onErrorOccurred.addListener((d) => {
    enOrdre(() => {
      const r = releves.get(d.tabId)?.get(d.requestId);
      if (r) Object.assign(r, { erreur: d.error, duree: Math.round(d.timeStamp - r.date) });
    });
  }, FILTRE);
}

/** Retire la plus ancienne requête sans défaut, à défaut la plus ancienne. @param {Map<string, RequeteReseau>} r */
function elaguer(r) {
  for (const [id, q] of r) {
    if (q.statut && q.statut < 400) {
      r.delete(id);
      return;
    }
  }
  const [premiere] = r.keys();
  r.delete(premiere);
}

/** @param {number} tabId @returns {Promise<RequeteReseau[] | null>} null si la page n'était pas suivie */
export async function lireReseau(tabId) {
  await file;
  const r = releves.get(tabId);
  return r ? [...r.values()] : null;
}

/** @param {number} tabId */
export function oublierOnglet(tabId) {
  releves.delete(tabId);
  ponctuels.delete(tabId);
}

/** Oublie le relevé d'un accord ponctuel, une fois celui-ci consommé. @param {number} tabId */
export async function relacher(tabId) {
  const onglet = await chrome.tabs.get(tabId).catch(() => null);
  if (evaluer(await lire('regles'), onglet?.url).etat !== 'diagnostic') releves.delete(tabId);
}

/** @type {Promise<unknown>} */
let alignement = Promise.resolve();

/** Aligne les scripts de page sur les autorisations en cours, un passage à la fois. */
export const aligner = () => (alignement = alignement.then(inscrire, inscrire));

async function inscrire() {
  const regles = await lire('regles');
  const matches = motifsDiagnostic(regles);
  const presents = await chrome.scripting.getRegisteredContentScripts({ ids: SCRIPTS });
  if (presents.length) await chrome.scripting.unregisterContentScripts({ ids: presents.map((s) => s.id) });
  if (matches.length) await chrome.scripting.registerContentScripts(scripts(SCRIPTS, matches));
}

/** @param {string[]} ids @param {string[]} matches @returns {chrome.scripting.RegisteredContentScript[]} */
const scripts = (ids, matches) => {
  const communs = { matches, runAt: /** @type {const} */ ('document_start'), persistAcrossSessions: false };
  return [
    { id: ids[0], js: ['src/page/recepteur.js'], world: 'ISOLATED', ...communs },
    { id: ids[1], js: ['src/page/collecteur.js'], world: 'MAIN', ...communs },
  ];
};

/**
 * Suit un seul chargement d'un onglet, avec ou sans décision enregistrée.
 * @param {number} tabId
 * @param {import('../../../types/situlab').Adresse} a
 * @param {() => Promise<void>} charger
 */
export async function pendantUnChargement(tabId, a, charger) {
  const ids = SCRIPTS.map((s) => s + '-' + tabId);
  ponctuels.set(tabId, a.origine);
  await chrome.scripting.registerContentScripts(scripts(ids, [a.origine + '/*']));
  try {
    await charger();
  } finally {
    ponctuels.delete(tabId);
    await chrome.scripting.unregisterContentScripts({ ids }).catch(() => {});
  }
}
