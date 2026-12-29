// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

import { analyser } from '../../commun/adresse.js';
import { DELAIS } from '../../commun/protocole.js';
import { CONTENUS } from '../../commun/phrases.js';
import { DUREES } from '../../commun/regles.js';
import { agir, suivreEtat } from '../commun/client.js';
import { h, robot, segments } from '../commun/composants.js';

/** Question posée à l'utilisateur. Les boutons restent inertes un instant, contre un clic réflexe. */

const GARDE = 700;
const racine = /** @type {HTMLElement} */ (document.getElementById('demande'));

/** @type {string | null} */
let affichee = null;
/** @type {number | undefined} */
let battement;

/** @param {import('../../../../types/situlab').DemandeEnAttente} d @param {number} autres */
function afficher(d, autres) {
  clearInterval(battement);
  affichee = d.id + d.adresse;
  /** @type {import('../../../../types/situlab').Choix} */
  const choix = { effet: 'autoriser', portee: 'page', contenu: d.contenu, duree: null, uneFois: true };
  const a = analyser(d.adresse);

  const repondre = (/** @type {Partial<typeof choix>} */ plus) => {
    for (const b of racine.querySelectorAll('button')) b.disabled = true;
    void agir('demande.repondre', { id: d.id, choix: { ...choix, ...plus } });
  };
  const durees = d.complet
    ? null
    : segments('duree', 'Durée', [{ valeur: 0, nom: 'Une fois' }, ...DUREES], 0, (v) => {
      choix.uneFois = v === 0;
      choix.duree = v === 0 ? null : v;
    });
  const contenus = d.contenu === 'diagnostic' && !d.complet
    ? segments('contenu', 'Ce que l’agent peut lire',
      [{ valeur: 'vue', nom: CONTENUS.vue }, { valeur: 'diagnostic', nom: CONTENUS.diagnostic }],
      choix.contenu, (v) => (choix.contenu = /** @type {'vue' | 'diagnostic'} */ (v)))
    : null;

  const jauge = h('i');
  const reste = h('span', { class: 'faible' });
  const boutons = [
    h('button', { class: 'bouton principal plein', disabled: true, click: () => repondre({}) }, 'Autoriser'),
    h('button', { class: 'bouton large', disabled: true, click: () => repondre({ effet: 'refuser', uneFois: true }) }, 'Refuser'),
    h('button', { class: 'bouton danger large', disabled: true, click: () => repondre({ effet: 'refuser', uneFois: false, duree: null }) }, 'Toujours refuser'),
  ];

  racine.replaceChildren(
    h('div', { class: 'tete' },
      robot({ etat: 'aucune', regle: null }, true),
      h('h1', {}, d.redirigee
        ? 'La page demandée à ' + d.agent.nom + ' mène ailleurs'
        : d.agent.nom + (d.ouverte ? ' veut relire une page ouverte' : ' veut ouvrir une page'))),
    h('section', { class: 'carte cible' },
      h('div', { class: 'adresse' }, a?.adresse ?? d.adresse),
      h('dl', {},
        h('dt', {}, 'Raison'), h('dd', {}, d.raison || 'Non précisée'),
        ...(d.agent.projet ? [h('dt', {}, 'Projet'), h('dd', {}, d.agent.projet)] : []),
        h('dt', {}, 'Contenu'),
        h('dd', {}, d.complet ? 'Diagnostic complet, contenu des échanges compris' : CONTENUS[d.contenu], d.image ? ', avec image' : '')),
      d.complet || d.image
        ? h('p', { class: 'faible' }, 'Chromium affichera sa barre de débogage pendant la lecture.')
        : null),
    h('section', { class: 'choix-multiples' },
      segments('portee', 'Portée',
        [{ valeur: 'page', nom: 'Cette page' }, { valeur: 'domaine', nom: 'Tout ' + (a?.hote ?? 'le domaine') }],
        'page', (v) => (choix.portee = /** @type {'page' | 'domaine'} */ (v))),
      contenus, durees),
    h('section', { class: 'reponses' }, boutons[0], h('div', { class: 'rangee' }, boutons[1], boutons[2])),
    h('div', { class: 'compte' }, jauge),
    h('div', { class: 'reste' }, reste,
      autres ? h('span', { class: 'faible' }, autres + (autres > 1 ? ' autres demandes' : ' autre demande')) : null));

  setTimeout(() => {
    for (const b of boutons) /** @type {HTMLButtonElement} */ (b).disabled = false;
  }, GARDE);
  const battre = () => {
    const ms = Math.max(0, d.echeance - Date.now());
    jauge.style.transform = 'scaleX(' + ms / DELAIS.demande + ')';
    reste.textContent = 'Sans réponse, la demande est refusée dans ' + Math.ceil(ms / 1000) + ' s.';
  };
  battre();
  battement = setInterval(battre, 250);
}

await suivreEtat((etat) => {
  const [tete, ...autres] = etat.demandes;
  if (!tete) {
    if (affichee) window.close();
    else racine.replaceChildren(h('p', { class: 'doux' }, 'Aucune demande en attente.'));
    return;
  }
  if (tete.id + tete.adresse !== affichee && tete.echeance) afficher(tete, autres.length);
});
