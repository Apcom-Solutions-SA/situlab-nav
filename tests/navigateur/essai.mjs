// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA


/** Parcours complets dans un vrai navigateur : npm run essai */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Cible, RACINE, jusqua, pause, preparer } from './banc.mjs';

const b = await preparer();
let reussis = 0;
let echecs = 0;
async function parcours(nom, f) {
  try {
    await f();
    reussis++;
    console.log('OK     ' + nom);
  } catch (e) {
    echecs++;
    console.log('ÉCHEC  ' + nom + '\n       ' + String(e.message).split('\n').slice(0, 6).join('\n       '));
  }
}
const regle = async (chemin, plus) => {
  const v = await b.vue('panneau/panneau.html');
  await v.evaluer('const r=await chrome.runtime.sendMessage({commande:"regle.poser",params:' + JSON.stringify({
    adresse: b.base + chemin, portee: 'domaine', effet: 'autoriser', contenu: 'vue', duree: null, ...plus,
  }) + '});if(!r.ok)throw new Error(r.erreur.message)');
  await v.envoyer('Page.close').catch(() => {});
  await pause(300);
};
const sansRegle = () => b.sw.evaluer('await chrome.storage.local.set({regles:[]})').then(() => pause(200));
// D'autres extensions livrées avec le navigateur ouvrent leurs propres pages : seul le groupe Agent est jugé.
const agentAffiche = () => b.sw.evaluer('return (await chrome.tabs.query({active:true})).some(t=>t.groupId>0)');
const code = (r) => r.erreur?.code ?? 'ok';

