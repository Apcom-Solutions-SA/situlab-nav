// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

// Monde de la page. Relaie erreurs et avertissements vers le récepteur, sans
// changer leur comportement.
(() => {
  const CANAL = 'situlab:console';
  const PLAFOND = 1000;
  const PRESENCE = 'situlab:presence';
  // Une décision et un accord ponctuel peuvent injecter ce script deux fois : seul le premier relève.
  if (!document.dispatchEvent(new CustomEvent(PRESENCE, { cancelable: true }))) return;
  document.addEventListener(PRESENCE, (e) => e.preventDefault());

  let emis = 0;

  /** @param {Record<string, unknown>} m */
  const emettre = (m) => {
    if (emis++ >= PLAFOND) return;
    try {
      document.dispatchEvent(new CustomEvent(CANAL, { detail: JSON.stringify(m) }));
    } catch {
      // Une page qui refuse l'évènement ne doit rien remarquer.
    }
  };

  /** @param {unknown} v */
  const enTexte = (v) => {
    if (typeof v === 'string') return v;
    if (v instanceof Error) return v.name + ' : ' + v.message;
    try {
      return (JSON.stringify(v) ?? String(v)).slice(0, 2000);
    } catch {
      return Object.prototype.toString.call(v);
    }
  };

  for (const [methode, niveau] of /** @type {const} */ ([['error', 'erreur'], ['warn', 'avertissement']])) {
    const origine = console[methode];
    console[methode] = new Proxy(origine, {
      apply(cible, ceci, args) {
        const erreur = args.find((a) => a instanceof Error);
        emettre({ niveau, texte: args.map(enTexte).join(' '), pile: erreur?.stack ?? '' });
        return Reflect.apply(cible, ceci, args);
      },
    });
  }

  addEventListener('error', (e) => {
    if (e instanceof ErrorEvent) {
      emettre({
        niveau: 'exception', texte: e.message, source: e.filename, ligne: e.lineno,
        colonne: e.colno, pile: e.error?.stack ?? '',
      });
      return;
    }
    const cible = /** @type {any} */ (e).target;
    const source = cible?.src || cible?.href;
    if (source) emettre({ niveau: 'ressource', texte: 'Ressource non chargée', source });
  }, true);

  addEventListener('unhandledrejection', (e) => {
    emettre({ niveau: 'exception', texte: 'Promesse rejetée : ' + enTexte(e.reason), pile: e.reason?.stack ?? '' });
  });
})();
