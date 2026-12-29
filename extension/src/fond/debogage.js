// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

import { CODES, ErreurSituLab } from '../commun/protocole.js';

/**
 * Accès par le protocole de débogage. Chromium affiche sa barre tant qu'il est
 * actif : on s'attache au dernier moment et on se détache dès la lecture finie.
 */

/** @typedef {import('../../../types/situlab').RequeteReseau} RequeteReseau */
/** @typedef {import('../../../types/situlab').MessageConsole} MessageConsole */

const MAX_CORPS = 20_000;
const MAX_CORPS_LUS = 25;
const REPOS = 800;
const REVEIL = 1_800;
const LIMITE = 20_000;

/**
 * @template T
 * @param {number} tabId
 * @param {(envoyer: (methode: string, params?: any) => Promise<any>, ecouter: (f: (methode: string, p: any) => void) => void) => Promise<T>} travail
 * @returns {Promise<T>}
 */
async function avecDebogueur(tabId, travail) {
  const cible = { tabId };
  /** @type {((methode: string, p: any) => void)[]} */
  const ecouteurs = [];
  /** @type {(e: Error) => void} */
  let interrompre = () => {};
  const interruption = new Promise((_, ko) => (interrompre = ko));
  interruption.catch(() => {});

  /** @param {chrome.debugger.Debuggee} source @param {string} methode @param {any} p */
  const surEvenement = (source, methode, p) => {
    if (source.tabId === tabId) for (const f of ecouteurs) f(methode, p);
  };
  /** @param {chrome.debugger.Debuggee} source */
  const surDetachement = (source) => {
    if (source.tabId === tabId) interrompre(new ErreurSituLab(CODES.DEBOGAGE, 'Diagnostic complet interrompu.'));
  };

  try {
    await chrome.debugger.attach(cible, '1.3');
  } catch {
    throw new ErreurSituLab(CODES.DEBOGAGE, 'Un autre outil de débogage occupe déjà cet onglet.');
  }
  chrome.debugger.onEvent.addListener(surEvenement);
  chrome.debugger.onDetach.addListener(surDetachement);
  try {
    return /** @type {T} */ (await Promise.race([
      travail(
        (methode, params) => chrome.debugger.sendCommand(cible, methode, params),
        (f) => ecouteurs.push(f),
      ),
      interruption,
    ]));
  } finally {
    chrome.debugger.onEvent.removeListener(surEvenement);
    chrome.debugger.onDetach.removeListener(surDetachement);
    await chrome.debugger.detach(cible).catch(() => {});
  }
}

/**
 * Image d'un onglet, même en arrière-plan.
 * @param {number} tabId
 * @param {boolean} eveiller la page se croit affichée et joue ses animations avant la prise
 * @returns {Promise<string>} base64 PNG
 */
export const photographier = (tabId, eveiller) =>
  avecDebogueur(tabId, async (envoyer) => {
    if (eveiller) {
      await envoyer('Emulation.setFocusEmulationEnabled', { enabled: true });
      await envoyer('Page.startScreencast', { format: 'jpeg', quality: 1, maxWidth: 16, maxHeight: 16 });
      await new Promise((ok) => setTimeout(ok, REVEIL));
    }
    return (await envoyer('Page.captureScreenshot', { format: 'png' })).data;
  });

/**
 * Recharge la page et relève console et réseau, contenus compris.
 * @param {number} tabId
 * @returns {Promise<{ console: MessageConsole[], reseau: RequeteReseau[] }>}
 */
