// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

/**
 * Adresse partageable : http ou https seulement, sans identifiants ni ancre.
 * @param {string | undefined | null} brut
 * @returns {import('../../../types/situlab').Adresse | null}
 */
export function analyser(brut) {
  if (!brut) return null;
  let u;
  try {
    u = new URL(brut);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  return {
    origine: u.origin,
    hote: u.host,
    chemin: u.pathname,
    adresse: u.origin + u.pathname + u.search,
  };
}

/** Adresse courte pour l'affichage : hôte et chemin, sans paramètres. */
export function courte(/** @type {string} */ brut) {
  const a = analyser(brut);
  return a ? a.hote + (a.chemin === '/' ? '' : a.chemin) : brut;
}
