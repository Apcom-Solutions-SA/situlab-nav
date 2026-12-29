// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

import { analyser, courte } from '../commun/adresse.js';
import { CODES, DELAIS, ErreurSituLab, VERS_SITULAB, versErreur } from '../commun/protocole.js';
import { CONTENUS } from '../commun/phrases.js';
import { evaluer } from '../commun/regles.js';
import { suivre } from './activites.js';
import { ETAPES, composer, resumer } from './capture.js';
import { consigner } from './journal.js';
import * as liaison from './liaison.js';
import { lire } from './magasin.js';
import { recharger as rechargerSousReleve } from './onglets.js';

/** Partage décidé par l'utilisateur, pour la page affichée. */

const RECHARGEMENT = 'Rechargement';
const ENVOI = 'Envoi à SituLab';

/** @param {{ tabId: number, contenu: 'vue' | 'diagnostic', complet: boolean, recharger: boolean }} o */
export async function partager({ tabId, contenu, complet, recharger }) {
  const a = analyser((await chrome.tabs.get(tabId)).url);
  if (!a) throw new ErreurSituLab(CODES.ADRESSE, 'Cette page ne se partage pas.');
  if (evaluer(await lire('regles'), a.adresse).etat === 'refuse') {
    throw new ErreurSituLab(CODES.REFUSE, 'Vous avez refusé cette adresse. Levez le refus pour la partager.');
  }
  if (!liaison.estPrete()) throw new ErreurSituLab(CODES.INJOIGNABLE, 'SituLab n’est pas prêt à recevoir.');

  const suivi = await suivre(
    { genre: 'partage', titre: courte(a.adresse), adresse: a.adresse, tabId },
    [...(recharger ? [RECHARGEMENT] : []), ETAPES.LECTURE, ETAPES.IMAGE, ETAPES.DIAGNOSTIC, ETAPES.MASQUAGE, ENVOI],
  );
  try {
    if (recharger) {
      await suivi.etape(RECHARGEMENT);
      await rechargerSousReleve(tabId, a);
    }
    const paquet = await composer({
      tabId, contenu, complet, image: 'oui', origine: 'partage', agent: null, suivi,
      permise: async (adresse) => analyser(adresse)?.origine === a.origine &&
        evaluer(await lire('regles'), adresse).etat !== 'refuse',
    });
    await suivi.etape(ENVOI);
    if (!liaison.estPrete()) throw new ErreurSituLab(CODES.INJOIGNABLE, 'SituLab s’est fermé pendant la lecture. Rien n’a été transmis.');
    await liaison.demander(VERS_SITULAB.DEPOSER, paquet, DELAIS.depot);
    const bilan = resumer(paquet);
    await suivi.reussir('Déposé dans SituLab : ' + bilan, paquet.partiel !== '');
    await consigner({ genre: 'partage', adresse: a.adresse, texte: CONTENUS[contenu] + ' : ' + bilan });
  } catch (e) {
    await suivi.echouer(versErreur(e).message);
    throw e;
  }
}
