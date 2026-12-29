// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

import { courte } from '../../commun/adresse.js';
import { CONTENUS, LIAISONS, quand, restant } from '../../commun/phrases.js';
import { agir, suivreEtat } from '../commun/client.js';
import { h, icone, robot, teinteLiaison } from '../commun/composants.js';

/** @typedef {import('../commun/client.js').Etat} Etat */
/** @typedef {import('../../../../types/situlab').Regle} Regle */

const menu = /** @type {HTMLElement} */ (document.getElementById('menu'));
const contenu = /** @type {HTMLElement} */ (document.getElementById('contenu'));

const SECTIONS = /** @type {const} */ ({
  connexion: { nom: 'Connexion', icone: 'lien', cles: ['liaison', 'appairage', 'profil'], rendre: connexion },
  autorisations: { nom: 'Autorisations', icone: 'bouclier', cles: ['regles'], rendre: autorisations },
  activite: { nom: 'Activité', icone: 'horloge', cles: ['journal'], rendre: activite },
  apropos: { nom: 'À propos', icone: 'info', cles: [], rendre: apropos },
});

/** @type {Etat} */
let etat;
let epinglee = false;
let filtre = '';
let erreur = '';

const section = () => {
  const s = location.hash.slice(1);
  return /** @type {keyof typeof SECTIONS} */ (Object.hasOwn(SECTIONS, s) ? s : 'connexion');
};

/** @param {string} commande @param {any} [params] */
async function lancer(commande, params) {
  erreur = '';
  try {
    await agir(commande, params);
  } catch (e) {
    erreur = /** @type {Error} */ (e).message;
  }
  rendre();
}

function connexion() {
  const { code, codeAppairage, alerte, version } = etat.liaison;
  const appaire = etat.appairage !== null;
  const detecte = !['recherche', 'introuvable', 'fermee'].includes(code) || appaire;
  const jalons = [
    { nom: 'Détecter SituLab', aide: 'Sur ce poste, sans réglage.', fait: detecte },
    { nom: 'Appairer', aide: 'Même code des deux côtés, accord dans SituLab.', fait: appaire },
    { nom: 'Épingler l’icône', aide: 'Menu Extensions, puis la punaise à côté de SituLab.', fait: epinglee },
  ];
  const courant = jalons.findIndex((j) => !j.fait);
  const { nom, aide } = LIAISONS[code];

  const actions = {
    'a-appairer': h('button', { class: 'bouton principal', click: () => lancer('appairage.lancer') }, icone('lien'), 'Appairer ce navigateur'),
    introuvable: h('button', { class: 'bouton', click: () => lancer('liaison.reessayer') }, icone('recharger'), 'Réessayer'),
    fermee: h('button', { class: 'bouton', click: () => lancer('liaison.reessayer') }, icone('recharger'), 'Réessayer'),
  };

  return [
    h('h1', {}, 'Connexion à SituLab'),
    courant >= 0
      ? h('ol', { class: 'parcours' }, ...jalons.map((j, i) =>
        h('li', { class: 'jalon' + (j.fait ? ' fait' : i === courant ? ' courant' : '') },
          h('b', {}, h('i', {}, j.fait ? '✓' : String(i + 1)), j.nom), h('span', {}, j.aide))))
      : null,
    h('section', { class: 'carte', 'aria-live': 'polite' },
      h('div', { class: 'etat t-' + teinteLiaison(code) },
        h('div', { class: 'anneau' + (code === 'recherche' || code === 'appairage' ? ' cherche' : '') },
          icone(code === 'verrouillee' || code === 'interdite' ? 'cadenas' : 'lien', 24)),
        h('div', { class: 'texte' },
          h('h2', {}, nom, code === 'prete' && version ? ' à SituLab ' + version : ''),
          h('p', { class: 'doux' }, aide)),
        /** @type {Record<string, HTMLElement>} */ (actions)[code]),
      code === 'appairage'
        ? h('div', {},
          h('div', { class: 'code', role: 'img', 'aria-label': 'Code ' + codeAppairage }, ...[...codeAppairage].map((c) => h('span', {}, c))),
          h('p', { class: 'doux' }, 'SituLab affiche le même code. S’il diffère, refusez.'))
        : null,
      alerte || erreur ? h('p', { class: 'avis t-ambre', role: 'alert' }, alerte || erreur) : null),
    h('section', { class: 'carte' },
      h('h2', {}, 'Ce navigateur'),
      h('label', { class: 'champ' },
        h('span', { class: 'faible' }, 'Nom du profil, tel que SituLab l’affiche à la prochaine liaison'),
        h('input', {
          value: etat.profil?.nom ?? '', maxlength: 40, spellcheck: 'false',
          change: (/** @type {Event} */ e) => lancer('profil.nommer', { nom: /** @type {HTMLInputElement} */ (e.target).value }),
        }))),
    etat.appairage
      ? h('section', { class: 'carte' },
        h('div', { class: 'outils' },
          h('div', {}, h('h2', {}, 'Appairage'), h('p', { class: 'doux' }, 'Établi le ' + quand(etat.appairage.date, 0) + '. Vos autorisations sont conservées si vous le retirez.')),
          h('button', { class: 'bouton danger', click: () => lancer('appairage.rompre') }, 'Retirer l’appairage')))
      : null,
  ];
}

