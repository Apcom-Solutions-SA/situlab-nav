// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA


/**
 * Joue une demande d'agent depuis un terminal, par l'hôte d'essai.
 *   npm run agent -- https://exemple.ch [--diagnostic] [--complet] [--image] [--raison "…"]
 *   npm run agent -- onglets | recus | verrouiller | deverrouiller
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';

const DOSSIER = path.join(import.meta.dirname, '..', '..', 'dist', 'simulateur');
const { values: o, positionals: [cible] } = parseArgs({
  allowPositionals: true,
  options: {
    diagnostic: { type: 'boolean' }, complet: { type: 'boolean' }, image: { type: 'boolean' },
    raison: { type: 'string', default: 'Essai depuis le terminal' },
  },
});

async function hote(commande, corps = {}) {
  let port;
  try {
    port = fs.readFileSync(path.join(DOSSIER, 'port'), 'utf8');
    const r = await fetch('http://127.0.0.1:' + port + '/' + commande, { method: 'POST', body: JSON.stringify(corps) });
    return await r.json();
  } catch {
    throw new Error('Hôte d’essai injoignable : ouvrez le navigateur avec l’extension chargée.');
  }
}

/** Range l'image dans un fichier et rend le paquet lisible à l'écran. */
function presenter(paquet) {
  if (!paquet?.vue?.image) return paquet;
  const fichier = path.join(DOSSIER, paquet.id + '.webp');
  fs.writeFileSync(fichier, Buffer.from(paquet.vue.image.split(',')[1], 'base64'));
  return { ...paquet, vue: { ...paquet.vue, image: fichier } };
}

const ACTIONS = {
  onglets: async () => (await hote('agent', { methode: 'onglets.lister', params: {} })),
  recus: async () => (await hote('etat')).recus.filter((m) => m.methode === 'partage.deposer').map((m) => presenter(m.params)),
  verrouiller: () => hote('regler', { session: 'verrouillee' }),
  deverrouiller: () => hote('regler', { session: 'ouverte' }),
};

async function demander(adresse) {
  const r = await hote('agent', {
    methode: 'page.obtenir',
    params: {
      demande: randomUUID(), agent: { nom: 'Agent d’essai', projet: 'situlab-nav' }, raison: o.raison, adresse,
      contenu: o.diagnostic || o.complet ? 'diagnostic' : 'vue', image: o.image ? 'oui' : 'auto', complet: Boolean(o.complet),
    },
  });
  return r.ok ? presenter(r.resultat) : r.erreur;
}

if (!cible) {
  console.error('Usage : npm run agent -- <adresse> [--diagnostic] [--complet] [--image]');
  process.exit(2);
}
try {
  console.log(JSON.stringify(await (ACTIONS[cible] ?? (() => demander(cible)))(), null, 2));
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
