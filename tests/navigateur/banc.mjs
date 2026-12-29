// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA


/** Banc d'essai : un Grand-Désert jetable, l'extension chargée et un site local. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { DOSSIER, declare, installer, retirer } from '../../outils/simulateur/installer.mjs';

export const RACINE = path.join(import.meta.dirname, '..', '..');
const ESSAI = path.join(RACINE, 'dist', 'simulateur-essai');
export const ID = 'nhlfemdnijmaphadoaaamkeleoaipokg';
const PORT = Number(process.env.PORT_ESSAI ?? 9483);
const NAVIGATEUR = process.env.NAVIGATEUR ??
  path.join(process.env.LOCALAPPDATA ?? '', 'GrandDesert', 'Application', 'chrome.exe');

export const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

export async function jusqua(nom, sonde, secondes = 15) {
  let dernier;
  for (const fin = Date.now() + secondes * 1000; Date.now() < fin; await pause(120)) {
    try {
      dernier = await sonde();
      if (dernier) return dernier;
    } catch (e) {
      dernier = e.message;
    }
  }
  throw new Error('Délai dépassé : ' + nom + ' (' + JSON.stringify(dernier) + ')');
}

/** Session CDP minimale sur une cible. */
export class Cible {
  static async ouvrir(url) {
    const c = new Cible();
    c.ws = new WebSocket(url);
    c.n = 0;
    c.attentes = new Map();
    c.ws.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      const a = c.attentes.get(m.id);
      if (!a) return;
      c.attentes.delete(m.id);
      if (m.error) a.ko(new Error(m.error.message));
      else a.ok(m.result);
    };
    await new Promise((ok, ko) => ((c.ws.onopen = ok), (c.ws.onerror = () => ko(new Error('connexion refusée')))));
    return c;
  }
  envoyer(method, params = {}, delaiMax = 20_000) {
    return new Promise((ok, ko) => {
      const id = ++this.n;
      const delai = setTimeout(() => ko(new Error('sans réponse : ' + method)), delaiMax);
      const finir = (f) => (v) => {
        clearTimeout(delai);
        f(v);
      };
      this.attentes.set(id, { ok: finir(ok), ko: finir(ko) });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluer(expression, delaiMax) {
    const r = await this.envoyer('Runtime.evaluate',
      { expression: '(async()=>{' + expression + '})()', awaitPromise: true, returnByValue: true }, delaiMax);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }
  async photographier(nom) {
    const { data } = await this.envoyer('Page.captureScreenshot', { format: 'png' });
    const dossier = path.join(RACINE, 'dist', 'captures');
    fs.mkdirSync(dossier, { recursive: true });
    fs.writeFileSync(path.join(dossier, nom + '.png'), Buffer.from(data, 'base64'));
  }
  cliquer(texte) {
    return this.evaluer('const b=[...document.querySelectorAll("button,label")].find(x=>x.textContent.includes(' + JSON.stringify(texte) +
      ')&&!x.disabled);if(!b)throw new Error("introuvable : "+' + JSON.stringify(texte) + ');b.click();');
  }
  fermer() {
    this.ws.close();
  }
}

const PAGES = {
  '/': '<title>Accueil</title><h1>Accueil</h1><p>Bienvenue sur le banc.</p><a href="/suite">Suite</a><button>Valider</button>',
  '/secrets': '<title>Secrets</title><h1>Compte</h1><p>api_key=abcdef123456</p><p id="t"></p>' +
    '<form><label>Mot de passe <input type="password" value="hunter2hunter2"></label><label>Nom <input name="nom" value="Dupont"></label></form>',
  '/erreurs': '<title>Erreurs</title><h1>Page en défaut</h1><img src="/absente.png"><script>console.error("échec du calcul", new Error("division"));' +
    'fetch("/api?access_token=tres-secret-123").catch(()=>{});setTimeout(()=>{throw new TypeError("x est indéfini")},20);Promise.reject(new Error("promesse perdue"))</script>',
  '/admin': '<title>Admin</title><h1>Administration</h1>',
};

export async function preparer() {
  const site = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x');
    if (u.pathname === '/ailleurs') return r.writeHead(302, { location: 'http://localhost:' + site.address().port + '/' }).end();
    if (u.pathname === '/erreurs-ailleurs') return r.writeHead(302, { location: 'http://localhost:' + site.address().port + '/erreurs' }).end();
    if (u.pathname === '/vers-admin') return r.writeHead(302, { location: '/admin' }).end();
    if (u.pathname === '/api') return r.writeHead(500, { 'content-type': 'application/json' }).end('{"erreur":"base absente","session_id":"zzzz-9999"}');
    const corps = PAGES[u.pathname];
    r.writeHead(corps ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' });
    return r.end('<!doctype html><html lang="fr"><body>' + (corps ?? 'Absent') + '</body></html>');
  });
  await new Promise((ok) => site.listen(0, ok));
  const base = 'http://127.0.0.1:' + site.address().port;

  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'situlab-nav-'));
  // L'hôte d'essai de l'utilisateur, s'il est installé, est rétabli à la fin.
  const retablir = declare() !== null;
  installer(ESSAI);
  let sw;
  let processus;
  let sorti;

  const cibles = async () => (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json();
  const trouver = (nom, f, s) => jusqua(nom, async () => (await cibles()).find(f), s);
  async function lancer() {
    processus = spawn(NAVIGATEUR, [
      '--remote-debugging-port=' + PORT, '--user-data-dir=' + profil, '--no-first-run', '--lang=fr',
      '--load-extension=' + path.join(RACINE, 'extension'), base + '/',
    ], { stdio: 'ignore' });
    sorti = new Promise((ok) => processus.on('exit', ok));
    await attacher();
  }
  async function attacher() {
    const t = await trouver('service worker', (x) => x.type === 'service_worker' && x.url.includes(ID), 40);
    sw = await Cible.ouvrir(t.webSocketDebuggerUrl);
  }
  /** Évalue dans le service worker ; une session prise pendant son démarrage peut rester muette. */
  const fond = {
    async evaluer(expression) {
      try {
        return await sw.evaluer(expression, 6_000);
      } catch (e) {
        if (!e.message.startsWith('sans réponse')) throw e;
        sw.fermer();
        await attacher();
        return sw.evaluer(expression);
      }
    },
  };
  async function quitter() {
    sw.fermer();
    const { webSocketDebuggerUrl } = await (await fetch('http://127.0.0.1:' + PORT + '/json/version')).json();
    const n = await Cible.ouvrir(webSocketDebuggerUrl);
    n.envoyer('Browser.close').catch(() => {});
    if ((await Promise.race([sorti.then(() => true), pause(8000)])) !== true) processus.kill();
  }
  await lancer();

  const hote = async (commande, corps = {}) => {
    const port = fs.readFileSync(path.join(ESSAI, 'port'), 'utf8');
    return (await fetch('http://127.0.0.1:' + port + '/' + commande, { method: 'POST', body: JSON.stringify(corps) })).json();
  };
  const ouvrir = async (url) => {
    const t = await (await fetch('http://127.0.0.1:' + PORT + '/json/new?' + encodeURIComponent(url), { method: 'PUT' })).json();
    const c = await Cible.ouvrir(t.webSocketDebuggerUrl);
    c.id = t.id;
    return c;
  };
  return {
    sw: fond,
    base, hote, ouvrir, cibles, trouver,
    async vue(chemin) {
      const c = await ouvrir('chrome-extension://' + ID + '/src/vues/' + chemin);
      await jusqua('vue prête', () => c.evaluer('return document.readyState==="complete"&&!!chrome.runtime?.sendMessage'));
      return c;
    },
    lire: (cle, zone = 'local') => fond.evaluer('return (await chrome.storage.' + zone + '.get(' + JSON.stringify(cle) + '))[' + JSON.stringify(cle) + ']'),
    liaison: (code) => jusqua('liaison ' + code, async () =>
      (await fond.evaluer('return (await chrome.storage.session.get("liaison")).liaison?.code')) === code, 30),
    agent: (params) => hote('agent', { methode: 'page.obtenir', params: { demande: crypto.randomUUID(), agent: { nom: 'Agent d’essai', projet: 'situlab-nav' }, raison: 'Vérifier la correction du menu', ...params } }),
    async demande() {
      const t = await trouver('fenêtre de demande', (x) => x.url.includes('/demande/demande.html'));
      const c = await Cible.ouvrir(t.webSocketDebuggerUrl);
      await jusqua('question affichée', () => c.evaluer('return !!document.querySelector("h1")&&!document.querySelector("button.principal").disabled'));
      return c;
    },
    async relancer() {
      await quitter();
      await pause(1000);
      await lancer();
    },
    async fermer() {
      await quitter().catch(() => processus.kill());
      site.close();
      await pause(800);
      retirer(ESSAI);
      if (retablir) installer(DOSSIER);
      fs.rmSync(profil, { recursive: true, force: true, maxRetries: 8, retryDelay: 300 });
    },
  };
}
