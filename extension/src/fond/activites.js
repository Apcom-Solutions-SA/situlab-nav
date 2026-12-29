// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

import { modifier } from './magasin.js';

/** Suivi des travaux en cours : chaque étape est publiée dès qu'elle change. */

/** @typedef {import('../../../types/situlab').Activite} Activite */
/** @typedef {import('../../../types/situlab').Etape} Etape */

const MAX = 12;

/**
 * @param {Pick<Activite, 'genre' | 'titre' | 'adresse'> & { agent?: string, tabId?: number | null }} infos
 * @param {string[]} noms
 */
export async function suivre(infos, noms) {
  const id = crypto.randomUUID();
  /** @type {Activite} */
  const depart = {
    id, genre: infos.genre, titre: infos.titre, adresse: infos.adresse, agent: infos.agent ?? '',
    tabId: infos.tabId ?? null, etat: 'encours', debut: Date.now(), fin: null, bilan: '', partiel: false,
    etapes: noms.map((nom) => ({ nom, etat: 'attente', detail: '' })),
  };
  await modifier('activites', (l) => [depart, ...l].slice(0, MAX));

  /** @param {(a: Activite) => void} f */
  const changer = (f) =>
    modifier('activites', (/** @type {Activite[]} */ l) => {
      const a = l.find((x) => x.id === id);
      if (a) f(a);
      return l;
    });

  return {
    id,
    /** Termine l'étape en cours et ouvre la suivante. @param {string} nom */
    etape: (nom) =>
      changer((a) => {
        for (const e of a.etapes) if (e.etat === 'encours') e.etat = 'faite';
        const e = a.etapes.find((x) => x.nom === nom);
        if (e) e.etat = 'encours';
      }),
    /** Marque une étape sans objet. @param {string} nom @param {string} detail */
    passer: (nom, detail) =>
      changer((a) => {
        const e = a.etapes.find((x) => x.nom === nom);
        if (e) Object.assign(e, { etat: 'passee', detail });
      }),
    /** @param {string} nom @param {string} detail */
    preciser: (nom, detail) =>
      changer((a) => {
        const e = a.etapes.find((x) => x.nom === nom);
        if (e) e.detail = detail;
      }),
    /** @param {string} bilan @param {boolean} [partiel] */
    reussir: (bilan, partiel = false) =>
      changer((a) => {
        for (const e of a.etapes) if (e.etat === 'encours') e.etat = 'faite';
        Object.assign(a, { etat: 'reussie', fin: Date.now(), bilan, partiel });
      }),
    /** @param {string} motif */
    echouer: (motif) =>
      changer((a) => {
        for (const e of a.etapes) if (e.etat === 'encours') Object.assign(e, { etat: 'echec', detail: motif });
        Object.assign(a, { etat: 'echec', fin: Date.now(), bilan: motif });
      }),
  };
}

/** @typedef {Awaited<ReturnType<typeof suivre>>} Suivi */
