// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA


import assert from 'node:assert/strict';
import test from 'node:test';
import { ErreurSituLab, lireDemandePage, lireEnveloppe, versErreur } from '../../extension/src/commun/protocole.js';
import { phraseDecision, restantCourt } from '../../extension/src/commun/phrases.js';
import { creer, evaluer } from '../../extension/src/commun/regles.js';

test('une enveloppe d’une autre version est ignorée', () => {
  assert.equal(lireEnveloppe({ v: 2, id: 'a', methode: 'x' }), null);
  assert.equal(lireEnveloppe(null), null);
  assert.equal(lireEnveloppe({ v: 1, methode: 'x' }), null);
  assert.equal(lireEnveloppe({ v: 1, id: 'a', methode: 'x' }).genre, 'requete');
  assert.equal(lireEnveloppe({ v: 1, id: 'a', ok: false }).genre, 'reponse');
  assert.equal(lireEnveloppe({ v: 1, evenement: 'etat' }).genre, 'evenement');
});

test('une demande est bornée et ramenée au moins permissif', () => {
  const d = lireDemandePage({ demande: '1', adresse: 'https://a.ch', agent: { nom: 'x'.repeat(500) }, raison: 'a\n\nb', image: 'bidon' });
  assert.equal(d.agent.nom.length, 60);
  assert.equal(d.raison, 'a b');
  assert.deepEqual([d.contenu, d.image, d.complet], ['vue', 'auto', false]);
  assert.equal(lireDemandePage({ demande: '1', onglet: 3, complet: true }).contenu, 'diagnostic');
});

test('une demande sans cible ou à deux cibles est rejetée', () => {
  for (const p of [{}, { demande: '1' }, { demande: '1', adresse: 'https://a.ch', onglet: 2 }]) {
    assert.throws(() => lireDemandePage(p), { code: 'parametres-invalides' });
  }
});

test('les erreurs gardent leur code', () => {
  assert.deepEqual(versErreur(new ErreurSituLab('refuse', 'Non')), { code: 'refuse', message: 'Non' });
  assert.equal(versErreur(new Error('x')).code, 'interne');
});

test('les phrases disent le droit, la portée et le temps', () => {
  const T = Date.now();
  const r = creer({ adresse: 'https://git.exemple.ch/x', portee: 'domaine', effet: 'autoriser', contenu: 'diagnostic', duree: 42 * 60_000 }, T);
  assert.match(phraseDecision(evaluer([r], 'https://git.exemple.ch/')), /^Vue et diagnostic sur tout git\.exemple\.ch, encore 4[23]\u00a0min\.$/);
  assert.equal(restantCourt(T + 42 * 60_000, T), '42m');
  assert.equal(restantCourt(T + 8 * 3_600_000, T), '8h');
  assert.equal(restantCourt(null), '');
});
