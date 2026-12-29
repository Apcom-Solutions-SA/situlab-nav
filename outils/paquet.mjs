// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA


/** Archive de l'extension à partir du commit en cours : npm run paquet */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const RACINE = path.join(import.meta.dirname, '..');
const lire = (f) => JSON.parse(fs.readFileSync(path.join(RACINE, f), 'utf8')).version;
const version = lire('extension/manifest.json');
if (version !== lire('package.json')) throw new Error('Versions différentes entre manifest.json et package.json.');
const sortie = path.join('dist', 'situlab-nav-' + version + '.zip');
fs.mkdirSync(path.join(RACINE, 'dist'), { recursive: true });
execFileSync('git', ['archive', '--format=zip', '--output=' + sortie, 'HEAD:extension'], { cwd: RACINE, stdio: 'inherit' });
console.log(sortie);
