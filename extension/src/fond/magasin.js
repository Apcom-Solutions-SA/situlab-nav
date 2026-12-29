// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

/**
 * Seul point d'écriture de l'état. Les vues lisent chrome.storage et se
 * rafraîchissent sur ses changements ; elles n'écrivent jamais elles-mêmes.
 *  - local   : décisions, journal, appairage, nom du profil ;
 *  - session : liaison, demandes, activités (mémoire vive, effacée à la fermeture).
 */

/** @type {Record<string, any>} */
const DEFAUTS = {
  regles: [],
  journal: [],
  profil: null,
  appairage: null,
  liaison: { code: 'recherche', version: '', codeAppairage: '', alerte: '', depuis: 0 },
  demandes: [],
  activites: [],
  projets: {},
};
const LOCALES = new Set(['regles', 'journal', 'profil', 'appairage']);

const zone = (/** @type {string} */ cle) =>
  LOCALES.has(cle) ? chrome.storage.local : chrome.storage.session;

/** @param {string} cle @returns {Promise<any>} */
export async function lire(cle) {
  const { [cle]: valeur } = await zone(cle).get(cle);
  return valeur ?? structuredClone(DEFAUTS[cle]);
}

/** @type {Promise<unknown>} */
let file = Promise.resolve();

/**
 * Lecture, modification et écriture en une opération, les unes après les autres.
 * @param {string} cle
 * @param {(valeur: any) => any} modification
 * @returns {Promise<any>}
 */
export function modifier(cle, modification) {
  const tache = file.then(async () => {
    const valeur = modification(await lire(cle));
    await zone(cle).set({ [cle]: valeur });
    return valeur;
  });
  file = tache.catch(() => {});
  return tache;
}

/** @param {string} cle @param {any} valeur */
export const ecrire = (cle, valeur) => modifier(cle, () => valeur);
