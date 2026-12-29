// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

/**
 * Identité du navigateur : une paire ECDSA P-256 dont la partie privée est non
 * extractible. Elle vit dans IndexedDB, seul stockage qui accepte une CryptoKey.
 */

const BASE = 'situlab-nav';
const TABLE = 'cles';
const ALGO = { name: 'ECDSA', namedCurve: 'P-256' };
const SIGNATURE = { name: 'ECDSA', hash: 'SHA-256' };
const octets = new TextEncoder();

/** @param {ArrayBuffer | Uint8Array<ArrayBuffer>} donnees */
export const versB64 = (donnees) =>
  btoa(String.fromCharCode(...new Uint8Array(donnees)))
    .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

/** @param {string} texte */
export const depuisB64 = (texte) =>
  Uint8Array.from(atob(texte.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

export const alea = () => versB64(crypto.getRandomValues(new Uint8Array(32)));

/** @returns {Promise<IDBDatabase>} */
function ouvrir() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open(BASE, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(TABLE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}

/**
 * @template T
 * @param {IDBTransactionMode} mode
 * @param {(table: IDBObjectStore) => IDBRequest<T>} action
 * @returns {Promise<T>}
 */
async function acceder(mode, action) {
  const base = await ouvrir();
  try {
    return await new Promise((ok, ko) => {
      const r = action(base.transaction(TABLE, mode).objectStore(TABLE));
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
    });
  } finally {
    base.close();
  }
}

/** @type {Promise<{ paire: CryptoKeyPair, publique: string }> | null} */
let identiteEnCours = null;

/** Paire de clés du navigateur, créée au premier appel. */
export function identite() {
  identiteEnCours ??= (async () => {
    let paire = await acceder('readonly', (t) => t.get('identite'));
    if (!paire) {
      paire = await crypto.subtle.generateKey(ALGO, false, ['sign', 'verify']);
      await acceder('readwrite', (t) => t.put(paire, 'identite'));
    }
    return { paire, publique: versB64(await crypto.subtle.exportKey('raw', paire.publicKey)) };
  })();
  identiteEnCours.catch(() => (identiteEnCours = null));
  return identiteEnCours;
}

/** @param {string} texte */
export async function signer(texte) {
  const { paire } = await identite();
  return versB64(await crypto.subtle.sign(SIGNATURE, paire.privateKey, octets.encode(texte)));
}

/** @param {string} publique @param {string} signature @param {string} texte */
export async function verifier(publique, signature, texte) {
  try {
    const cle = await crypto.subtle.importKey('raw', depuisB64(publique), ALGO, false, ['verify']);
    return await crypto.subtle.verify(SIGNATURE, cle, depuisB64(signature), octets.encode(texte));
  } catch {
    return false;
  }
}

/** Code à six chiffres, calculé séparément des deux côtés. @param {string[]} parties */
export async function codeAppairage(parties) {
  const h = await crypto.subtle.digest('SHA-256', octets.encode(['code', ...parties].join('|')));
  const n = new DataView(h).getUint32(0) % 1_000_000;
  return String(n).padStart(6, '0');
}
