// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA


import assert from 'node:assert/strict';
import test from 'node:test';
import { analyser, courte } from '../../extension/src/commun/adresse.js';
import { ajouter, couvre, creer, evaluer, motifsDiagnostic, prochaineEcheance, purger } from '../../extension/src/commun/regles.js';

const T = 1_800_000_000_000;
const regle = (adresse, plus = {}) =>
  creer({ adresse, portee: 'domaine', effet: 'autoriser', contenu: 'vue', duree: null, ...plus }, T);
const etat = (regles, adresse, t = T) => evaluer(regles, adresse, t).etat;

test('sans décision, rien n’est permis', () => {
  assert.equal(etat([], 'https://a.ch/'), 'aucune');
  assert.equal(couvre(evaluer([], 'https://a.ch/'), 'vue'), false);
});

test('seuls http et https se partagent', () => {
  for (const u of ['chrome://settings', 'file:///c:/x', 'chrome-extension://a/b', 'about:blank', 'data:text/html,x', '', null]) {
    assert.equal(analyser(u), null);
  }
});

test('l’adresse perd identifiants et ancre', () => {
  assert.equal(analyser('https://u:p@a.ch/x?y=1#z').adresse, 'https://a.ch/x?y=1');
  assert.equal(courte('https://a.ch/x?jeton=1'), 'a.ch/x');
});

test('un domaine ne couvre ni sous-domaine, ni autre port, ni autre protocole', () => {
  const r = [regle('https://apcom.ch/x')];
  assert.equal(etat(r, 'https://apcom.ch/autre'), 'vue');
  for (const u of ['https://lab.apcom.ch/', 'https://apcom.ch:8443/', 'http://apcom.ch/', 'https://apcom.ch.pirate.io/']) {
    assert.equal(etat(r, u), 'aucune', u);
  }
});

test('autoriser une page vise cette adresse, paramètres compris', () => {
  const r = [regle('https://a.ch/client?id=1', { portee: 'page' })];
  assert.equal(etat(r, 'https://a.ch/client?id=1#bas'), 'vue');
  assert.equal(etat(r, 'https://a.ch/client?id=2'), 'aucune');
  assert.equal(etat(r, 'https://a.ch/client'), 'aucune');
});

test('refuser une page couvre ce qui se trouve dessous, pas ses voisines', () => {
  const r = [regle('https://a.ch/admin/', { portee: 'page', effet: 'refuser' })];
  for (const u of ['/admin', '/admin/', '/admin/clients', '/admin?x=1']) assert.equal(etat(r, 'https://a.ch' + u), 'refuse', u);
  assert.equal(etat(r, 'https://a.ch/administration'), 'aucune');
});

test('le refus l’emporte, quel que soit l’ordre', () => {
  const oui = regle('https://a.ch/', { contenu: 'diagnostic' });
  const non = regle('https://a.ch/admin', { portee: 'page', effet: 'refuser' });
  for (const l of [[oui, non], [non, oui]]) {
    assert.equal(etat(l, 'https://a.ch/admin/x'), 'refuse');
    assert.equal(etat(l, 'https://a.ch/accueil'), 'diagnostic');
  }
});

test('refuser un domaine l’emporte sur une page autorisée', () => {
  const l = [regle('https://a.ch/p', { portee: 'page' }), regle('https://a.ch/', { effet: 'refuser' })];
  assert.equal(etat(l, 'https://a.ch/p'), 'refuse');
});

test('une décision expirée ne compte plus', () => {
  const l = [regle('https://a.ch/', { duree: 1000 })];
  assert.equal(etat(l, 'https://a.ch/', T + 999), 'vue');
  assert.equal(etat(l, 'https://a.ch/', T + 1000), 'aucune');
  assert.equal(purger(l, T + 1000).length, 0);
  assert.equal(prochaineEcheance(l), T + 1000);
  assert.equal(prochaineEcheance([regle('https://a.ch/')]), null);
});

test('une nouvelle décision remplace celle de la même cible', () => {
  let l = ajouter([], regle('https://a.ch/'));
  l = ajouter(l, regle('https://a.ch/x', { contenu: 'diagnostic' }));
  assert.equal(l.length, 1);
  assert.equal(l[0].contenu, 'diagnostic');
  assert.equal(ajouter(l, regle('https://a.ch/x', { portee: 'page' })).length, 2);
});

test('la vue ne donne pas le diagnostic', () => {
  const d = evaluer([regle('https://a.ch/')], 'https://a.ch/', T);
  assert.equal(couvre(d, 'vue'), true);
  assert.equal(couvre(d, 'diagnostic'), false);
});

test('la console n’est relevée que là où le diagnostic est permis', () => {
  const l = [regle('https://a.ch/'), regle('http://localhost:3000/', { contenu: 'diagnostic' }),
    regle('https://b.ch/p?x=1', { portee: 'page', contenu: 'diagnostic' }), regle('https://c.ch/', { effet: 'refuser', contenu: 'diagnostic' })];
  assert.deepEqual(motifsDiagnostic(l), ['http://localhost:3000/*', 'https://b.ch/p*']);
});
