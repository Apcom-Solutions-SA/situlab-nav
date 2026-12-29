// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

import { analyser } from '../commun/adresse.js';
import { VERS_SITULAB } from '../commun/protocole.js';
import { modifier } from './magasin.js';
import * as liaison from './liaison.js';

const MAX = 300;

/**
 * Consigne un fait, l'adresse réduite à l'hôte et au chemin. SituLab reçoit les
 * partages et les demandes d'agents ; les décisions restent dans le navigateur.
 * @param {{ genre: import('../../../types/situlab').EntreeJournal['genre'], texte: string,
 *           adresse?: string, agent?: string }} fait
 */
export async function consigner({ genre, texte, adresse = '', agent = '' }) {
  const a = analyser(adresse);
  const entree = {
    id: crypto.randomUUID(),
    date: Date.now(),
    genre,
    hote: a?.hote ?? '',
    adresse: a ? a.origine + a.chemin : '',
    agent,
    texte,
  };
  await modifier('journal', (/** @type {unknown[]} */ j) => [entree, ...j].slice(0, MAX));
  if (genre !== 'regle' && liaison.estPrete()) liaison.demander(VERS_SITULAB.JOURNAL, entree).catch(() => {});
}
