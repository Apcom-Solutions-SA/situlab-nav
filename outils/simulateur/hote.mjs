// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

/**
 * Hôte natif d'essai : joue le rôle de SituLab selon docs/PROTOCOLE.md.
 * Une API locale, réservée aux essais, permet de poser les demandes d'un agent.
 */
import { createHash, generateKeyPairSync, randomBytes, sign, verify, createPublicKey, createPrivateKey } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const DOSSIER = process.env.SITULAB_SIMULATEUR ?? path.join(import.meta.dirname, '..', '..', 'dist', 'simulateur');
fs.mkdirSync(DOSSIER, { recursive: true });
const ETAT = path.join(DOSSIER, 'etat.json');
const b64 = (d) => Buffer.from(d).toString('base64url');

const memoire = fs.existsSync(ETAT) ? JSON.parse(fs.readFileSync(ETAT, 'utf8')) : null;
const etat = memoire ?? {
  cle: generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }),
  appaires: {}, session: 'ouverte', politique: 'deverrouille', approbation: 'auto', recus: [],
};
etat.recus = [];
const sauver = () => fs.writeFileSync(ETAT, JSON.stringify(etat));
sauver();

const privee = createPrivateKey(etat.cle);
const publiqueBrute = (cle) => {
  const j = cle.export({ format: 'jwk' });
  return Buffer.concat([Buffer.from([4]), Buffer.from(j.x, 'base64url'), Buffer.from(j.y, 'base64url')]);
};
const publique = b64(publiqueBrute(createPublicKey(privee)));
const importer = (brute) => {
  const o = Buffer.from(brute, 'base64url');
  return createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b64(o.subarray(1, 33)), y: b64(o.subarray(33)) } });
};
const signer = (t) => b64(sign('sha256', Buffer.from(t), { key: privee, dsaEncoding: 'ieee-p1363' }));
const verifier = (brute, s, t) =>
  verify('sha256', Buffer.from(t), { key: importer(brute), dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'));

let echange = null;
let code = '';
let decision = null;
const attentes = new Map();

function ecrire(m) {
  const corps = Buffer.from(JSON.stringify({ v: 1, ...m }));
  const tete = Buffer.alloc(4);
  tete.writeUInt32LE(corps.length);
  process.stdout.write(Buffer.concat([tete, corps]));
}
const preuve = (role) => ['situlab-nav', 1, role, echange.profil.id, echange.nonce, echange.nonceHote].join('|');
const situation = () => ({ session: etat.session, politique: etat.politique });

const METHODES = {
  bonjour(p) {
    echange = { ...p, nonceHote: b64(randomBytes(32)) };
    const appaire = etat.appaires[p.profil.id] === p.clePublique;
    const h = createHash('sha256').update(['code', p.clePublique, publique, p.nonce, echange.nonceHote].join('|')).digest();
    code = String(h.readUInt32BE(0) % 1_000_000).padStart(6, '0');
    return {
      situlab: { version: '1.26.0' }, clePublique: publique, nonce: echange.nonceHote, appaire,
      ...(appaire ? { preuve: signer(preuve('situlab')), etat: situation() } : {}),
    };
  },
  prouver(p) {
    if (!verifier(echange.clePublique, p.preuve, preuve('extension'))) throw { code: 'refuse', message: 'Preuve invalide.' };
    return {};
  },
  async appairer(p) {
    if (!verifier(echange.clePublique, p.preuve, preuve('extension'))) throw { code: 'refuse', message: 'Preuve invalide.' };
    // En mode auto, le code reste lisible un instant avant l'accord.
    const ok = await new Promise((r) => (etat.approbation === 'auto' ? setTimeout(r, 3000, true) : (decision = r)));
    if (!ok) throw { code: 'refuse', message: 'Appairage refusé dans SituLab.' };
    etat.appaires[echange.profil.id] = echange.clePublique;
    sauver();
    return { preuve: signer(preuve('situlab')), etat: situation() };
  },
  'partage.deposer': () => ({}),
  'journal.ajouter': () => ({}),
  'projet.resoudre': (p) => (p.origine.includes('127.0.0.1') ? { depot: 'situlab-nav', spoke: 'spoke-essai' } : {}),
};

async function recevoir(m) {
  etat.recus.push(m);
  if (typeof m.ok === 'boolean') {
    attentes.get(m.id)?.(m);
    attentes.delete(m.id);
    return;
  }
  try {
    const f = METHODES[m.methode];
    if (!f) throw { code: 'methode-inconnue', message: 'Méthode inconnue.' };
    ecrire({ id: m.id, ok: true, resultat: await f(m.params) });
  } catch (e) {
    ecrire({ id: m.id, ok: false, erreur: { code: e.code ?? 'interne', message: e.message } });
  }
}

let tampon = Buffer.alloc(0);
process.stdin.on('data', (d) => {
  tampon = Buffer.concat([tampon, d]);
  while (tampon.length >= 4) {
    const n = tampon.readUInt32LE(0);
    if (tampon.length < 4 + n) break;
    const m = JSON.parse(tampon.subarray(4, 4 + n).toString());
    tampon = tampon.subarray(4 + n);
    void recevoir(m);
  }
});
process.stdin.on('end', () => process.exit(0));

const COMMANDES = {
  etat: () => ({ code, session: etat.session, politique: etat.politique, recus: etat.recus }),
  regler(p) {
    Object.assign(etat, p);
    sauver();
    ecrire({ evenement: 'etat', params: situation() });
    return {};
  },
  approuver(p) {
    decision?.(p.oui);
    return {};
  },
  revoquer() {
    etat.appaires = {};
    sauver();
    ecrire({ evenement: 'revoque', params: {} });
    return {};
  },
  quitter: () => setTimeout(() => process.exit(0), 50) && {},
  agent: (p) => new Promise((ok) => {
    const id = randomBytes(8).toString('hex');
    attentes.set(id, ok);
    ecrire({ id, methode: p.methode, params: p.params });
  }),
};

const serveur = http.createServer(async (q, r) => {
  let corps = '';
  for await (const c of q) corps += c;
  const p = corps ? JSON.parse(corps) : {};
  const f = COMMANDES[q.url.slice(1)];
  r.setHeader('content-type', 'application/json');
  r.end(JSON.stringify(f ? await f(p) : { erreur: 'inconnu' }));
});
serveur.listen(0, '127.0.0.1', () => fs.writeFileSync(path.join(DOSSIER, 'port'), String(serveur.address().port)));