try {
  let reglages;
  await parcours('la page de connexion s’ouvre à l’installation et SituLab est détecté', async () => {
    await b.trouver('page de réglages', (t) => t.url.includes('/reglages/reglages.html'));
    await b.liaison('a-appairer');
    reglages = await b.vue('reglages/reglages.html#connexion');
    await pause(600);
    await reglages.photographier('1-a-appairer');
  });
  await parcours('avant l’appairage, SituLab n’obtient rien', async () => {
    assert.equal(code(await b.agent({ adresse: b.base + '/' })), 'non-appaire');
  });
  await parcours('appairage refusé, puis accepté, même code des deux côtés', async () => {
    await b.hote('regler', { approbation: 'manuel' });
    await reglages.cliquer('Appairer ce navigateur');
    await b.liaison('appairage');
    const affiche = (await b.lire('liaison', 'session')).codeAppairage;
    assert.equal((await b.hote('etat')).code, affiche);
    await pause(400);
    await reglages.photographier('2-code');
    await b.hote('approuver', { oui: false });
    await b.liaison('a-appairer');
    await reglages.cliquer('Appairer ce navigateur');
    await b.liaison('appairage');
    await b.hote('approuver', { oui: true });
    await b.liaison('prete');
    await pause(400);
    await reglages.photographier('3-relie');
  });
  await parcours('sans décision, l’agent demande ; fermer la fenêtre vaut refus', async () => {
    const r = b.agent({ adresse: b.base + '/secrets' });
    const d = await b.demande();
    assert.ok((await d.evaluer('return window.outerWidth')) <= 480, 'fenêtre de demande trop large');
    await d.photographier('4-demande');
    await d.evaluer('setTimeout(()=>window.close(),50)');
    assert.equal(code(await r), 'refuse');
  });
  await parcours('accord une fois : la page s’ouvre dans le groupe Agent, sans bouger l’utilisateur', async () => {
    const r = b.agent({ adresse: b.base + '/secrets' });
    const d = await b.demande();
    await d.cliquer('Autoriser');
    const { ok, resultat: p, erreur } = await r;
    assert.ok(ok, erreur?.message);
    assert.match(p.vue.texte, /# Compte/);
    assert.match(p.vue.texte, /Champ password « Mot de passe » : rempli/);
    for (const fuite of ['abcdef123456', 'hunter2', 'Dupont']) assert.ok(!JSON.stringify(p).includes(fuite), 'fuite ' + fuite);
    assert.equal(p.vue.image, null);
    assert.equal(await agentAffiche(), false);
    const g = await b.sw.evaluer('const [g]=await chrome.tabGroups.query({});return g&&g.title+" "+g.color');
    assert.equal(g, 'Agent cyan');
    assert.equal((await b.lire('regles') ?? []).length, 0);
  });
  await parcours('l’accord une fois ne vaut qu’une fois', async () => {
    const r = b.agent({ adresse: b.base + '/secrets' });
    const d = await b.demande();
    await d.cliquer('Toujours refuser');
    assert.equal(code(await r), 'refuse');
    assert.equal((await b.lire('regles')).length, 1);
    assert.equal(code(await b.agent({ adresse: b.base + '/secrets/dessous' })), 'refuse');
    await sansRegle();
  });
  const entier = (p) => {
    assert.equal(p.partiel, '');
    assert.equal(p.console.filter((c) => c.texte.includes('échec du calcul')).reduce((n, c) => n + c.nombre, 0), 1, 'message relevé une seule fois');
    assert.ok(p.console.some((c) => c.texte.includes('x est indéfini')));
    assert.equal(p.reseau.find((r) => r.adresse.includes('/api')).statut, 500);
  };
  await parcours('accord une fois : diagnostic entier, puis relevé oublié', async () => {
    const r = b.agent({ adresse: b.base + '/erreurs', contenu: 'diagnostic' });
    await (await b.demande()).cliquer('Autoriser');
    const { ok, resultat, erreur } = await r;
    assert.ok(ok, erreur?.message);
    entier(resultat);
    await regle('/erreurs', { portee: 'page', contenu: 'diagnostic' });
    const id = await b.sw.evaluer('return (await chrome.tabs.query({url:' + JSON.stringify(b.base + '/erreurs') + '}))[0].id');
    const relu = await b.agent({ onglet: id, contenu: 'diagnostic' });
    assert.ok(relu.ok, relu.erreur?.message);
    assert.notEqual(relu.resultat.partiel, '');
    await sansRegle();
  });
  await parcours('accord une fois après redirection : diagnostic entier de la page d’arrivée', async () => {
    const r = b.agent({ adresse: b.base + '/erreurs-ailleurs', contenu: 'diagnostic' });
    await (await b.demande()).cliquer('Autoriser');
    await jusqua('seconde question', async () => {
      const t = (await b.cibles()).find((x) => x.url.includes('/demande/demande.html'));
      if (!t) return false;
      const c = await Cible.ouvrir(t.webSocketDebuggerUrl);
      const prete = await c.evaluer('const o=document.querySelector("button.principal");if(!document.body.innerText.includes("mène ailleurs")||!o||o.disabled)return false;o.click();return true').catch(() => false);
      c.fermer();
      return prete;
    });
    const { ok, resultat, erreur } = await r;
    assert.ok(ok, erreur?.message);
    assert.match(resultat.adresse, /^http:\/\/localhost:/);
    entier(resultat);
  });
  await parcours('domaine autorisé : diagnostic entier, sans question, secrets masqués', async () => {
    await regle('/', { contenu: 'diagnostic', duree: 3_600_000 });
    const { ok, resultat: p, erreur } = await b.agent({ adresse: b.base + '/erreurs', contenu: 'diagnostic' });
    assert.ok(ok, erreur?.message);
    entier(p);
    const textes = p.console.map((c) => c.texte).join('\n');
    for (const t of ['échec du calcul', 'x est indéfini', 'promesse perdue', 'Ressource non chargée']) assert.ok(textes.includes(t), t + ' absent de ' + textes);
    const api = p.reseau.find((r) => r.adresse.includes('/api'));
    assert.equal(api.statut, 500);
    assert.ok(p.reseau.some((r) => r.statut === 404));
    assert.ok(!JSON.stringify(p).includes('tres-secret'));
  });
  await parcours('une page refusée le reste, même par redirection', async () => {
    await regle('/admin', { portee: 'page', effet: 'refuser' });
    assert.equal(code(await b.agent({ adresse: b.base + '/admin/x' })), 'refuse');
    assert.equal(code(await b.agent({ adresse: b.base + '/vers-admin' })), 'refuse');
  });
  await parcours('une redirection vers un autre domaine repose la question', async () => {
    const r = b.agent({ adresse: b.base + '/ailleurs' });
    const d = await b.demande();
    assert.match(await d.evaluer('return document.body.innerText'), /mène ailleurs[\s\S]*localhost/);
    await d.cliquer('Refuser');
    assert.equal(code(await r), 'refuse');
  });
  await parcours('image d’un onglet en arrière-plan, sur demande explicite', async () => {
    const { ok, resultat: p, erreur } = await b.agent({ adresse: b.base + '/', image: 'oui' });
    assert.ok(ok, erreur?.message);
    assert.match(p.vue.image, /^data:image\/webp;base64,.{800}/);
  });
  await parcours('l’image floute les zones sensibles, et la page est rendue intacte', async () => {
    const { ok, resultat: p, erreur } = await b.agent({ adresse: b.base + '/secrets', image: 'oui' });
    assert.ok(ok, erreur?.message);
    assert.ok(p.vue.image && p.masquage.zones >= 2, JSON.stringify(p.masquage));
    fs.writeFileSync(path.join(RACINE, 'dist', 'captures', '14-floutage.webp'), Buffer.from(p.vue.image.split(',')[1], 'base64'));
    const reste = await b.sw.evaluer('const [t]=await chrome.tabs.query({url:' + JSON.stringify(b.base + '/secrets') + '});const [{result}]=await chrome.scripting.executeScript({target:{tabId:t.id},func:()=>document.querySelectorAll("[data-situlab-flou]").length});return result');
    assert.equal(reste, 0);
  });
  await parcours('diagnostic complet : toujours demandé, corps lus et masqués', async () => {
    const r = b.agent({ adresse: b.base + '/erreurs', complet: true });
    const d = await b.demande();
    await d.photographier('5-demande-complet');
    await d.cliquer('Autoriser');
    const { ok, resultat: p, erreur } = await r;
    assert.ok(ok, erreur?.message);
    assert.equal(p.profondeur, 'complet');
    const api = p.reseau.find((x) => x.adresse.includes('/api'));
    assert.match(api.reponse.corps, /base absente/);
    assert.ok(!JSON.stringify(p).includes('zzzz-9999'));
  });
  await parcours('les onglets non partagés ne sont pas mentionnés', async () => {
    const { resultat } = await b.hote('agent', { methode: 'onglets.lister', params: {} });
    assert.ok(resultat.length >= 1);
    assert.ok(resultat.every((o) => o.adresse.startsWith(b.base)));
  });
  await parcours('un onglet non partagé reste inconnu de l’agent et du journal de SituLab', async () => {
    const page = await b.ouvrir('http://localhost:' + new URL(b.base).port + '/secrets?prive=1');
    await pause(500);
    const id = await b.sw.evaluer('return (await chrome.tabs.query({url:"http://localhost/*"}))[0].id');
    const avant = (await b.hote('etat')).recus.length;
    assert.equal(code(await b.agent({ onglet: id })), 'refuse');
    assert.ok(!JSON.stringify((await b.hote('etat')).recus.slice(avant)).includes('localhost'));
    await page.envoyer('Page.close').catch(() => {});
  });
  await parcours('deux demandes simultanées sur un même domaine ne se mélangent pas', async () => {
    const [x, y] = await Promise.all([b.agent({ adresse: b.base + '/' }), b.agent({ adresse: b.base + '/secrets' })]);
    assert.match(x.resultat.vue.texte, /# Accueil/);
    assert.match(y.resultat.vue.texte, /# Compte/);
    assert.equal(await b.sw.evaluer('return (await chrome.tabGroups.query({})).length'), 1);
  });
  await parcours('un formulaire en cours empêche le rechargement', async () => {
    const page = await b.ouvrir(b.base + '/secrets?saisie');
    await pause(500);
    await page.evaluer('document.querySelector("[name=nom]").value="Autre"');
    const id = await b.sw.evaluer('return (await chrome.tabs.query({url:' + JSON.stringify(b.base + '/secrets?saisie') + '}))[0].id');
    const r = b.agent({ onglet: id, complet: true });
    const d = await b.demande();
    await d.cliquer('Autoriser');
    assert.equal(code(await r), 'saisie-en-cours');
    await page.envoyer('Page.close').catch(() => {});
  });
  await parcours('SituLab verrouillé pendant la lecture : rien ne sort', async () => {
    const r = b.agent({ adresse: b.base + '/' });
    await pause(150);
    await b.hote('regler', { session: 'verrouillee' });
    assert.equal(code(await r), 'verrouille');
    await b.hote('regler', { session: 'ouverte' });
    await b.liaison('prete');
  });
  await parcours('partage par l’utilisateur : partiel, puis rechargé', async () => {
    await sansRegle();
    const page = await b.ouvrir(b.base + '/erreurs');
    await pause(700);
    const id = await b.sw.evaluer('return (await chrome.tabs.query({url:' + JSON.stringify(b.base + '/erreurs') + '})).filter(t=>t.groupId<0)[0].id');
    const panneau = await b.vue('panneau/panneau.html?onglet=' + id);
    await panneau.envoyer('Emulation.setDeviceMetricsOverride', { width: 392, height: 760, deviceScaleFactor: 2, mobile: false });
    await pause(500);
    await panneau.photographier('6-panneau-neutre');
    await panneau.cliquer('Partager cette page');
    await jusqua('partage fini', () => panneau.evaluer('return document.body.innerText.includes("Diagnostic partiel")'));
    await panneau.photographier('7-panneau-partiel');
    await panneau.cliquer('Recharger et capturer');
    await jusqua('second dépôt', async () => (await b.hote('etat')).recus.filter((m) => m.methode === 'partage.deposer').length === 2);
    const p = (await b.hote('etat')).recus.filter((m) => m.methode === 'partage.deposer')[1].params;
    assert.equal(p.partiel, '');
    assert.ok(p.console.length >= 3);
    await panneau.cliquer('Autoriser');
    await jusqua('règle affichée', () => panneau.evaluer('return document.body.innerText.includes("Couper l’accès")'));
    await pause(700);
    await panneau.photographier('8-panneau-autorise');
    await page.envoyer('Page.close').catch(() => {});
    panneau.fermer();
  });
  await parcours('le panneau réel tient sans défilement horizontal', async () => {
    await b.sw.evaluer('const w=(await chrome.windows.getAll({windowTypes:["normal"]}))[0];await chrome.windows.update(w.id,{focused:true});const [t]=await chrome.tabs.query({windowId:w.id,url:' + JSON.stringify(b.base + '/') + '});if(t)await chrome.tabs.update(t.id,{active:true});await chrome.action.openPopup({windowId:w.id})');
    const t = await b.trouver('panneau réel', (x) => x.url.endsWith('/panneau/panneau.html'));
    const v = await Cible.ouvrir(t.webSocketDebuggerUrl);
    await pause(700);
    const [vue, contenu] = await v.evaluer('const e=document.documentElement;return [e.clientWidth,e.scrollWidth]');
    assert.ok(contenu <= vue, contenu + ' > ' + vue);
    await v.photographier('12-panneau-reel');
    await v.evaluer('setTimeout(()=>window.close(),30)');
  });
  await parcours('l’icône suit la décision de chaque onglet', async () => {
    await sansRegle();
    await regle('/', { contenu: 'diagnostic', duree: 2_520_000 });
    const t = await b.sw.evaluer('const [t]=await chrome.tabs.query({url:' + JSON.stringify(b.base + '/') + '});await new Promise(r=>setTimeout(r,500));return [await chrome.action.getBadgeText({tabId:t.id}),await chrome.action.getTitle({tabId:t.id})]');
    assert.match(t[0], /^4[12]m$/);
    assert.match(t[1], /Vue et diagnostic sur tout 127/);
  });
  await parcours('réglages : autorisations et activité', async () => {
    await regle('/admin', { portee: 'page', effet: 'refuser' });
    await reglages.envoyer('Page.bringToFront');
    await reglages.evaluer('const {dessiner}=await import("/src/fond/pastille.js");const f=document.createElement("div");f.id="planche";f.style.cssText="position:fixed;inset:auto 20px 20px auto;display:flex;gap:14px;padding:14px;background:#3a3f47;z-index:9";for(const [teinte,forme,cadenas] of [["gris","nue"],["bleu","pleine"],["bleu","contour"],["vert","pleine"],["vert","contour"],["ambre","nue"],["rouge","pleine"],["rouge","contour"],["gris","nue",true]]){for(const t of [16,32]){const i=dessiner({teinte,forme,cadenas:!!cadenas,halo:0})[t];const c=document.createElement("canvas");c.width=c.height=t;c.style.cssText="width:"+t*2+"px;height:"+t*2+"px;image-rendering:pixelated";c.getContext("2d").putImageData(i,0,0);f.append(c)}}document.body.append(f)');
    for (const [s, n] of [['autorisations', '9-autorisations'], ['activite', '10-activite'], ['apropos', '11-apropos']]) {
      await reglages.evaluer('location.hash="#' + s + '"');
      await pause(500);
      await reglages.photographier(n);
      await reglages.evaluer('document.getElementById("planche")?.remove()');
    }
    await reglages.envoyer('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
    await reglages.evaluer('location.hash="#connexion"');
    await pause(500);
    await reglages.photographier('13-clair');
  });
  await parcours('SituLab verrouillé : le dialogue se ferme aussitôt', async () => {
    await b.hote('regler', { session: 'verrouillee' });
    await b.liaison('verrouillee');
    assert.equal(code(await b.agent({ adresse: b.base + '/' })), 'verrouille');
    await b.hote('regler', { politique: 'toujours' });
    await b.liaison('prete');
    await b.hote('regler', { politique: 'jamais' });
    await b.liaison('interdite');
    await b.hote('regler', { politique: 'deverrouille', session: 'ouverte' });
    await b.liaison('prete');
  });
  await parcours('SituLab s’arrête puis revient : la liaison reprend seule', async () => {
    await b.hote('quitter');
    await b.liaison('fermee');
    await b.liaison('prete');
  });
  await parcours('le navigateur redémarre : appairage et décisions conservés', async () => {
    const avant = (await b.lire('regles')).length;
    await b.relancer();
    await b.liaison('prete');
    assert.equal((await b.lire('regles')).length, avant);
    const { ok, erreur } = await b.agent({ adresse: b.base + '/' });
    assert.ok(ok, erreur?.message);
  });
  await parcours('révocation depuis SituLab', async () => {
    await b.hote('revoquer');
    await b.liaison('a-appairer');
    assert.equal(await b.lire('appairage'), null);
  });
} finally {
  await b.fermer();
}
console.log('\n' + reussis + ' parcours réussis, ' + echecs + ' en échec');
process.exit(echecs ? 1 : 0);
