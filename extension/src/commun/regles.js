// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

import { analyser } from './adresse.js';

/**
 * Décisions de l'utilisateur, par page ou par domaine.
 *
 * L'accord est étroit, le refus est large :
 *  - un domaine désigne l'origine exacte, sans ses sous-domaines ;
 *  - autoriser une page vise cette adresse, paramètres compris ;
 *  - refuser une page couvre aussi ce qui se trouve dessous ;
 *  - un refus l'emporte toujours sur un accord.
 */

/** @typedef {import('../../../types/situlab').Regle} Regle */
/** @typedef {import('../../../types/situlab').Decision} Decision */

export const DUREES = Object.freeze([
  { valeur: 3_600_000, nom: '1 heure' },
  { valeur: 28_800_000, nom: '8 heures' },
  { valeur: null, nom: 'Sans limite' },
]);

/** @type {Decision} */
const SANS_DECISION = Object.freeze({ etat: 'aucune', regle: null });

export const estActive = (/** @type {Regle} */ r, /** @type {number} */ maintenant) =>
  r.expire === null || r.expire > maintenant;

/** @param {Regle} r @param {import('../../../types/situlab').Adresse} a */
function concerne(r, a) {
  if (r.origine !== a.origine) return false;
  if (r.portee === 'domaine') return true;
  if (r.effet === 'autoriser') return r.adresse === a.adresse;
  const base = r.chemin.replace(/\/+$/, '');
  return a.chemin === r.chemin || a.chemin === base || a.chemin.startsWith(base + '/');
}

/**
 * @param {readonly Regle[]} regles
 * @param {string | undefined | null} brut
 * @param {number} [maintenant]
 * @returns {Decision}
 */
export function evaluer(regles, brut, maintenant = Date.now()) {
  const a = analyser(brut);
  if (!a) return SANS_DECISION;
  /** @type {Regle | null} */
  let accord = null;
  for (const r of regles) {
    if (!estActive(r, maintenant) || !concerne(r, a)) continue;
    if (r.effet === 'refuser') return { etat: 'refuse', regle: r };
    if (!accord || rang(r) > rang(accord)) accord = r;
  }
  return accord ? { etat: accord.contenu, regle: accord } : SANS_DECISION;
}

/** Entre deux accords, le plus complet, puis le plus durable. */
const rang = (/** @type {Regle} */ r) =>
  (r.contenu === 'diagnostic' ? 1e15 : 0) + (r.expire ?? 9e14);

/** @param {Decision} d @param {'vue' | 'diagnostic'} contenu */
export const couvre = (d, contenu) =>
  d.etat === 'diagnostic' || (d.etat === 'vue' && contenu === 'vue');

/**
 * @param {{ adresse: string, portee: 'page' | 'domaine', effet: 'autoriser' | 'refuser',
 *           contenu?: 'vue' | 'diagnostic', duree?: number | null }} choix
 * @param {number} [maintenant]
 * @returns {Regle | null}
 */
export function creer(choix, maintenant = Date.now()) {
  const a = analyser(choix.adresse);
  if (!a) return null;
  const duree = choix.duree ?? null;
  return {
    id: crypto.randomUUID(),
    origine: a.origine,
    hote: a.hote,
    chemin: choix.portee === 'page' ? a.chemin : '/',
    adresse: choix.portee === 'page' ? a.adresse : a.origine + '/',
    portee: choix.portee,
    effet: choix.effet,
    contenu: choix.contenu ?? 'vue',
    cree: maintenant,
    expire: duree === null ? null : maintenant + duree,
  };
}

/**
 * Ajoute une décision. Elle remplace celles qui visent exactement la même cible.
 * @param {readonly Regle[]} regles
 * @param {Regle} nouvelle
 * @returns {Regle[]}
 */
export function ajouter(regles, nouvelle) {
  const cible = (/** @type {Regle} */ r) => r.portee + ' ' + r.adresse;
  return [nouvelle, ...regles.filter((r) => cible(r) !== cible(nouvelle))];
}

/** @param {readonly Regle[]} regles @param {number} [maintenant] */
export const purger = (regles, maintenant = Date.now()) =>
  regles.filter((r) => estActive(r, maintenant));

/** Prochaine échéance, ou null. @param {readonly Regle[]} regles */
export function prochaineEcheance(regles) {
  const dates = regles.flatMap((r) => (r.expire === null ? [] : [r.expire]));
  return dates.length ? Math.min(...dates) : null;
}

/**
 * Motifs d'injection du collecteur de console : pages où le diagnostic est autorisé.
 * Le filtre fin est refait à la lecture par evaluer().
 * @param {readonly Regle[]} regles
 */
export function motifsDiagnostic(regles) {
  const motifs = regles
    .filter((r) => r.effet === 'autoriser' && r.contenu === 'diagnostic')
    .map((r) => r.origine + (r.portee === 'domaine' ? '/*' : r.chemin.replaceAll('*', '?') + '*'));
  return [...new Set(motifs)];
}
