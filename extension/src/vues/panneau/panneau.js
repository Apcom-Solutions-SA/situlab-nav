// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

import { analyser } from '../../commun/adresse.js';
import { CONTENUS, LIAISONS, phraseDecision, quand } from '../../commun/phrases.js';
import { DUREES, evaluer } from '../../commun/regles.js';
import { agir, suivreEtat } from '../commun/client.js';
import { etapes, h, icone, interrupteur, remplacer, robot, segments, teinteLiaison } from '../commun/composants.js';

/** @typedef {import('../commun/client.js').Etat} Etat */

const zone = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const PORTEES = /** @type {const} */ ([{ valeur: 'page', nom: 'Cette page' }, { valeur: 'domaine', nom: 'Tout le domaine' }]);
const NIVEAUX = /** @type {const} */ ([{ valeur: 'vue', nom: CONTENUS.vue }, { valeur: 'diagnostic', nom: CONTENUS.diagnostic }]);

/** L'essai de bout en bout ouvre cette vue dans un onglet et désigne la page visée. */
const vise = Number(new URLSearchParams(location.search).get('onglet'));
const onglet = vise
  ? await chrome.tabs.get(vise)
  : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
const tabId = onglet?.id ?? -1;
const adresse = analyser(onglet?.url);

/** Choix en cours, conservés entre deux rafraîchissements. */
const saisie = {
  portee: /** @type {'page' | 'domaine'} */ ('domaine'),
  contenu: /** @type {'vue' | 'diagnostic'} */ ('vue'),
  duree: /** @type {number | null} */ (DUREES[0].valeur),
  modifier: false,
  partage: /** @type {'vue' | 'diagnostic'} */ ('diagnostic'),
  complet: false,
  erreurSite: '',
  erreurPartage: '',
  formulaire: false,
};
/** @type {Etat} */
let etat;

/** @param {'erreurSite' | 'erreurPartage'} ou @param {string} commande @param {any} params */
async function lancer(ou, commande, params) {
  saisie[ou] = '';
  try {
    await agir(commande, params);
  } catch (e) {
    saisie[ou] = /** @type {Error} */ (e).message;
  }
  rendre(['regles', 'activites']);
}

function rendreEntete() {
  const { code, version } = etat.liaison;
  const nom = LIAISONS[code].nom;
  remplacer(zone('entete'),
    h('img', { src: '../../../icones/situlab-48.png', alt: '' }),
    h('strong', {}, 'SituLab'),
    h('span', { class: 'temoin t-' + teinteLiaison(code) + (etat.activites.some((a) => a.etat === 'encours') ? ' actif' : '') },
      nom, code === 'prete' && version ? ' · ' + version : ''),
  );
}

function rendreAlerte() {
  const { code, alerte } = etat.liaison;
  const enAttente = etat.demandes.length;
  /** @type {HTMLElement[]} */
  const blocs = [];
  if (enAttente) {
    blocs.push(h('div', { class: 'avis t-ambre' },
      h('strong', {}, enAttente > 1 ? enAttente + ' demandes d’agents attendent' : 'Un agent attend votre réponse'),
      h('span', { class: 'doux' }, 'La question est posée dans une fenêtre SituLab.')));
  }
  if (code !== 'prete') {
    const action = code === 'a-appairer' || code === 'appairage'
      ? h('button', { class: 'bouton principal', click: () => ouvrirReglages('connexion') }, icone('lien'), 'Appairer')
      : code === 'introuvable' || code === 'fermee'
        ? h('button', { class: 'bouton', click: () => agir('liaison.reessayer').catch(() => {}) }, icone('recharger'), 'Réessayer')
        : null;
    blocs.push(h('div', { class: 'avis t-' + teinteLiaison(code) },
      h('strong', {}, LIAISONS[code].nom), h('span', { class: 'doux' }, alerte || LIAISONS[code].aide), action));
  }
  remplacer(zone('alerte'), ...blocs);
}

/** Reprend la décision en place comme point de départ. @param {import('../../../../types/situlab').Regle} regle */
function modifier(regle) {
  Object.assign(saisie, { modifier: true, portee: regle.portee, contenu: regle.contenu });
  rendreSite();
}

function rendreSite() {
  if (!adresse) {
    remplacer(zone('site'), h('div', { class: 'carte' },
      h('p', { class: 'doux' }, 'Cette page est interne au navigateur. Elle ne se partage pas.')));
    return;
  }
  const d = evaluer(etat.regles, adresse.adresse);
  const attente = etat.demandes.some((x) => analyser(x.adresse)?.origine === adresse.origine);
  const projet = etat.projets[adresse.origine];
  const { regle } = d;
  const carte = h('div', { class: 'carte' },
    h('div', { class: 'identite' },
      robot(d, attente),
      h('div', {},
        h('div', { class: 'hote' }, adresse.hote),
        h('p', {}, phraseDecision(d)),
        projet ? h('div', { class: 'projet' }, icone('dossier', 14), [projet.depot, projet.spoke].filter(Boolean).join(' · ')) : null)));

  if (regle && !saisie.modifier) {
    carte.append(h('div', { class: 'formulaire' }, h('div', { class: 'rangee' },
      h('button', { class: 'bouton danger large', click: () => lancer('erreurSite', 'regle.retirer', { id: regle.id }) },
        icone('fermer'), d.etat === 'refuse' ? 'Lever le refus' : 'Couper l’accès'),
      h('button', { class: 'bouton', click: () => modifier(regle) }, 'Modifier'))));
  } else {
    const poser = (/** @type {'autoriser' | 'refuser'} */ effet) => {
      saisie.modifier = false;
      const { portee, contenu } = saisie;
      return lancer('erreurSite', 'regle.poser', {
        adresse: adresse.adresse, portee, effet, contenu, duree: effet === 'refuser' ? null : saisie.duree,
      });
    };
    carte.append(h('div', { class: 'formulaire' },
      segments('portee', 'Portée', [...PORTEES], saisie.portee, (v) => (saisie.portee = v)),
      segments('contenu', 'Ce que l’agent peut lire', [...NIVEAUX], saisie.contenu, (v) => (saisie.contenu = v)),
      segments('duree', 'Durée', [...DUREES], saisie.duree, (v) => (saisie.duree = v)),
      h('div', { class: 'rangee' },
        h('button', { class: 'bouton danger', click: () => poser('refuser') }, 'Toujours refuser'),
        h('button', { class: 'bouton principal large', click: () => poser('autoriser') }, 'Autoriser'))));
  }
  if (saisie.erreurSite) carte.append(h('p', { class: 'erreur', role: 'alert' }, saisie.erreurSite));
  remplacer(zone('site'), carte);
}

