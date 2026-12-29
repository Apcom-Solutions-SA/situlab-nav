// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

import { courte } from './adresse.js';

/** @typedef {import('../../../types/situlab').Decision} Decision */

const MINUTE = 60_000;
const HEURE = 3_600_000;
const JOUR = 86_400_000;

/** Durée restante, arrondie à l'unité supérieure. @param {number} ms */
function unite(ms) {
  if (ms > 2 * JOUR) return { n: Math.ceil(ms / JOUR), court: 'j', long: 'j' };
  if (ms > 90 * MINUTE) return { n: Math.ceil(ms / HEURE), court: 'h', long: 'h' };
  return { n: Math.max(1, Math.ceil(ms / MINUTE)), court: 'm', long: 'min' };
}

/** @param {number | null} expire @param {number} [maintenant] */
export function restantCourt(expire, maintenant = Date.now()) {
  if (expire === null) return '';
  const u = unite(expire - maintenant);
  return u.n + u.court;
}

/** @param {number | null} expire @param {number} [maintenant] @param {'encore' | 'pour'} [mot] */
export function restant(expire, maintenant = Date.now(), mot = 'encore') {
  if (expire === null) return 'sans limite';
  const u = unite(expire - maintenant);
  return mot + ' ' + u.n + '\u00a0' + u.long;
}

export const CONTENUS = Object.freeze({ vue: 'Vue seule', diagnostic: 'Vue et diagnostic' });

/** @param {Decision} d */
export function phraseDecision(d) {
  if (!d.regle) return 'Aucune décision : l’agent devra demander.';
  const cible = d.regle.portee === 'domaine' ? 'tout ' + d.regle.hote : courte(d.regle.adresse);
  if (d.etat === 'refuse') return 'Refusé sur ' + cible + ', ' + restant(d.regle.expire) + '.';
  const quoi = d.etat === 'diagnostic' ? 'Vue et diagnostic' : 'Vue seule';
  return quoi + ' sur ' + cible + ', ' + restant(d.regle.expire) + '.';
}

export const LIAISONS = Object.freeze({
  recherche: { nom: 'Recherche de SituLab', aide: 'Connexion au SituLab de ce poste.' },
  introuvable: {
    nom: 'SituLab introuvable',
    aide: 'Installez ou mettez à jour SituLab (1.26 ou plus récent) sur ce poste.',
  },
  fermee: { nom: 'SituLab fermé', aide: 'Lancez SituLab : la liaison reprendra toute seule.' },
  'a-appairer': { nom: 'À appairer', aide: 'SituLab est détecté. Appairez ce navigateur pour commencer.' },
  appairage: { nom: 'Appairage en cours', aide: 'Comparez le code, puis approuvez dans SituLab.' },
  verrouillee: { nom: 'SituLab verrouillé', aide: 'Déverrouillez SituLab pour reprendre le dialogue.' },
  interdite: {
    nom: 'Dialogue interdit',
    aide: 'Le réglage de SituLab interdit aux agents de dialoguer avec le navigateur.',
  },
  prete: { nom: 'Relié', aide: 'Les agents peuvent demander une page. Vous décidez.' },
});

const heure = new Intl.DateTimeFormat('fr-CH', { hour: '2-digit', minute: '2-digit' });
const jour = new Intl.DateTimeFormat('fr-CH', { day: '2-digit', month: '2-digit' });

/** @param {number} date @param {number} [maintenant] */
export function quand(date, maintenant = Date.now()) {
  const memeJour = new Date(date).toDateString() === new Date(maintenant).toDateString();
  return (memeJour ? '' : jour.format(date) + ' ') + heure.format(date);
}
