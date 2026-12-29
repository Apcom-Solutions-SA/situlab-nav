// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

// Monde isolé. Garde en mémoire les derniers messages de la page, lus au moment
// d'un partage. Injecté seulement là où le diagnostic est autorisé.
(() => {
  const CANAL = 'situlab:console';
  const MAX = 200;
  const g = /** @type {any} */ (globalThis);
  if (g.__situlabConsole) return;
  /** @type {import('../../../types/situlab').MessageConsole[]} */
  const messages = [];
  g.__situlabConsole = messages;

  document.addEventListener(CANAL, (e) => {
    let m;
    try {
      m = JSON.parse(String(/** @type {CustomEvent} */ (e).detail));
    } catch {
      return;
    }
    const message = {
      niveau: String(m.niveau).slice(0, 20),
      texte: String(m.texte).slice(0, 4000),
      source: String(m.source ?? '').slice(0, 500),
      ligne: Number(m.ligne) || 0,
      colonne: Number(m.colonne) || 0,
      pile: String(m.pile ?? '').slice(0, 4000),
      date: Date.now(),
      nombre: 1,
    };
    const dernier = messages.at(-1);
    if (dernier && dernier.texte === message.texte && dernier.niveau === message.niveau) {
      dernier.nombre++;
      return;
    }
    messages.push(message);
    if (messages.length > MAX) messages.shift();
  });
})();
