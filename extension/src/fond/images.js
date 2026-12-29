// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

import { MOTIFS_IMAGE } from '../commun/masquage.js';
import { depuisB64 } from './cles.js';
import { photographier } from './debogage.js';
import { FLOU, flouter, retablir } from './extraction.js';
import { lire } from './magasin.js';

const LARGEUR_MAX = 1600;
const DELAI = 4_000;

/**
 * Photographie un onglet, zones sensibles floutées.
 * Un onglet affiché se lit sans rien de visible. Un onglet en arrière-plan exige le
 * débogage, donc la barre de Chromium : seulement sur demande explicite.
 * @param {chrome.tabs.Tab} onglet
 * @param {'auto' | 'oui' | 'non'} mode
 * @returns {Promise<{ image: string | null, absente: string, zones: number }>}
 */
export async function prendre(onglet, mode) {
  const tabId = /** @type {number} */ (onglet.id);
  if (mode === 'non') return { image: null, absente: 'Image non demandée.', zones: 0 };
  if (!onglet.active && mode === 'auto') {
    return { image: null, absente: 'Onglet en arrière-plan : demander l’image explicitement.', zones: 0 };
  }
  /** @type {(() => Promise<string | null>)[]} */
  const essais = [];
  if (onglet.active) essais.push(() => visible(onglet.windowId));
  // Éveillée, la page joue ses animations ; certaines se rechargent alors, d'où le second essai.
  if (mode === 'oui') essais.push(() => photographier(tabId, true), () => photographier(tabId, false));
  for (const essai of essais) {
    const prise = await floutee(tabId, essai).catch(() => null);
    if (prise) return { image: await reduire(prise.png), absente: '', zones: prise.zones };
  }
  return { image: null, absente: 'Image indisponible.', zones: 0 };
}

/**
 * Prend la photo entre floutage et rétablissement. Si la page a été rechargée
 * entre-temps, le floutage est perdu : l'image est jetée.
 * @param {number} tabId
 * @param {() => Promise<string | null>} photo
 */
async function floutee(tabId, photo) {
  const refusees = (await lire('regles'))
    .filter((/** @type {any} */ r) => r.effet === 'refuser').map((/** @type {any} */ r) => r.origine);
  const feuille = { target: { tabId }, css: FLOU, origin: /** @type {const} */ ('USER') };
  await chrome.scripting.insertCSS(feuille);
  /** @type {string | null | undefined} */
  let png;
  /** @type {number | undefined} */
  let apres;
  const [{ result: avant }] = await chrome.scripting.executeScript({
    target: { tabId }, func: flouter, args: [[...MOTIFS_IMAGE], refusees],
  });
  try {
    png = await photo();
  } finally {
    const r = await chrome.scripting.executeScript({ target: { tabId }, func: retablir }).catch(() => null);
    apres = r?.[0].result;
    await chrome.scripting.removeCSS(feuille).catch(() => {});
  }
  return png && avant && avant.document === apres ? { png, zones: avant.zones } : null;
}

/** Sans réponse quand la fenêtre est masquée, d'où le délai. @param {number} fenetre @returns {Promise<string | null>} */
function visible(fenetre) {
  return Promise.race([
    chrome.tabs.captureVisibleTab(fenetre, { format: 'png' }).then((u) => u.slice(u.indexOf(',') + 1)).catch(() => null),
    new Promise((/** @type {(v: null) => void} */ ok) => setTimeout(() => ok(null), DELAI)),
  ]);
}

/** Ramène l'image à une taille utile, en WebP. @param {string} png base64 */
async function reduire(png) {
  const source = await createImageBitmap(new Blob([depuisB64(png)], { type: 'image/png' }));
  const echelle = Math.min(1, LARGEUR_MAX / source.width);
  const toile = new OffscreenCanvas(Math.round(source.width * echelle), Math.round(source.height * echelle));
  const c = /** @type {OffscreenCanvasRenderingContext2D} */ (toile.getContext('2d'));
  c.imageSmoothingQuality = 'high';
  c.drawImage(source, 0, 0, toile.width, toile.height);
  source.close();
  const blob = await toile.convertToBlob({ type: 'image/webp', quality: 0.86 });
  return 'data:image/webp;base64,' + (await enBase64(blob));
}

/** @param {Blob} blob */
async function enBase64(blob) {
  const octets = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(s);
}