function autorisations() {
  const cherche = filtre.toLowerCase();
  const liste = etat.regles.filter((r) => (r.adresse + r.hote).toLowerCase().includes(cherche));
  return [
    h('h1', {}, 'Autorisations'),
    h('p', { class: 'doux' }, 'Un refus l’emporte toujours. Un domaine ne couvre pas ses sous-domaines.'),
    h('section', { class: 'carte' },
      etat.regles.length
        ? h('div', { class: 'outils' },
          h('input', {
            class: 'filtre', id: 'filtre', type: 'search', placeholder: 'Filtrer', 'aria-label': 'Filtrer les autorisations', value: filtre,
            input: (/** @type {Event} */ e) => ((filtre = /** @type {HTMLInputElement} */ (e.target).value), rendre()),
          }),
          h('button', { class: 'bouton danger', click: (/** @type {Event} */ e) => confirmer(/** @type {HTMLButtonElement} */ (e.currentTarget), () => lancer('regles.vider')) }, 'Tout retirer'))
        : null,
      liste.length
        ? h('ul', { class: 'liste' }, ...liste.map(ligneRegle))
        : h('p', { class: 'vide' }, etat.regles.length
          ? 'Aucune autorisation ne correspond.'
          : 'Aucune décision pour l’instant. Elles se prennent depuis l’icône SituLab, sur la page concernée.')),
  ];
}

/** @param {Regle} r */
function ligneRegle(r) {
  const refus = r.effet === 'refuser';
  const quoi = refus ? 'Refusé' : CONTENUS[r.contenu];
  const portee = r.portee === 'domaine' ? 'tout le domaine' : refus ? 'cette page et ce qu’elle contient' : 'cette page';
  return h('li', {},
    robot({ etat: refus ? 'refuse' : r.contenu, regle: r }),
    h('div', {},
      h('div', { class: 'nom' }, r.portee === 'domaine' ? r.origine : r.adresse),
      h('div', { class: 'doux' }, [quoi, portee, restant(r.expire)].join(', '))),
    h('button', { class: 'bouton danger', 'aria-label': 'Retirer la décision sur ' + r.hote, click: () => lancer('regle.retirer', { id: r.id }) }, 'Retirer'));
}

/** Deuxième clic exigé pour un geste sans retour. @param {HTMLButtonElement} bouton @param {() => void} action */
function confirmer(bouton, action) {
  if (bouton.dataset.arme) return action();
  bouton.dataset.arme = '1';
  bouton.textContent = 'Confirmer';
  setTimeout(() => {
    if (bouton.isConnected) rendre();
  }, 3000);
}

const TEINTES = { partage: 'bleu', lecture: 'vert', refus: 'rouge', regle: 'gris', liaison: 'ambre' };
const NOMS = { partage: 'Votre partage', lecture: 'Lecture', refus: 'Non transmis', regle: 'Votre décision', liaison: 'Liaison' };

