// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

/** Accès des vues au service worker : une commande pour agir, le stockage pour lire. */

/** @param {string} commande @param {any} [params] @returns {Promise<any>} */
export async function agir(commande, params = {}) {
  const r = await chrome.runtime.sendMessage({ commande, params });
  if (!r) throw new Error('L’extension ne répond pas. Rouvrez cette fenêtre.');
  if (!r.ok) throw new Error(r.erreur.message);
  return r.resultat;
}

const VIDE = {
  regles: [], journal: [], profil: null, appairage: null, demandes: [], activites: [], projets: {},
  liaison: { code: 'recherche', version: '', codeAppairage: '', alerte: '', depuis: 0 },
};

/** @typedef {{ regles: import('../../../../types/situlab').Regle[],
 *   journal: import('../../../../types/situlab').EntreeJournal[],
 *   profil: { id: string, nom: string } | null,
 *   appairage: { date: number, version: string } | null,
 *   demandes: import('../../../../types/situlab').DemandeEnAttente[],
 *   activites: import('../../../../types/situlab').Activite[],
 *   projets: Record<string, import('../../../../types/situlab').Projet | null>,
 *   liaison: import('../../../../types/situlab').Liaison }} Etat */

/**
 * État vivant : la vue est prévenue dès que le service worker écrit.
 * @param {(etat: Etat, cles: string[]) => void} rendre
 * @returns {Promise<Etat>}
 */
export async function suivreEtat(rendre) {
  /** @type {any} */
  const etat = structuredClone(VIDE);
  const [local, session] = await Promise.all([chrome.storage.local.get(), chrome.storage.session.get()]);
  Object.assign(etat, local, session);
  chrome.storage.onChanged.addListener((c) => {
    for (const [cle, { newValue }] of Object.entries(c)) etat[cle] = newValue ?? /** @type {any} */ (VIDE)[cle];
    rendre(etat, Object.keys(c));
  });
  rendre(etat, Object.keys(etat));
  return etat;
}
