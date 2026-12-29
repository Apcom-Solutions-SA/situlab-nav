// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

/** Contrat d'échange avec SituLab. Référence : docs/PROTOCOLE.md. */

export const PROTOCOLE = 1;
export const HOTE_NATIF = 'ch.apcom.situlab';

/** Extension vers SituLab. */
export const VERS_SITULAB = Object.freeze({
  BONJOUR: 'bonjour',
  PROUVER: 'prouver',
  APPAIRER: 'appairer',
  DEPOSER: 'partage.deposer',
  JOURNAL: 'journal.ajouter',
  PROJET: 'projet.resoudre',
});

/** SituLab vers extension. */
export const VERS_EXTENSION = Object.freeze({
  PAGE: 'page.obtenir',
  ONGLETS: 'onglets.lister',
  ANNULER: 'demande.annuler',
});

export const EVENEMENTS = Object.freeze({ ETAT: 'etat', REVOQUE: 'revoque' });

export const CODES = Object.freeze({
  REFUSE: 'refuse',
  EXPIRE: 'expire',
  ANNULE: 'annule',
  VERROUILLE: 'verrouille',
  INTERDIT: 'interdit',
  NON_APPAIRE: 'non-appaire',
  INJOIGNABLE: 'injoignable',
  ADRESSE: 'adresse-invalide',
  PARAMETRES: 'parametres-invalides',
  METHODE: 'methode-inconnue',
  SATURE: 'trop-de-demandes',
  CHARGEMENT: 'chargement-impossible',
  PAGE_CHANGEE: 'page-changee',
  SAISIE: 'saisie-en-cours',
  DEBOGAGE: 'debogage-interrompu',
  INCOMPATIBLE: 'protocole-incompatible',
  INTERNE: 'interne',
});

export const DELAIS = Object.freeze({
  reponse: 15_000,
  depot: 30_000,
  appairage: 130_000,
  demande: 60_000,
  chargement: 25_000,
});

export class ErreurSituLab extends Error {
  /**
   * @param {string} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = 'ErreurSituLab';
    this.code = code;
  }
}

/** @param {unknown} erreur */
export function versErreur(erreur) {
  if (erreur instanceof ErreurSituLab) return { code: erreur.code, message: erreur.message };
  const message = erreur instanceof Error ? erreur.message : String(erreur);
  return { code: CODES.INTERNE, message };
}

/**
 * Classe un message reçu ; renvoie null s'il ne respecte pas l'enveloppe.
 * @param {any} m
 * @returns {{ genre: 'requete' | 'reponse' | 'evenement', message: any } | null}
 */
export function lireEnveloppe(m) {
  if (!m || typeof m !== 'object' || m.v !== PROTOCOLE) return null;
  if (typeof m.evenement === 'string') return { genre: 'evenement', message: m };
  if (typeof m.id !== 'string' || !m.id) return null;
  if (typeof m.methode === 'string') return { genre: 'requete', message: m };
  if (typeof m.ok === 'boolean') return { genre: 'reponse', message: m };
  return null;
}

const texteBorne = (/** @type {unknown} */ v, /** @type {number} */ max) =>
  typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';

/**
 * Valide et borne une demande de page. Tout ce qui vient de l'agent est déclaratif.
 * @param {any} p
 * @returns {import('../../../types/situlab').DemandePage}
 */
export function lireDemandePage(p) {
  const id = texteBorne(p?.demande, 80);
  if (!id) throw new ErreurSituLab(CODES.PARAMETRES, 'Identifiant de demande absent.');
  const adresse = typeof p.adresse === 'string' ? p.adresse : null;
  const onglet = Number.isInteger(p.onglet) ? p.onglet : null;
  if ((adresse === null) === (onglet === null)) {
    throw new ErreurSituLab(CODES.PARAMETRES, 'Indiquer soit une adresse, soit un onglet.');
  }
  const complet = p.complet === true;
  return {
    id,
    adresse,
    onglet,
    agent: { nom: texteBorne(p.agent?.nom, 60) || 'Agent', projet: texteBorne(p.agent?.projet, 60) },
    raison: texteBorne(p.raison, 240),
    contenu: complet || p.contenu === 'diagnostic' ? 'diagnostic' : 'vue',
    image: ['oui', 'non'].includes(p.image) ? p.image : 'auto',
    complet,
  };
}
