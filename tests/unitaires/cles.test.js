// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA


import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { codeAppairage, verifier } from '../../extension/src/fond/cles.js';

/** Vecteurs partagés avec SituLab : les deux côtés doivent les accepter. */
const v = JSON.parse(fs.readFileSync(new URL('./vecteurs.json', import.meta.url), 'utf8'));

test('les preuves de référence sont acceptées', async () => {
  assert.equal(await verifier(v.cleExtension, v.preuveExtension, v.texteExtension), true);
  assert.equal(await verifier(v.cleSitulab, v.preuveSitulab, v.texteSitulab), true);
});

test('une preuve ne vaut ni pour l’autre rôle, ni pour une autre clé', async () => {
  assert.equal(await verifier(v.cleExtension, v.preuveExtension, v.texteSitulab), false);
  assert.equal(await verifier(v.cleSitulab, v.preuveExtension, v.texteExtension), false);
  assert.equal(await verifier(v.cleSitulab, 'AAAA', v.texteSitulab), false);
});

test('le code d’appairage est celui de référence', async () => {
  assert.equal(await codeAppairage([v.cleExtension, v.cleSitulab, v.nonceExtension, v.nonceSitulab]), v.code);
});
