// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

import { evaluer } from '../commun/regles.js';
import { phraseDecision, restantCourt, LIAISONS } from '../commun/phrases.js';
import { adressesEnAttente } from './demandes.js';
import { lire } from './magasin.js';
import { analyser } from '../commun/adresse.js';

/**
 * Icône de la barre d'outils, propre à chaque onglet.
 * La couleur dit le droit, la forme dit la portée, le badge dit le temps restant.
 */

/** @typedef {'gris' | 'bleu' | 'vert' | 'ambre' | 'rouge'} Teinte */
/** @typedef {{ teinte: Teinte, forme: 'nue' | 'pleine' | 'contour', cadenas: boolean, halo: number }} Dessin */

const TEINTES = { gris: '#8a9098', bleu: '#5ea2e8', vert: '#4cc08a', ambre: '#e0a252', rouge: '#e36c7c' };
const ENCRE = '#0c1118';
const TAILLES = [16, 32];

/** @type {Map<string, Record<string, ImageData>>} */
const dessins = new Map();

/** @param {Dessin} d @returns {Record<string, ImageData>} */
export function dessiner(d) {
  const cle = JSON.stringify(d);
  let images = dessins.get(cle);
  if (!images) {
    images = Object.fromEntries(TAILLES.map((t) => [String(t), tracer(d, t)]));
    dessins.set(cle, images);
  }
  return images;
}

/** Tracé sur une grille de 32. @param {Dessin} d @param {number} taille */
function tracer({ teinte, forme, cadenas, halo }, taille) {
  const toile = new OffscreenCanvas(taille, taille);
  const c = /** @type {OffscreenCanvasRenderingContext2D} */ (toile.getContext('2d'));
  c.scale(taille / 32, taille / 32);
  const couleur = TEINTES[teinte];
  const rond = (/** @type {number} */ r) => {
    c.beginPath();
    c.arc(16, 16, r, 0, Math.PI * 2);
  };
  if (forme === 'pleine') {
    c.fillStyle = couleur;
    c.globalAlpha = 1 - halo * 0.45;
    rond(15.5);
    c.fill();
    c.globalAlpha = 1;
  } else if (forme === 'contour') {
    c.strokeStyle = couleur;
    c.lineWidth = 2.6 + halo * 2;
    rond(14.2 - halo);
    c.stroke();
  }
  const corps = forme === 'pleine' ? ENCRE : couleur;
  const k = forme === 'nue' ? 1.28 : 1;
  c.translate(16, 16.5);
  c.scale(k, k);
  c.fillStyle = corps;
  c.strokeStyle = corps;
  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(0, -5);
  c.lineTo(0, -8.5);
  c.stroke();
  c.beginPath();
  c.arc(0, -9, 1.7, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.roundRect(-8, -5, 16, 12, 3.6);
  c.fill();
  c.fillRect(-10.2, -1.6, 1.6, 5);
  c.fillRect(8.6, -1.6, 1.6, 5);
  c.globalCompositeOperation = 'destination-out';
  c.beginPath();
  c.arc(-3.4, 0.6, 1.75, 0, Math.PI * 2);
  c.arc(3.4, 0.6, 1.75, 0, Math.PI * 2);
  c.fill();
  c.globalCompositeOperation = 'source-over';
  if (forme === 'pleine') {
    c.fillStyle = couleur;
    c.beginPath();
    c.arc(-3.4, 0.6, 1.75, 0, Math.PI * 2);
    c.arc(3.4, 0.6, 1.75, 0, Math.PI * 2);
    c.fill();
  }
  c.setTransform(taille / 32, 0, 0, taille / 32, 0, 0);
  if (cadenas) {
    c.clearRect(18, 16, 14, 16);
    c.strokeStyle = TEINTES.ambre;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(25, 22, 3, Math.PI, 0);
    c.stroke();
    c.fillStyle = TEINTES.ambre;
    c.beginPath();
    c.roundRect(20, 22, 10, 8, 2);
    c.fill();
  }
  return c.getImageData(0, 0, taille, taille);
}

/** @param {number} tabId @param {string | undefined} url */
async function etatDe(tabId, url) {
  const [regles, liaison] = await Promise.all([lire('regles'), lire('liaison')]);
  const a = analyser(url);
  const d = evaluer(regles, url);
  const attente = a !== null && adressesEnAttente().some((x) => analyser(x)?.origine === a.origine);
  const fermee = liaison.code !== 'prete';
  /** @type {Teinte} */
  let teinte = 'gris';
  if (attente) teinte = 'ambre';
  else if (d.etat === 'refuse') teinte = 'rouge';
  else if (fermee) teinte = 'gris';
  else if (d.etat === 'vue') teinte = 'bleu';
  else if (d.etat === 'diagnostic') teinte = 'vert';
  /** @type {Dessin} */
  const dessin = {
    teinte,
    forme: !d.regle ? 'nue' : d.regle.portee === 'domaine' ? 'pleine' : 'contour',
    cadenas: fermee,
    halo: 0,
  };
  let titre = 'SituLab';
  if (attente) titre += '\nUn agent attend votre réponse.';
  else if (a) titre += '\n' + phraseDecision(d);
  else titre += '\nCette page ne se partage pas.';
  if (fermee) titre += '\n' + LIAISONS[/** @type {keyof typeof LIAISONS} */ (liaison.code)].nom;
  const badge = attente ? '?' : d.regle && d.etat !== 'refuse' ? restantCourt(d.regle.expire) : '';
  return { tabId, dessin, titre, badge };
}

/** @param {number} tabId @param {string | undefined} url */
export async function rafraichir(tabId, url) {
  const e = await etatDe(tabId, url);
  try {
    await Promise.all([
      chrome.action.setIcon({ tabId, imageData: dessiner(e.dessin) }),
      chrome.action.setTitle({ tabId, title: e.titre }),
      chrome.action.setBadgeText({ tabId, text: e.badge }),
      chrome.action.setBadgeBackgroundColor({ tabId, color: e.badge === '?' ? TEINTES.ambre : '#1c1f24' }),
      chrome.action.setBadgeTextColor({ tabId, color: e.badge === '?' ? ENCRE : '#eceded' }),
    ]);
  } catch { /* onglet fermé entre-temps */ }
}

export async function rafraichirTout() {
  for (const o of await chrome.tabs.query({})) if (o.id !== undefined) await rafraichir(o.id, o.url);
}

/** L'icône bat tant qu'un agent lit la page. @param {number} tabId */
export async function pulser(tabId) {
  const onglet = await chrome.tabs.get(tabId).catch(() => null);
  if (!onglet) return;
  const { dessin } = await etatDe(tabId, onglet.url);
  for (let i = 1; i <= 18; i++) {
    const halo = Math.round(Math.abs(Math.sin((i * Math.PI) / 6)) * 4) / 4;
    await chrome.action.setIcon({ tabId, imageData: dessiner({ ...dessin, halo }) }).catch(() => {});
    await new Promise((ok) => setTimeout(ok, 110));
  }
  await rafraichir(tabId, onglet.url);
}
