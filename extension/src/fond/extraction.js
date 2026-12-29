// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

/**
 * Fonctions exécutées dans la page par chrome.scripting. Chacune est sérialisée :
 * elle ne doit rien utiliser qui soit défini hors d'elle-même.
 */

/**
 * Lit la page comme un texte structuré. Aucune valeur saisie n'est relevée.
 * @returns {import('../../../types/situlab').Extraction}
 */
export function extrairePage() {
  const MAX_TEXTE = 200_000;
  const MAX_NOEUDS = 40_000;
  const IGNORES = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'svg', 'CANVAS', 'HEAD', 'OBJECT']);
  const BLOCS = new Set(['ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'DD', 'DETAILS', 'DIALOG', 'DIV', 'DL',
    'DT', 'FIELDSET', 'FIGCAPTION', 'FIGURE', 'FOOTER', 'FORM', 'HEADER', 'HR', 'LI', 'MAIN', 'NAV', 'OL',
    'P', 'SECTION', 'SUMMARY', 'TABLE', 'TR', 'UL']);
  let noeuds = 0;
  let tronque = false;

  const net = (/** @type {string | null | undefined} */ t) => (t ?? '').replace(/\s+/g, ' ').trim();
  const enfants = (/** @type {Element} */ e) => (e.shadowRoot ?? e).childNodes;

  /** @param {any} e */
  const nomChamp = (e) =>
    net(e.labels?.[0]?.textContent || e.getAttribute('aria-label') || e.placeholder || e.name || e.id).slice(0, 80);

  /** @param {any} e */
  const champ = (e) => {
    const type = e.type ?? 'texte';
    if (type === 'hidden') return '';
    if (type === 'submit' || type === 'button' || type === 'reset') return ' [Bouton : ' + net(e.value) + '] ';
    if (type === 'checkbox' || type === 'radio') return ' [' + (e.checked ? 'x' : ' ') + '] ' + nomChamp(e) + ' ';
    const etat = e.value ? 'rempli' : 'vide';
    return ' [Champ ' + type + ' « ' + nomChamp(e) + ' » : ' + etat + (e.disabled ? ', inactif' : '') + '] ';
  };

  /** @param {Node} parent @returns {string} */
  const lireEnfants = (parent) => {
    let s = '';
    for (const n of enfants(/** @type {Element} */ (parent))) s += lireNoeud(n);
    return s;
  };

  /** @param {Node} n @returns {string} */
  const lireNoeud = (n) => {
    if (tronque) return '';
    if (++noeuds > MAX_NOEUDS) {
      tronque = true;
      return '';
    }
    if (n.nodeType === Node.TEXT_NODE) return (n.nodeValue ?? '').replace(/\s+/g, ' ');
    if (n.nodeType !== Node.ELEMENT_NODE) return '';
    const e = /** @type {HTMLElement} */ (n);
    const nom = e.tagName;
    if (IGNORES.has(nom)) return '';
    if (nom !== 'SLOT' && e.checkVisibility && !e.checkVisibility({ visibilityProperty: true })) {
      return getComputedStyle(e).display === 'contents' ? lireEnfants(e) : '';
    }
    if (nom === 'SLOT') {
      const places = /** @type {HTMLSlotElement} */ (n).assignedNodes();
      return places.length ? places.map(lireNoeud).join('') : lireEnfants(e);
    }
    if (/^H[1-6]$/.test(nom)) return '\n\n' + '#'.repeat(Number(nom[1])) + ' ' + net(lireEnfants(e)) + '\n';
    if (nom === 'BR') return '\n';
    if (nom === 'PRE') return '\n```\n' + (e.textContent ?? '') + '\n```\n';
    if (nom === 'IMG') {
      const alt = net(e.getAttribute('alt'));
      return alt ? ' [Image : ' + alt + '] ' : '';
    }
    if (nom === 'IFRAME') {
      let origine = 'même page';
      try {
        origine = new URL(/** @type {HTMLIFrameElement} */ (e).src).origin;
      } catch { /* cadre sans adresse */ }
      return '\n[Cadre intégré : ' + origine + ', contenu non lu]\n';
    }
    if (nom === 'INPUT' || nom === 'TEXTAREA') return champ(e);
    if (nom === 'SELECT') return ' [Liste « ' + nomChamp(e) + ' »] ';
    if (e.isContentEditable) return ' [Zone de saisie : ' + (net(e.textContent) ? 'remplie' : 'vide') + '] ';
    const texte = lireEnfants(e);
    if (nom === 'A') {
      const lien = /** @type {HTMLAnchorElement} */ (e).href;
      const t = net(texte);
      return t && /^https?:/.test(lien) ? ' [' + t + '](' + lien + ') ' : texte;
    }
    if (nom === 'BUTTON' || e.getAttribute('role') === 'button') {
      const t = net(texte) || net(e.getAttribute('aria-label')) || net(e.title);
      return t ? ' [Bouton : ' + t + '] ' : '';
    }
    if (nom === 'LI') return '\n- ' + texte.trim();
    if (nom === 'TD' || nom === 'TH') return texte.trim() + ' | ';
    return BLOCS.has(nom) ? '\n' + texte + '\n' : texte;
  };

  let texte = document.body ? lireNoeud(document.body) : '';
  texte = texte.replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (texte.length > MAX_TEXTE) {
    texte = texte.slice(0, MAX_TEXTE);
    tronque = true;
  }

  const [nav] = /** @type {PerformanceNavigationTiming[]} */ (performance.getEntriesByType('navigation'));
  const ms = (/** @type {number | undefined} */ v) => Math.max(0, Math.round(v ?? 0));
  const ressources = /** @type {PerformanceResourceTiming[]} */ (performance.getEntriesByType('resource'))
    .slice(-300)
    .map((r) => ({
      methode: '', adresse: r.name, genre: r.initiatorType,
      statut: /** @type {any} */ (r).responseStatus ?? 0, duree: ms(r.duration), taille: r.transferSize,
      erreur: '', cache: r.transferSize === 0 && r.decodedBodySize > 0,
      date: Math.round(performance.timeOrigin + r.startTime),
    }));

  const saisies = /** @type {NodeListOf<any>} */ (document.querySelectorAll('input, textarea'));
  const formulaireEnCours = [...saisies].some((c) =>
    ['checkbox', 'radio'].includes(c.type)
      ? c.checked !== c.defaultChecked
      : !['hidden', 'submit', 'button', 'search'].includes(c.type) && c.value !== c.defaultValue);

  return {
    adresse: location.href,
    titre: document.title,
    texte,
    tronque,
    formulaireEnCours,
    ressources,
    console: /** @type {any} */ (globalThis).__situlabConsole?.slice() ?? null,
    contexte: {
      langue: document.documentElement.lang || navigator.language,
      navigateur: navigator.userAgent,
      fenetre: { largeur: innerWidth, hauteur: innerHeight, ratio: devicePixelRatio },
      defilement: { position: Math.round(scrollY), hauteur: document.documentElement.scrollHeight },
      chargement: {
        reponse: ms(nav?.responseStart),
        document: ms(nav?.domContentLoadedEventEnd),
        complet: ms(nav?.loadEventEnd),
      },
    },
  };
}