function activite() {
  return [
    h('h1', {}, 'Activité'),
    h('p', { class: 'doux' }, 'Qui a vu quoi, et quand. Les 300 derniers faits, sans contenu ni paramètres d’adresse.'),
    h('section', { class: 'carte' },
      etat.journal.length
        ? h('ul', { class: 'liste' }, ...etat.journal.map((j) =>
          h('li', {},
            h('time', { datetime: new Date(j.date).toISOString() }, quand(j.date)),
            h('div', {},
              h('div', {}, h('strong', {}, j.agent && j.genre !== 'regle' ? j.agent : NOMS[j.genre]), j.adresse ? h('span', { class: 'mono doux' }, '  ' + courte(j.adresse)) : null),
              h('div', { class: 'doux' }, j.texte)),
            h('span', { class: 'temoin t-' + TEINTES[j.genre], title: NOMS[j.genre] }))))
        : h('p', { class: 'vide' }, 'Rien à montrer pour l’instant.')),
    etat.journal.length
      ? h('div', {}, h('button', { class: 'bouton', click: (/** @type {Event} */ e) => confirmer(/** @type {HTMLButtonElement} */ (e.currentTarget), () => lancer('journal.vider')) }, 'Effacer cet historique'))
      : null,
  ];
}

function apropos() {
  /** @param {'page' | 'domaine'} portee */
  const exemple = (portee) => /** @type {Regle} */ (/** @type {unknown} */ ({ portee }));
  /** @type {[HTMLElement, string][]} */
  const legende = [
    [robot({ etat: 'aucune', regle: null }), 'Aucune décision'],
    [robot({ etat: 'vue', regle: exemple('domaine') }), 'Vue seule'],
    [robot({ etat: 'diagnostic', regle: exemple('domaine') }), 'Vue et diagnostic'],
    [robot({ etat: 'aucune', regle: null }, true), 'Un agent attend votre réponse'],
    [robot({ etat: 'refuse', regle: exemple('domaine') }), 'Refusé'],
    [robot({ etat: 'vue', regle: exemple('page') }), 'Simple contour : cette page seulement'],
  ];
  return [
    h('h1', {}, 'À propos'),
    h('section', { class: 'carte' },
      h('h2', {}, 'Lire l’icône'),
      h('ul', { class: 'legende' }, ...legende.map(([r, t]) => h('li', {}, r, h('span', {}, t)))),
      h('p', { class: 'faible' }, 'Le badge donne le temps restant. L’icône bat pendant qu’un agent lit la page.')),
    h('section', { class: 'carte' },
      h('h2', {}, 'SituLab pour Chromium ' + chrome.runtime.getManifest().version),
      h('p', { class: 'doux' }, '© 2026 APCOM Solutions SA. Licence Apache 2.0.'),
      h('p', { class: 'doux' }, 'Aucune télémétrie, aucun service tiers. L’extension ne parle qu’au SituLab de ce poste.')),
  ];
}

function rendre() {
  const active = section();
  menu.replaceChildren(
    h('div', { class: 'marque' }, h('img', { src: '../../../icones/situlab-48.png', alt: '' }), 'SituLab'),
    ...Object.entries(SECTIONS).map(([cle, s]) =>
      h('a', { href: '#' + cle, 'aria-current': cle === active ? 'page' : null }, icone(s.icone, 18), s.nom)));
  const actif = document.activeElement;
  const curseur = actif?.id === 'filtre' ? /** @type {HTMLInputElement} */ (actif).selectionStart : null;
  contenu.replaceChildren(.../** @type {Node[]} */ (SECTIONS[active].rendre().filter(Boolean)));
  if (curseur !== null) {
    const champ = /** @type {HTMLInputElement | null} */ (document.getElementById('filtre'));
    champ?.focus();
    champ?.setSelectionRange(curseur, curseur);
  }
}

async function verifierEpingle() {
  const { isOnToolbar } = await chrome.action.getUserSettings();
  if (isOnToolbar !== epinglee) {
    epinglee = Boolean(isOnToolbar);
    rendre();
  }
}

addEventListener('hashchange', () => {
  erreur = '';
  rendre();
});
await suivreEtat((e, cles) => {
  etat = e;
  if (cles.some((c) => /** @type {readonly string[]} */ (SECTIONS[section()].cles).includes(c)) || !contenu.childElementCount) rendre();
});
await verifierEpingle();
chrome.action.onUserSettingsChanged?.addListener(() => void verifierEpingle());
