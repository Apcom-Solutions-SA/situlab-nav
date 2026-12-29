// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

import {
  CODES, DELAIS, EVENEMENTS, ErreurSituLab, HOTE_NATIF, PROTOCOLE, VERS_SITULAB,
  lireEnveloppe, versErreur,
} from '../commun/protocole.js';
import { alea, codeAppairage, identite, signer, verifier } from './cles.js';
import { ecrire, lire, modifier } from './magasin.js';

/** Liaison avec SituLab par messagerie native : aucun port ouvert, aucun jeton. */

/** @typedef {import('../../../types/situlab').CodeLiaison} CodeLiaison */
/** @typedef {{ session: string, politique: string }} EtatHote */

const REPRISES = [1_000, 3_000, 10_000, 30_000];

/** @type {chrome.runtime.Port | null} */
let port = null;
/** @type {{ nonce: string, nonceHote: string, cleHote: string, version: string, profil: string } | null} */
let echange = null;
let appaire = false;
/** @type {CodeLiaison} */
let courant = 'recherche';
let essais = 0;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let reprise;
/** @type {Map<string, { ok: (v: any) => void, ko: (e: Error) => void, delai: ReturnType<typeof setTimeout> }>} */
const attentes = new Map();
/** @type {(methode: string, params: any) => Promise<any>} */
let traiter = async () => {
  throw new ErreurSituLab(CODES.METHODE, 'Méthode inconnue.');
};
/** @type {(code: CodeLiaison) => void} */
let signaler = () => {};

export const estPrete = () => courant === 'prete';

function exigerPrete() {
  if (estPrete()) return;
  if (!appaire) throw new ErreurSituLab(CODES.NON_APPAIRE, 'Ce navigateur n’est pas appairé.');
  if (courant === 'interdite') throw new ErreurSituLab(CODES.INTERDIT, 'Le dialogue avec le navigateur est interdit.');
  throw new ErreurSituLab(CODES.VERROUILLE, 'SituLab est verrouillé.');
}

/** @param {{ requete: typeof traiter, changement: typeof signaler }} rappels */
export function brancher(rappels) {
  traiter = rappels.requete;
  signaler = rappels.changement;
}

/** @param {CodeLiaison} code @param {{ alerte?: string, codeAppairage?: string }} [plus] */
async function definir(code, plus = {}) {
  courant = code;
  await modifier('liaison', (l) => ({
    code,
    version: echange?.version ?? '',
    codeAppairage: plus.codeAppairage ?? '',
    alerte: plus.alerte ?? '',
    depuis: l.code === code ? l.depuis : Date.now(),
  }));
  signaler(code);
}

/** Ouvre la liaison si elle ne l'est pas déjà. */
export async function etablir() {
  clearTimeout(reprise);
  if (port) return;
  const p = chrome.runtime.connectNative(HOTE_NATIF);
  port = p;
  p.onMessage.addListener((m) => recevoir(p, m));
  p.onDisconnect.addListener(() => fermer(p, chrome.runtime.lastError?.message ?? ''));
  try {
    await saluer();
    essais = 0;
  } catch (e) {
    if (port === p) {
      p.disconnect();
      const { code, message } = versErreur(e);
      await fermer(p, message, code === CODES.INCOMPATIBLE ? message : '');
    }
  }
}

/** Reprend tout de suite, à la demande de l'utilisateur. */
export async function reessayer() {
  essais = 0;
  if (!port) await definir('recherche');
  await etablir();
}

/** @param {chrome.runtime.Port} p @param {string} motif @param {string} [alerte] */
async function fermer(p, motif, alerte = '') {
  if (port !== p) return;
  port = null;
  echange = null;
  appaire = false;
  for (const a of attentes.values()) {
    clearTimeout(a.delai);
    a.ko(new ErreurSituLab(CODES.INJOIGNABLE, 'La liaison avec SituLab est coupée.'));
  }
  attentes.clear();
  const absent = /not found|forbidden/i.test(motif);
  reprise = setTimeout(etablir, REPRISES[Math.min(essais++, REPRISES.length - 1)]);
  await definir(absent ? 'introuvable' : 'fermee', { alerte });
}

/** @param {any} message */
function envoyer(message) {
  if (!port) throw new ErreurSituLab(CODES.INJOIGNABLE, 'SituLab n’est pas joignable.');
  port.postMessage({ v: PROTOCOLE, ...message });
}

/**
 * @param {string} methode
 * @param {any} params
 * @param {number} [delai]
 * @returns {Promise<any>}
 */
export function demander(methode, params, delai = DELAIS.reponse) {
  return new Promise((ok, ko) => {
    const id = crypto.randomUUID();
    const minuterie = setTimeout(() => {
      attentes.delete(id);
      ko(new ErreurSituLab(CODES.EXPIRE, 'SituLab n’a pas répondu à temps.'));
    }, delai);
    attentes.set(id, { ok, ko, delai: minuterie });
    try {
      envoyer({ id, methode, params });
    } catch (e) {
      clearTimeout(minuterie);
      attentes.delete(id);
      ko(/** @type {Error} */ (e));
    }
  });
}

