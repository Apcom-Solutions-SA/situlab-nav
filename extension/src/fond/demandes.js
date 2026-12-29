// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

import { CODES, DELAIS, ErreurSituLab } from '../commun/protocole.js';
import { ecrire } from './magasin.js';

/**
 * File des demandes d'agents. Une seule question à la fois, dans une fenêtre de
 * l'extension. Fermer la fenêtre ou ne pas répondre vaut refus.
 */

/** @typedef {import('../../../types/situlab').DemandeEnAttente} DemandeEnAttente */
/** @typedef {import('../../../types/situlab').Choix} Choix */

const MAX = 5;
const LARGEUR = 460;
const HAUTEUR = 600;

/** @type {{ demande: DemandeEnAttente, cle: string, ok: (c: Choix) => void, ko: (e: Error) => void }[]} */
const file = [];
/** @type {number | null} */
let fenetre = null;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let minuterie;
/** @type {(adresses: string[]) => void} */
let signaler = () => {};

/** @param {typeof signaler} rappel */
export const brancher = (rappel) => (signaler = rappel);

export const adressesEnAttente = () => file.map((f) => f.demande.adresse);

const publier = async () => {
  await ecrire('demandes', file.map((f) => f.demande));
  signaler(adressesEnAttente());
};

/** @param {Omit<DemandeEnAttente, 'echeance'>} demande @returns {Promise<Choix>} */
export function poser(demande) {
  const cle = [demande.agent.nom, demande.adresse, demande.contenu, demande.complet].join('|');
  if (file.some((f) => f.cle === cle)) {
    throw new ErreurSituLab(CODES.SATURE, 'Cette demande attend déjà une réponse.');
  }
  if (file.length >= MAX) throw new ErreurSituLab(CODES.SATURE, 'Trop de demandes en attente.');
  return new Promise((ok, ko) => {
    file.push({ demande: { ...demande, echeance: 0 }, cle, ok, ko });
    if (file.length === 1) presenter();
    else publier();
  });
}

async function presenter() {
  clearTimeout(minuterie);
  const [tete] = file;
  if (!tete) {
    await publier();
    if (fenetre !== null) chrome.windows.remove(fenetre).catch(() => {});
    return;
  }
  tete.demande.echeance = Date.now() + DELAIS.demande;
  minuterie = setTimeout(() => {
    retirer(tete.demande.id, new ErreurSituLab(CODES.EXPIRE, 'Demande restée sans réponse.'));
  }, DELAIS.demande);
  await publier();
  if (fenetre === null) await ouvrirFenetre();
  else await chrome.windows.update(fenetre, { focused: true, drawAttention: true }).catch(() => {});
}

async function ouvrirFenetre() {
  const parent = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }).catch(() => null);
  const place = parent?.width && parent.left !== undefined && parent.top !== undefined
    ? { left: Math.max(0, parent.left + parent.width - LARGEUR - 24), top: Math.max(0, parent.top + 72) }
    : {};
  const f = await chrome.windows.create({
    url: 'src/vues/demande/demande.html', type: 'popup', focused: true,
    width: LARGEUR, height: HAUTEUR, ...place,
  });
  fenetre = f?.id ?? null;
}

/** @param {string} id @param {Choix | Error} issue */
function retirer(id, issue) {
  const i = file.findIndex((f) => f.demande.id === id);
  if (i < 0) return false;
  const [f] = file.splice(i, 1);
  if (issue instanceof Error) f.ko(issue);
  else f.ok(issue);
  if (i === 0) presenter();
  else publier();
  return true;
}

/** @param {string} id @param {Choix} choix */
export const repondre = (id, choix) => retirer(id, choix);

/** L'agent renonce. @param {string} id */
export const annuler = (id) =>
  retirer(id, new ErreurSituLab(CODES.ANNULE, 'Demande annulée par l’agent.'));

/** @param {string} motif */
export function toutRefuser(motif) {
  for (const f of file.splice(0)) f.ko(new ErreurSituLab(CODES.REFUSE, motif));
  presenter();
}

/** @param {number} id */
export function fenetreFermee(id) {
  if (id !== fenetre) return;
  fenetre = null;
  const [tete] = file;
  if (tete) retirer(tete.demande.id, new ErreurSituLab(CODES.REFUSE, 'Fenêtre fermée sans réponse.'));
}
