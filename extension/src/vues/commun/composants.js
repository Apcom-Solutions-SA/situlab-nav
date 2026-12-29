// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

/** Construction du DOM. Tout texte passe par textContent : aucune page ne peut injecter de balise. */

/**
 * @param {string} balise
 * @param {Record<string, any>} [attributs] les fonctions deviennent des écouteurs
 * @param {...(Node | string | null | undefined | false)} enfants
 * @returns {HTMLElement}
 */
export function h(balise, attributs = {}, ...enfants) {
  const e = document.createElement(balise);
  for (const [nom, valeur] of Object.entries(attributs)) {
    if (valeur === null || valeur === undefined || valeur === false) continue;
    if (typeof valeur === 'function') e.addEventListener(nom, valeur);
    else if (nom === 'checked' || nom === 'value' || nom === 'disabled') /** @type {any} */ (e)[nom] = valeur;
    else e.setAttribute(nom, valeur === true ? '' : String(valeur));
  }
  e.append(...enfants.filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}

/**
 * Remplace le contenu d'une zone sans faire perdre sa place à qui navigue au clavier.
 * @param {HTMLElement} zone @param {...HTMLElement} enfants
 */
export function remplacer(zone, ...enfants) {
  const repere = (/** @type {Element} */ e) =>
    e instanceof HTMLInputElement ? 'champ ' + (e.name || e.type) : e.tagName + ' ' + e.textContent;
  const actif = document.activeElement;
  const cherche = actif && zone.contains(actif) ? repere(actif) : null;
  zone.replaceChildren(...enfants);
  if (!cherche) return;
  const pareils = /** @type {HTMLElement[]} */ ([...zone.querySelectorAll('button, input')]).filter((e) => repere(e) === cherche);
  (pareils.find((e) => e instanceof HTMLInputElement && e.checked) ?? pareils[0])?.focus();
}

const TRACES = {
  robot: 'M12 3.4V7M12 2.4v.01M7.5 7h9A3.5 3.5 0 0 1 20 10.5v5A3.5 3.5 0 0 1 16.5 19h-9A3.5 3.5 0 0 1 4 15.5v-5A3.5 3.5 0 0 1 7.5 7zM9 12.2v1.6M15 12.2v1.6M2 11.8v2.6M22 11.8v2.6',
  cadenas: 'M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z',
  envoi: 'M4 12l16-8-6 16-3-7z',
  recharger: 'M20 11a8 8 0 1 0-.6 4M20 5v6h-6',
  fermer: 'M6 6l12 12M18 6L6 18',
  reglages: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4.5v5M8 14.5v5',
  lien: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1',
  bouclier: 'M12 3l7 3v5.5c0 4.5-3 7.7-7 9.5-4-1.8-7-5-7-9.5V6z',
  horloge: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7.5V12l3 2',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 11v5M12 7.8v.1',
  dossier: 'M3.5 6.5h6l2 2.5h9v9.5h-17z',
};

/** @param {keyof typeof TRACES} nom @param {number} [taille] */
export function icone(nom, taille = 16) {
  const NS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({
    viewBox: '0 0 24 24', width: taille, height: taille, fill: 'none', stroke: 'currentColor',
    'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
  })) s.setAttribute(k, String(v));
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', TRACES[nom]);
  s.append(p);
  return s;
}

/**
 * Choix exclusif présenté en segments.
 * @template T
 * @param {string} nom
 * @param {string} legende
 * @param {{ valeur: T, nom: string }[]} options
 * @param {T} actuelle
 * @param {(v: T) => void} change
 */
export function segments(nom, legende, options, actuelle, change) {
  return h('fieldset', { class: 'segments' },
    h('legend', {}, legende),
    h('div', { class: 'choix' }, ...options.map((o) =>
      h('label', {},
        h('input', { type: 'radio', name: nom, checked: o.valeur === actuelle, change: () => change(o.valeur) }),
        h('span', {}, o.nom)))));
}

/** @param {string} texte @param {boolean} actif @param {(v: boolean) => void} change @param {string} [aide] */
export function interrupteur(texte, actif, change, aide = '') {
  return h('label', { class: 'interrupteur' },
    h('input', {
      type: 'checkbox', role: 'switch', checked: actif,
      change: (/** @type {Event} */ e) => change(/** @type {HTMLInputElement} */ (e.target).checked),
    }),
    h('span', {}, texte, aide ? h('span', { class: 'faible' }, aide) : null));
}

const NOMS_ETATS = { attente: 'à venir', encours: 'en cours', faite: 'terminée', passee: 'sans objet', echec: 'en échec' };

/** @param {import('../../../../types/situlab').Etape[]} liste */
export const etapes = (liste) =>
  h('ol', { class: 'etapes' }, ...liste.map((e) =>
    h('li', { class: e.etat, 'aria-label': e.nom + ', ' + NOMS_ETATS[e.etat] },
      h('span', { class: 'point' }),
      h('span', {}, e.nom, e.detail ? h('small', {}, e.detail) : null))));

/** @param {import('../../../../types/situlab').Decision} d @param {boolean} attente */
export function robot(d, attente = false) {
  const teinte = attente ? 'ambre' : { aucune: 'gris', vue: 'bleu', diagnostic: 'vert', refuse: 'rouge' }[d.etat];
  const forme = !d.regle ? 'nue' : d.regle.portee === 'domaine' ? 'pleine' : 'contour';
  return h('div', { class: 'robot t-' + teinte + ' ' + forme }, icone('robot', 28));
}

/** Teinte d'un état de liaison. @param {string} code */
export const teinteLiaison = (code) =>
  ({ prete: 'vert', verrouillee: 'ambre', 'a-appairer': 'bleu', appairage: 'bleu', recherche: 'gris' })[code] ?? 'rouge';
