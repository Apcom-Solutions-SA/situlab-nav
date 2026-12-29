// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

import { analyser } from '../commun/adresse.js';
import { CODES, DELAIS, ErreurSituLab } from '../commun/protocole.js';
import { pendantUnChargement } from './observateur.js';

/** Onglets ouverts pour les agents, dans leur propre groupe. Ceux de l'utilisateur ne bougent pas. */

const TITRE = 'Agent';
const MAX = 5;
/** Attente après le chargement. Sous relevé, elle dépasse la seconde : un onglet en arrière-plan ne joue ses minuteries qu'une fois par seconde. */
const REPOS = Object.freeze({ vue: 400, releve: 1200 });

/** @returns {Promise<{ fenetre: number, groupe: number | null, onglets: chrome.tabs.Tab[] }>} */
async function etat() {
  const groupes = await chrome.tabGroups.query({ title: TITRE, color: 'cyan' });
  for (const g of groupes) {
    const onglets = await chrome.tabs.query({ groupId: g.id });
    if (onglets.length) return { fenetre: g.windowId, groupe: g.id, onglets };
  }
  const f = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }).catch(() => null);
  if (f?.id === undefined) throw new ErreurSituLab(CODES.CHARGEMENT, 'Aucune fenêtre de navigation ouverte.');
  return { fenetre: f.id, groupe: null, onglets: [] };
}

/** Onglets en cours de lecture : ni réemployés, ni fermés. @type {Set<number>} */
const occupes = new Set();
/** @type {Promise<unknown>} */
let selection = Promise.resolve();

/**
 * Charge une adresse dans le groupe Agent et réserve l'onglet jusqu'à `liberer`.
 * @param {string} adresse
 * @param {boolean} releve relever la console et le réseau dès l'ouverture
 * @returns {Promise<number>}
 */
export async function ouvrir(adresse, releve) {
  const choix = selection.then(() => reserver(adresse));
  selection = choix.catch(() => {});
  const id = await choix;
  try {
    const { url } = await chrome.tabs.get(id);
    const a = analyser(adresse);
    const memePage = analyser(url)?.adresse === a?.adresse;
    const aller = () => charger(id, () => (memePage ? chrome.tabs.reload(id) : chrome.tabs.update(id, { url: adresse })),
      releve ? REPOS.releve : REPOS.vue);
    await (releve && a ? pendantUnChargement(id, a, aller) : aller());
    return id;
  } catch (e) {
    liberer(id);
    throw e;
  }
}

/** @param {number} id */
export const liberer = (id) => occupes.delete(id);

/** Un onglet libre de la même origine est réemployé, sinon un nouveau est créé. @param {string} adresse */
async function reserver(adresse) {
  const { fenetre, groupe, onglets } = await etat();
  const libres = onglets.filter((o) => o.id !== undefined && !occupes.has(o.id));
  const origine = analyser(adresse)?.origine;
  const existant = libres.find((o) => analyser(o.url)?.origine === origine);
  if (existant?.id !== undefined) {
    occupes.add(existant.id);
    return existant.id;
  }
  const id = /** @type {number} */ ((await chrome.tabs.create({ windowId: fenetre, active: false })).id);
  occupes.add(id);
  const g = await chrome.tabs.group({ tabIds: id, ...(groupe === null ? { createProperties: { windowId: fenetre } } : { groupId: groupe }) });
  if (groupe === null) await chrome.tabGroups.update(g, { title: TITRE, color: 'cyan' });
  const surplus = Math.max(0, onglets.length + 1 - MAX);
  const anciens = libres.filter((o) => !o.active)
    .sort((a, b) => (a.lastAccessed ?? 0) - (b.lastAccessed ?? 0)).slice(0, surplus);
  await chrome.tabs.remove(anciens.flatMap((o) => (o.id === undefined ? [] : [o.id])));
  return id;
}

/** Recharge une page sous relevé. @param {number} tabId @param {import('../../../types/situlab').Adresse} a */
export const recharger = (tabId, a) =>
  pendantUnChargement(tabId, a, () => charger(tabId, () => chrome.tabs.reload(tabId), REPOS.releve));

/**
 * Lance un chargement et attend sa fin.
 * @param {number} tabId
 * @param {() => Promise<unknown>} lancer
 * @param {number} repos
 * @returns {Promise<void>}
 */
function charger(tabId, lancer, repos) {
  return new Promise((ok, ko) => {
    let commence = false;
    const finir = (/** @type {Error | null} */ e) => {
      clearTimeout(minuterie);
      chrome.tabs.onUpdated.removeListener(surMiseAJour);
      chrome.tabs.onRemoved.removeListener(surFermeture);
      if (e) ko(e);
      else setTimeout(ok, repos);
    };
    /** @param {number} id @param {{ status?: string }} c */
    const surMiseAJour = (id, c) => {
      if (id !== tabId) return;
      if (c.status === 'loading') commence = true;
      if (c.status === 'complete' && commence) finir(null);
    };
    /** @param {number} id */
    const surFermeture = (id) => {
      if (id === tabId) finir(new ErreurSituLab(CODES.CHARGEMENT, 'L’onglet a été fermé.'));
    };
    const minuterie = setTimeout(
      () => finir(new ErreurSituLab(CODES.CHARGEMENT, 'La page met trop de temps à charger.')),
      DELAIS.chargement,
    );
    chrome.tabs.onUpdated.addListener(surMiseAJour);
    chrome.tabs.onRemoved.addListener(surFermeture);
    lancer().catch(() => finir(new ErreurSituLab(CODES.CHARGEMENT, 'Cette page ne peut pas être ouverte.')));
  });
}
