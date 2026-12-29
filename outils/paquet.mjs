// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA


/** Archive de l'extension à partir du commit en cours : npm run paquet. Même contenu, même empreinte. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const RACINE = path.join(import.meta.dirname, '..');
const JOINTS = ['LICENSE', 'NOTICE'];
const git = (...args) => execFileSync('git', args, { cwd: RACINE, encoding: 'utf8' }).trim();
const lire = (f) => JSON.parse(fs.readFileSync(path.join(RACINE, f), 'utf8')).version;
const version = lire('extension/manifest.json');
if (version !== lire('package.json')) throw new Error('Versions différentes entre manifest.json et package.json.');
const sortie = path.join('dist', 'situlab-nav-' + version + '.zip');
fs.mkdirSync(path.join(RACINE, 'dist'), { recursive: true });
if (git('status', '--porcelain', '--', 'extension', ...JOINTS)) throw new Error('Modifications non enregistrées dans le contenu de l\'archive.');
const date = git('log', '-1', '--format=%cI', '--', 'extension', ...JOINTS);
git('archive', '--format=zip', '--mtime=' + date, ...JOINTS.map((f) => '--add-file=' + f), '--output=' + sortie, 'HEAD:extension');
console.log(sortie);
