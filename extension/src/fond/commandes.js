// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

import { analyser } from '../commun/adresse.js';
import { CODES, ErreurSituLab, VERS_SITULAB, versErreur } from '../commun/protocole.js';
import { CONTENUS, restant } from '../commun/phrases.js';
import { ajouter, creer } from '../commun/regles.js';
import * as demandes from './demandes.js';
import { consigner } from './journal.js';
import * as liaison from './liaison.js';
import { ecrire, lire, modifier } from './magasin.js';
import { lirePage } from './capture.js';
import { partager } from './partage.js';

/** Actions des vues de l'extension. Ni une page web ni un agent ne peut les appeler. */

/** @type {Record<string, (p: any) => Promise<any>>} */
const COMMANDES = {
  'regle.poser': async (p) => {
    const regle = creer(p);
    if (!regle) throw new ErreurSituLab(CODES.ADRESSE, 'Seules les adresses http et https se partagent.');
    await modifier('regles', (l) => ajouter(l, regle));
    const texte = regle.effet === 'refuser' ? 'Accès refusé' : CONTENUS[regle.contenu] + ', ' + restant(regle.expire, regle.cree, 'pour');
    await consigner({ genre: 'regle', adresse: regle.adresse, texte });
  },
  'regle.retirer': async ({ id }) => {
    const avant = (await lire('regles')).find((/** @type {any} */ r) => r.id === id);
    await modifier('regles', (l) => l.filter((/** @type {any} */ r) => r.id !== id));
    if (avant) await consigner({ genre: 'regle', adresse: avant.adresse, texte: 'Décision retirée' });
  },
  'regles.vider': async () => {
    await ecrire('regles', []);
    await consigner({ genre: 'regle', texte: 'Toutes les décisions ont été retirées' });
  },
  partager,
  'page.saisie': async ({ tabId }) => (await lirePage(tabId)).formulaireEnCours,
  'demande.repondre': async ({ id, choix }) => demandes.repondre(id, choix),
  'liaison.reessayer': () => liaison.reessayer(),
  'appairage.lancer': async () => {
    await liaison.appairer();
    await consigner({ genre: 'liaison', texte: 'Navigateur appairé' });
  },
  'appairage.rompre': async () => {
    await liaison.oublier();
    await consigner({ genre: 'liaison', texte: 'Appairage retiré depuis le navigateur' });
  },
  'profil.nommer': async ({ nom }) => {
    const propre = String(nom).trim().slice(0, 40);
    if (propre) await modifier('profil', (p) => ({ ...p, nom: propre }));
  },
  'projet.resoudre': async ({ adresse }) => {
    const a = analyser(adresse);
    if (!a || !liaison.estPrete()) return null;
    const connus = await lire('projets');
    if (a.origine in connus) return connus[a.origine];
    const r = await liaison.demander(VERS_SITULAB.PROJET, { origine: a.origine });
    const projet = r?.depot ? { depot: String(r.depot), spoke: String(r.spoke ?? '') } : null;
    await modifier('projets', (c) => ({ ...c, [a.origine]: projet }));
    return projet;
  },
  'journal.vider': () => ecrire('journal', []),
};

export function ecouter() {
  const racine = chrome.runtime.getURL('');
  chrome.runtime.onMessage.addListener((message, emetteur, repondre) => {
    if (emetteur.id !== chrome.runtime.id || !emetteur.url?.startsWith(racine)) return false;
    const commande = Object.hasOwn(COMMANDES, message?.commande) ? COMMANDES[message.commande] : null;
    if (!commande) return false;
    commande(message.params ?? {}).then(
      (resultat) => repondre({ ok: true, resultat }),
      (e) => repondre({ ok: false, erreur: versErreur(e) }),
    );
    return true;
  });
}