/**
 * Marque les zones sensibles, floutées par la feuille FLOU ; renvoie leur nombre
 * et l'identité du document.
 * @param {{ source: string, drapeaux: string }[]} motifs
 * @param {string[]} originesRefusees
 */
export async function flouter(motifs, originesRefusees) {
  const expressions = motifs.map((m) => new RegExp(m.source, m.drapeaux.replace('g', '')));
  const sensible = (/** @type {string} */ t) => t.length > 5 && expressions.some((x) => x.test(t));
  /** @type {Set<Element>} */
  const zones = new Set(document.querySelectorAll(
    'input[type=password], [autocomplete^="cc-"], [autocomplete*="password"], [autocomplete="one-time-code"], [data-situlab-masque]',
  ));
  for (const c of /** @type {NodeListOf<any>} */ (document.querySelectorAll('input, textarea'))) {
    if (sensible(c.value ?? '')) zones.add(c);
  }
  for (const f of document.querySelectorAll('iframe')) {
    try {
      if (originesRefusees.includes(new URL(f.src).origin)) zones.add(f);
    } catch { /* cadre sans adresse */ }
  }
  const textes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = textes.nextNode(), i = 0; n && i < 40_000; n = textes.nextNode(), i++) {
    if (n.parentElement && sensible(n.nodeValue ?? '')) zones.add(n.parentElement);
  }
  for (const z of zones) z.setAttribute('data-situlab-flou', '');
  await new Promise((ok) => {
    setTimeout(ok, 160);
    requestAnimationFrame(() => requestAnimationFrame(ok));
  });
  return { zones: zones.size, document: performance.timeOrigin };
}

/** Posée avec l'origine USER : ni la page ni sa politique de sécurité ne peuvent l'écarter. */
export const FLOU = '[data-situlab-flou]{filter:blur(9px)!important;clip-path:inset(0)!important}';

export function retablir() {
  for (const z of document.querySelectorAll('[data-situlab-flou]')) z.removeAttribute('data-situlab-flou');
  return performance.timeOrigin;
}