/** @param {chrome.runtime.Port} p @param {unknown} brut */
async function recevoir(p, brut) {
  if (p !== port) return;
  const lu = lireEnveloppe(brut);
  if (!lu) return;
  const { message } = lu;
  if (lu.genre === 'reponse') {
    const a = attentes.get(message.id);
    if (!a) return;
    attentes.delete(message.id);
    clearTimeout(a.delai);
    if (message.ok) a.ok(message.resultat ?? {});
    else a.ko(new ErreurSituLab(message.erreur?.code ?? CODES.INTERNE, message.erreur?.message ?? 'Refus de SituLab.'));
    return;
  }
  if (lu.genre === 'evenement') {
    if (message.evenement === EVENEMENTS.ETAT && appaire) await appliquer(message.params);
    if (message.evenement === EVENEMENTS.REVOQUE && appaire) await oublier('Appairage révoqué depuis SituLab.');
    return;
  }
  /** @type {any} */
  let sortie;
  try {
    exigerPrete();
    const resultat = await traiter(message.methode, message.params ?? {});
    exigerPrete(); // SituLab a pu se verrouiller pendant la lecture.
    sortie = { id: message.id, ok: true, resultat };
  } catch (e) {
    sortie = { id: message.id, ok: false, erreur: versErreur(e) };
  }
  if (p === port) envoyer(sortie);
}

/** @param {'situlab' | 'extension'} role @param {NonNullable<typeof echange>} e */
const preuveAttendue = (role, e) =>
  ['situlab-nav', PROTOCOLE, role, e.profil, e.nonce, e.nonceHote].join('|');

async function saluer() {
  const { publique } = await identite();
  const profil = await lireProfil();
  const nonce = alea();
  const r = await demander(VERS_SITULAB.BONJOUR, {
    protocole: PROTOCOLE,
    extension: { id: chrome.runtime.id, version: chrome.runtime.getManifest().version },
    navigateur: nomNavigateur(),
    profil,
    clePublique: publique,
    nonce,
  });
  echange = {
    nonce,
    nonceHote: String(r.nonce),
    cleHote: String(r.clePublique),
    version: String(r.situlab?.version ?? ''),
    profil: profil.id,
  };
  const connu = await lire('appairage');
  if (!connu) return definir('a-appairer');
  if (!r.appaire) return oublier('SituLab ne reconnaît plus ce navigateur.');
  const fiable = connu.cle === echange.cleHote &&
    (await verifier(connu.cle, String(r.preuve), preuveAttendue('situlab', echange)));
  if (!fiable) return definir('a-appairer', { alerte: 'L’identité de SituLab a changé. Vérifiez avant d’appairer.' });
  await demander(VERS_SITULAB.PROUVER, { preuve: await signer(preuveAttendue('extension', echange)) });
  appaire = true;
  return appliquer(r.etat);
}

/** Demande l'appairage ; l'utilisateur approuve dans SituLab, avec son PIN. */
export async function appairer() {
  if (!port) await etablir();
  if (!echange || !port) throw new ErreurSituLab(CODES.INJOIGNABLE, 'SituLab n’est pas joignable.');
  const e = echange;
  const { publique } = await identite();
  const code = await codeAppairage([publique, e.cleHote, e.nonce, e.nonceHote]);
  await definir('appairage', { codeAppairage: code });
  try {
    const r = await demander(
      VERS_SITULAB.APPAIRER,
      { preuve: await signer(preuveAttendue('extension', e)) },
      DELAIS.appairage,
    );
    if (!(await verifier(e.cleHote, String(r.preuve), preuveAttendue('situlab', e)))) {
      throw new ErreurSituLab(CODES.INTERNE, 'La réponse de SituLab n’est pas authentique.');
    }
    await ecrire('appairage', { cle: e.cleHote, date: Date.now(), version: e.version });
    appaire = true;
    await appliquer(r.etat);
  } catch (erreur) {
    if (port) await definir('a-appairer', { alerte: versErreur(erreur).message });
    throw erreur;
  }
}

/** @param {string} [alerte] */
export async function oublier(alerte = '') {
  appaire = false;
  await ecrire('appairage', null);
  await definir(port ? 'a-appairer' : 'recherche', { alerte });
}

/** @param {EtatHote | undefined} e */
async function appliquer(e) {
  if (e?.politique === 'jamais') return definir('interdite');
  if (e?.politique === 'toujours' || e?.session === 'ouverte') return definir('prete');
  return definir('verrouillee');
}

/** Identifiant et nom de ce profil de navigateur. @returns {Promise<{ id: string, nom: string }>} */
export const lireProfil = () =>
  modifier('profil', (p) => p ?? { id: crypto.randomUUID(), nom: 'Profil principal' });

function nomNavigateur() {
  /** @type {{ brand: string, version: string }[]} */
  const marques = /** @type {any} */ (navigator).userAgentData?.brands ?? [];
  const reelles = marques.filter((m) => !/not.?a.?brand/i.test(m.brand));
  const m = reelles.find((x) => x.brand !== 'Chromium') ?? reelles[0];
  return { nom: m?.brand ?? 'Chromium', version: m?.version ?? '' };
}
