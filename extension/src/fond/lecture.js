// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

import { analyser, courte } from '../commun/adresse.js';
import { Masqueur } from '../commun/masquage.js';
import { CODES, ErreurSituLab, lireDemandePage, versErreur } from '../commun/protocole.js';
import { ajouter, couvre, creer, evaluer } from '../commun/regles.js';
import { CONTENUS } from '../commun/phrases.js';
import { suivre } from './activites.js';
import { ETAPES, composer, lirePage, resumer } from './capture.js';
import * as demandes from './demandes.js';
import { consigner } from './journal.js';
import { lire, modifier } from './magasin.js';
import { lireReseau, relacher } from './observateur.js';
import { liberer, ouvrir, recharger } from './onglets.js';
import { pulser } from './pastille.js';

/** Réponse aux agents : autorisation, ouverture, lecture. */

/** @typedef {import('../../../types/situlab').DemandePage} DemandePage */

const AUTORISATION = 'Votre accord';
const OUVERTURE = 'Ouverture dans le groupe Agent';

/**
 * Accord valable pour une seule demande, ou décision enregistrée.
 * @param {DemandePage} d
 */
function autorisations(d) {
  /** @type {import('../../../types/situlab').Regle | null} */
  let uneFois = null;

  /** @param {string} adresse */
  const decision = async (adresse) => {
    const enregistree = evaluer(await lire('regles'), adresse);
    if (enregistree.etat === 'refuse') return enregistree;
    if (uneFois && evaluer([uneFois], adresse).regle) return { etat: uneFois.contenu, regle: uneFois };
    return enregistree;
  };

  /**
   * Contenu permis pour l'adresse, après question à l'utilisateur si besoin.
   * @param {string} adresse
   * @param {boolean} redirigee
   * @returns {Promise<'vue' | 'diagnostic'>}
   */
  const obtenir = async (adresse, redirigee) => {
    const actuelle = await decision(adresse);
    if (actuelle.etat === 'refuse') throw new ErreurSituLab(CODES.REFUSE, 'L’utilisateur refuse l’accès à cette adresse.');
    const dejaVu = uneFois !== null && actuelle.regle === uneFois;
    if (dejaVu || (!d.complet && couvre(actuelle, d.contenu))) {
      return actuelle.etat === 'diagnostic' && d.contenu === 'diagnostic' ? 'diagnostic' : 'vue';
    }
    const choix = await demandes.poser({
      id: d.id, adresse, agent: d.agent, raison: d.raison, contenu: d.contenu,
      image: d.image === 'oui', complet: d.complet, redirigee, ouverte: d.onglet !== null,
    });
    const regle = creer({ adresse, ...choix });
    if (!regle) throw new ErreurSituLab(CODES.ADRESSE, 'Adresse non partageable.');
    if (choix.uneFois) uneFois = regle;
    else await modifier('regles', (l) => ajouter(l, regle));
    if (choix.effet === 'refuser') throw new ErreurSituLab(CODES.REFUSE, 'L’utilisateur a refusé.');
    if (d.complet) uneFois = regle;
    return couvre({ etat: choix.contenu, regle }, d.contenu) ? d.contenu : choix.contenu;
  };

  /** @param {string} adresse @param {import('../../../types/situlab').Contenu} contenu */
  const permise = async (adresse, contenu) => couvre(await decision(adresse), contenu);
  return { obtenir, permise };
}

/** @param {any} params */
export async function obtenirPage(params) {
  const d = lireDemandePage(params);
  const { obtenir, permise } = autorisations(d);
  const a = analyser(d.onglet === null ? d.adresse : (await chrome.tabs.get(d.onglet).catch(() => null))?.url);
  // Un onglet non partagé et un onglet absent donnent la même réponse, et rien n'est consigné.
  if (d.onglet !== null && !(a && (await permise(a.adresse, 'vue')))) {
    throw new ErreurSituLab(CODES.REFUSE, 'Cet onglet n’est pas partagé.');
  }
  if (!a) throw new ErreurSituLab(CODES.ADRESSE, 'Seules les adresses http et https se partagent.');

  const suivi = await suivre(
    { genre: 'lecture', titre: courte(a.adresse), adresse: a.adresse, agent: d.agent.nom, tabId: d.onglet },
    [AUTORISATION, OUVERTURE, ETAPES.LECTURE, ETAPES.IMAGE, ETAPES.DIAGNOSTIC, ETAPES.MASQUAGE],
  );
  let adresse = a.adresse;
  /** @type {number | null} */
  let reserve = null;
  try {
    await suivi.etape(AUTORISATION);
    let contenu = await obtenir(adresse, false);

    let tabId = d.onglet;
    if (tabId === null) {
      await suivi.etape(OUVERTURE);
      tabId = reserve = await ouvrir(adresse, contenu === 'diagnostic');
      const arrivee = analyser((await chrome.tabs.get(tabId)).url);
      if (!arrivee) throw new ErreurSituLab(CODES.CHARGEMENT, 'La page n’a pas pu être chargée.');
      if (arrivee.adresse !== adresse) {
        await suivi.etape(AUTORISATION);
        contenu = await obtenir(arrivee.adresse, true);
        adresse = arrivee.adresse;
        // Accord donné après l'arrivée : rien n'a été relevé jusque-là.
        if (contenu === 'diagnostic' && !d.complet && !(await lireReseau(tabId))) await recharger(tabId, arrivee);
      }
    } else {
      await suivi.passer(OUVERTURE, 'Onglet déjà ouvert');
      if (d.complet && (await lirePage(tabId)).formulaireEnCours) {
        throw new ErreurSituLab(CODES.SAISIE, 'Un formulaire est en cours de saisie : la page n’est pas rechargée.');
      }
    }

    pulser(tabId);
    const paquet = await composer({
      tabId, contenu, image: d.image, complet: d.complet && contenu === 'diagnostic',
      origine: 'agent', agent: d.agent, suivi, permise,
    });
    const bilan = resumer(paquet);
    await suivi.reussir('Transmis à ' + d.agent.nom + ' : ' + bilan, paquet.partiel !== '');
    await consigner({ genre: 'lecture', adresse, agent: d.agent.nom, texte: CONTENUS[contenu] + ' : ' + bilan });
    return paquet;
  } catch (e) {
    const { message } = versErreur(e);
    await suivi.echouer(message);
    await consigner({ genre: 'refus', adresse, agent: d.agent.nom, texte: message });
    throw e;
  } finally {
    if (reserve !== null) {
      await relacher(reserve);
      liberer(reserve);
    }
  }
}

/** Onglets que l'agent peut déjà lire. Les autres ne sont pas mentionnés. */
export async function listerOnglets() {
  const regles = await lire('regles');
  const m = new Masqueur();
  return (await chrome.tabs.query({}))
    .map((o) => ({ o, d: evaluer(regles, o.url) }))
    .filter(({ d }) => couvre(d, 'vue'))
    .map(({ o, d }) => ({
      onglet: o.id, adresse: m.adresse(o.url ?? ''), titre: m.texte(o.title ?? ''), contenu: d.etat, affiche: o.active,
    }));
}
