// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA


import assert from 'node:assert/strict';
import test from 'node:test';
import { MARQUE, Masqueur, ibanValide, luhn, masquerPaquet } from '../../extension/src/commun/masquage.js';

const texte = (t) => new Masqueur().texte(t);
const adresse = (t) => new Masqueur().adresse(t);
// Assemblés ici pour qu'aucun jeton d'apparence réelle ne figure dans le dépôt.
const JWT = ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiIxMjM0NTY3ODkwIn0', 'c2lnbmF0dXJlLWZpY3RpdmU'].join('.');
const PAT = 'ghp_' + 'a1B2'.repeat(9);

test('les jetons connus disparaissent', () => {
  for (const s of [JWT, PAT, 'glpat-' + 'x'.repeat(20), 'AKIA' + 'A1'.repeat(8), 'sk-' + 'b'.repeat(32)]) {
    assert.equal(texte('avant ' + s + ' après'), 'avant ' + MARQUE + ' après');
  }
});

test('une clé privée disparaît, même tronquée', () => {
  const cle = '-----BEGIN ' + 'PRIVATE KEY-----\nMIIEv\nabc\n';
  assert.equal(texte(cle + '-----END ' + 'PRIVATE KEY----- suite'), MARQUE + ' suite');
  assert.equal(texte(cle), MARQUE);
});

test('les champs sensibles gardent leur nom et perdent leur valeur', () => {
  assert.equal(texte('password=Tr0ub4dor suite'), 'password=' + MARQUE + ' suite');
  assert.equal(texte('{"access_token":"abcdef","id":7}'), '{"access_token":' + MARQUE + ',"id":7}');
  assert.equal(texte('Mot de passe : azerty123'), 'Mot de passe : ' + MARQUE);
  assert.equal(texte('Authorization: Bearer ' + 'z'.repeat(30)).includes('zzz'), false);
});

test('le texte ordinaire reste intact', () => {
  for (const t of ['Auteur : Grégory', 'commit ed25fa1c9b7d3e5f7a9b1c3d5e7f9a1b3c5d7e9f', 'Total : 1 250.00 CHF',
    'Tél. +41 79 123 45 67', 'le 2026-12-29 à 07:12', 'https://a.ch/page', 'version 159.0.8154.112']) {
    assert.equal(texte(t), t);
  }
});

test('cartes et IBAN valides seulement', () => {
  assert.equal(texte('4242 4242 4242 4242'), MARQUE);
  assert.equal(texte('4242 4242 4242 4241'), '4242 4242 4242 4241');
  assert.equal(texte('CH93 0076 2011 6238 5295 7'), MARQUE);
  assert.equal(luhn('4242424242424242'), true);
  assert.equal(ibanValide('CH93 0076 2011 6238 5295 8'), false);
});

test('les paramètres sensibles d’une adresse sont masqués', () => {
  assert.equal(adresse('https://a.ch/x?page=2&access_token=abc'), 'https://a.ch/x?page=2&access_token=' + MARQUE);
  assert.equal(adresse('https://u:secret@a.ch/x'), 'https://a.ch/x');
  assert.equal(adresse('https://a.ch/#access_token=abc'), 'https://a.ch/#' + MARQUE);
  assert.equal(adresse('https://a.ch/#section'), 'https://a.ch/#section');
  assert.equal(adresse('data:image/png;base64,AAAA'), 'data:…');
});

test('un en-tête inconnu est masqué par défaut', () => {
  const e = new Masqueur().entetes({ 'Content-Type': 'text/html', Cookie: 'a=b', 'X-Interne': 'v', 'Set-Cookie': 'c' });
  assert.deepEqual(e, { 'Content-Type': 'text/html', Cookie: MARQUE, 'X-Interne': MARQUE, 'Set-Cookie': MARQUE });
});

test('un paquet entier est masqué et compté', () => {
  const p = masquerPaquet({
    version: 1, id: '1', date: '', origine: 'agent', agent: null, adresse: 'https://a.ch/?token=abcd', titre: 'x ' + JWT,
    contenu: 'diagnostic', profondeur: 'complet', partiel: '', contexte: {}, avertissement: '',
    vue: { texte: '[lien](https://a.ch/?key=abcd) ' + PAT, tronque: false, image: null, imageAbsente: '' },
    console: [{ niveau: 'erreur', texte: 'token=abcdef', source: 'https://a.ch/a.js?sid=9', ligne: 1, colonne: 1, pile: JWT, date: 0, nombre: 1 }],
    reseau: [{ methode: 'POST', adresse: 'https://a.ch/api?code=zz', genre: 'fetch', statut: 500, duree: 1, taille: 1, erreur: '', cache: false, date: 0,
      requete: { entetes: { Authorization: 'Bearer x' }, corps: '{"password":"abcd"}' }, reponse: { entetes: { 'Set-Cookie': 's=1' }, corps: JWT } }],
    masquage: { total: 0, types: {}, zones: 2 },
  });
  const tout = JSON.stringify(p);
  for (const fuite of [JWT, PAT, 'abcd', 'code=zz', 'Bearer x', 's=1', 'sid=9']) assert.equal(tout.includes(fuite), false, fuite);
  assert.equal(p.masquage.zones, 2);
  assert.ok(p.masquage.total >= 10);
});