export const releverTout = (tabId) =>
  avecDebogueur(tabId, async (envoyer, ecouter) => {
    /** @type {MessageConsole[]} */
    const messages = [];
    /** @type {Map<string, RequeteReseau & { texte: boolean }>} */
    const requetes = new Map();
    let derniere = Date.now();
    let charge = false;

    ecouter((methode, p) => {
      if (methode.startsWith('Network.')) derniere = Date.now();
      if (methode === 'Page.loadEventFired') charge = true;
      else if (methode === 'Runtime.consoleAPICalled') messages.push(depuisConsole(p));
      else if (methode === 'Runtime.exceptionThrown') messages.push(depuisException(p.exceptionDetails, p.timestamp));
      else if (methode === 'Log.entryAdded') messages.push(depuisLog(p.entry));
      else if (methode === 'Network.requestWillBeSent') {
        requetes.set(p.requestId, {
          methode: p.request.method, adresse: p.request.url, genre: String(p.type ?? '').toLowerCase(),
          statut: 0, duree: 0, taille: 0, erreur: '', cache: false, date: Math.round(p.wallTime * 1000),
          texte: false,
          requete: { entetes: enTextes(p.request.headers), corps: String(p.request.postData ?? '').slice(0, MAX_CORPS) },
        });
      } else if (methode === 'Network.responseReceived') {
        const r = requetes.get(p.requestId);
        if (!r) return;
        r.statut = p.response.status;
        r.cache = Boolean(p.response.fromDiskCache);
        r.texte = /json|text|xml|javascript|x-www-form/.test(p.response.mimeType ?? '');
        r.reponse = { entetes: enTextes(p.response.headers), corps: '' };
      } else if (methode === 'Network.loadingFinished') {
        const r = requetes.get(p.requestId);
        if (r) Object.assign(r, { taille: Math.round(p.encodedDataLength), duree: Date.now() - r.date });
      } else if (methode === 'Network.loadingFailed') {
        const r = requetes.get(p.requestId);
        if (r) Object.assign(r, { erreur: p.errorText, duree: Date.now() - r.date });
      }
    });

    await envoyer('Page.enable');
    await envoyer('Network.enable', { maxPostDataSize: MAX_CORPS });
    await envoyer('Page.reload');
    await envoyer('Runtime.enable');
    await envoyer('Log.enable');
    const debut = Date.now();
    while (Date.now() - debut < LIMITE && !(charge && Date.now() - derniere > REPOS)) {
      await new Promise((ok) => setTimeout(ok, 100));
    }

    const utiles = [...requetes].filter(([, r]) => r.texte && (r.statut >= 400 || ['xhr', 'fetch'].includes(r.genre)));
    for (const [id, r] of utiles.slice(-MAX_CORPS_LUS)) {
      const c = await envoyer('Network.getResponseBody', { requestId: id }).catch(() => null);
      if (c && !c.base64Encoded && r.reponse) r.reponse.corps = c.body.slice(0, MAX_CORPS);
    }
    return {
      console: messages.slice(-300),
      reseau: [...requetes.values()].slice(-300).map(({ texte: _, ...r }) => r),
    };
  });

/** @param {Record<string, unknown>} entetes */
const enTextes = (entetes) =>
  Object.fromEntries(Object.entries(entetes ?? {}).map(([n, v]) => [n, String(v)]));

/** @param {any} pile */
const enPile = (pile) =>
  (pile?.callFrames ?? []).slice(0, 12)
    .map((/** @type {any} */ f) => (f.functionName || '(anonyme)') + ' ' + f.url + ':' + (f.lineNumber + 1))
    .join('\n');

/** @param {any} p @returns {MessageConsole} */
function depuisConsole(p) {
  const f = p.stackTrace?.callFrames?.[0];
  return {
    niveau: { error: 'erreur', warning: 'avertissement' }[/** @type {string} */ (p.type)] ?? p.type,
    texte: p.args.map((/** @type {any} */ a) => a.description ?? String(a.value ?? a.type)).join(' ').slice(0, 4000),
    source: f?.url ?? '', ligne: (f?.lineNumber ?? -1) + 1, colonne: (f?.columnNumber ?? -1) + 1,
    pile: p.type === 'error' ? enPile(p.stackTrace) : '', date: Math.round(p.timestamp), nombre: 1,
  };
}

/** @param {any} d @param {number} date @returns {MessageConsole} */
const depuisException = (d, date) => ({
  niveau: 'exception', texte: (d.exception?.description ?? d.text).slice(0, 4000), source: d.url ?? '',
  ligne: d.lineNumber + 1, colonne: d.columnNumber + 1, pile: enPile(d.stackTrace), date: Math.round(date), nombre: 1,
});

/** @param {any} e @returns {MessageConsole} */
const depuisLog = (e) => ({
  niveau: e.level === 'error' ? 'erreur' : e.level, texte: String(e.text).slice(0, 4000), source: e.url ?? '',
  ligne: e.lineNumber ?? 0, colonne: 0, pile: enPile(e.stackTrace), date: Math.round(e.timestamp), nombre: 1,
});
