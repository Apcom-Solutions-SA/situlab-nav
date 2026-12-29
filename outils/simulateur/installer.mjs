// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

/**
 * Déclare ou retire l'hôte d'essai auprès de Chromium, pour ce compte Windows.
 *   npm run simulateur -- installer | retirer
 * Refuse de remplacer le vrai SituLab.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CLE = 'HKCU\\Software\\Chromium\\NativeMessagingHosts\\ch.apcom.situlab';
const ICI = import.meta.dirname;
const DIST = path.join(ICI, '..', '..', 'dist');
export const DOSSIER = path.join(DIST, 'simulateur');
const NOM = 'ch.apcom.situlab.json';
const ID = 'nhlfemdnijmaphadoaaamkeleoaipokg';

/** Manifeste déclaré à Chromium, ou null. */
export function declare() {
  try {
    const s = execFileSync('reg', ['query', CLE, '/ve'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return s.match(/REG_SZ\s+(.+)/)?.[1].trim() ?? null;
  } catch {
    return null;
  }
}

export const estNotre = (/** @type {string} */ m) => path.resolve(m).startsWith(path.resolve(DIST) + path.sep);

export function installer(dossier = DOSSIER) {
  const present = declare();
  if (present && !estNotre(present)) {
    throw new Error('Un autre hôte est déjà déclaré : ' + present + '. Rien n’a été modifié.');
  }
  fs.mkdirSync(dossier, { recursive: true });
  const lanceur = path.join(dossier, 'hote.bat');
  const manifeste = path.join(dossier, NOM);
  fs.writeFileSync(lanceur, '@echo off\r\nset "SITULAB_SIMULATEUR=' + dossier + '"\r\n"' + process.execPath + '" "' + path.join(ICI, 'hote.mjs') + '"\r\n');
  fs.writeFileSync(manifeste, JSON.stringify({
    name: 'ch.apcom.situlab', description: 'SituLab, hôte d’essai', path: lanceur, type: 'stdio',
    allowed_origins: ['chrome-extension://' + ID + '/'],
  }, null, 2));
  execFileSync('reg', ['add', CLE, '/ve', '/t', 'REG_SZ', '/d', manifeste, '/f'], { stdio: 'ignore' });
}

export function retirer(dossier = DOSSIER) {
  const present = declare();
  if (present && estNotre(present)) execFileSync('reg', ['delete', CLE, '/f'], { stdio: 'ignore' });
  fs.rmSync(dossier, { recursive: true, force: true, maxRetries: 5 });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const action = { installer: () => installer(), retirer: () => retirer() }[process.argv[2]];
  if (!action) {
    console.error('Usage : npm run simulateur -- installer | retirer');
    process.exit(2);
  }
  action();
  console.log(process.argv[2] === 'installer' ? 'Hôte d’essai déclaré.' : 'Hôte d’essai retiré.');
}