function rendrePartage() {
  if (!adresse) return;
  const refusee = evaluer(etat.regles, adresse.adresse).etat === 'refuse';
  const occupe = etat.activites.some((a) => a.etat === 'encours' && a.genre === 'partage');
  const pret = etat.liaison.code === 'prete' && !refusee && !occupe;
  remplacer(zone('partage'), h('div', { class: 'carte' },
    h('h2', {}, 'Partager maintenant'),
    segments('partage', 'Contenu', [...NIVEAUX], saisie.partage, (v) => ((saisie.partage = v), rendrePartage())),
    h('div', { class: 'options' },
      saisie.partage === 'diagnostic'
        ? interrupteur('Diagnostic complet', saisie.complet, (v) => (saisie.complet = v),
          'Recharge la page et affiche la barre de débogage.')
        : null),
    h('button', { class: 'bouton principal plein', disabled: !pret, click: () => partager(false) },
      icone('envoi'), occupe ? 'Partage en cours' : 'Partager cette page'),
    refusee ? h('p', { class: 'faible' }, 'Vous avez refusé cette adresse.') : null,
    saisie.erreurPartage ? h('p', { class: 'erreur', role: 'alert' }, saisie.erreurPartage) : null));
}

/** @param {boolean} recharger */
async function partager(recharger) {
  const complet = saisie.partage === 'diagnostic' && saisie.complet;
  if ((recharger || complet) && !saisie.formulaire) {
    saisie.formulaire = await agir('page.saisie', { tabId }).catch(() => false);
    if (saisie.formulaire) {
      saisie.erreurPartage = 'Un formulaire est en cours de saisie. Recharger l’effacerait : cliquez encore pour confirmer.';
      rendrePartage();
      return;
    }
  }
  saisie.formulaire = false;
  await lancer('erreurPartage', 'partager', { tabId, contenu: saisie.partage, complet, recharger });
}

function rendreActivite() {
  const a = etat.activites.find((x) => x.tabId === tabId || x.etat === 'encours');
  if (!a) {
    remplacer(zone('activite'));
    return;
  }
  const teinte = { encours: 'bleu', reussie: 'vert', echec: 'rouge' }[a.etat];
  const partielle = a.partiel && a.genre === 'partage' && a.tabId === tabId;
  remplacer(zone('activite'), h('div', { class: 'carte travail' },
    h('div', { class: 'rangee' },
      h('span', { class: 'temoin t-' + teinte + (a.etat === 'encours' ? ' actif' : '') }),
      h('span', { class: 'titre' }, a.genre === 'partage' ? 'Votre partage' : a.agent + ' lit ' + a.titre),
      h('span', { class: 'faible' }, quand(a.debut))),
    etapes(a.etapes),
    a.bilan ? h('p', { class: 'bilan doux' }, a.bilan) : null,
    partielle
      ? h('div', { class: 'avis t-ambre' },
        h('span', {}, 'Diagnostic partiel : la page était ouverte avant le relevé.'),
        h('button', { class: 'bouton', click: () => partager(true) }, icone('recharger'), 'Recharger et capturer'))
      : null));
}

/** @param {string} onglet */
const ouvrirReglages = (onglet) => {
  void chrome.tabs.create({ url: chrome.runtime.getURL('src/vues/reglages/reglages.html#' + onglet) });
};

function rendrePied() {
  const n = etat.regles.length;
  remplacer(zone('pied'),
    h('button', { class: 'bouton discret', click: () => ouvrirReglages('autorisations') }, icone('bouclier'), 'Autorisations', n ? ' (' + n + ')' : ''),
    h('button', { class: 'bouton discret', click: () => ouvrirReglages('activite') }, icone('horloge'), 'Activité'),
    h('button', { class: 'bouton discret', click: () => ouvrirReglages('connexion') }, icone('reglages'), 'Connexion'));
}

/** @param {string[]} cles */
function rendre(cles) {
  const touche = (/** @type {string[]} */ ...noms) => noms.some((n) => cles.includes(n));
  if (touche('liaison', 'activites')) rendreEntete();
  if (touche('liaison', 'demandes')) rendreAlerte();
  if (touche('regles', 'demandes', 'projets')) rendreSite();
  if (touche('regles', 'liaison', 'activites')) rendrePartage();
  if (touche('activites')) rendreActivite();
  if (touche('regles')) rendrePied();
}

const { regles } = await suivreEtat((e, cles) => {
  etat = e;
  rendre(cles);
});
if (adresse && ['vue', 'diagnostic'].includes(evaluer(regles, adresse.adresse).etat)) {
  void agir('projet.resoudre', { adresse: adresse.adresse }).catch(() => {});
}
