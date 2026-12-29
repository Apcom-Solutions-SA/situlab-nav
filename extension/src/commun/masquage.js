// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 APCOM Solutions SA

/**
 * Retrait des secrets avant tout envoi. Les motifs sont des données : le même
 * tableau sert ici et dans la page, pour flouter les zones sensibles de l'image.
 */

export const MARQUE = '[masqué]';

/** @type {readonly { nom: string, source: string, drapeaux: string, remplace?: string }[]} */
export const MOTIFS = Object.freeze([
  {
    nom: 'clé privée',
    source: '-----BEGIN [A-Z ]*PRIVATE KEY-----[\\s\\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)',
    drapeaux: 'g',
  },
  { nom: 'jeton', source: '\\beyJ[\\w-]{8,}\\.[\\w-]{8,}\\.[\\w-]*', drapeaux: 'g' },
  {
    nom: 'jeton',
    source:
      '\\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\\w{20,}|glpat-[\\w-]{16,}|sk-[\\w-]{20,}|' +
      '[sr]k_(?:live|test)_\\w{10,}|xox[abprs]-[\\w-]{10,}|AKIA[0-9A-Z]{16}|AIza[\\w-]{30,})',
    drapeaux: 'g',
  },
  {
    nom: 'autorisation',
    source: '\\b(Bearer|Basic)\\s+[A-Za-z0-9+/_.~=-]{12,}',
    drapeaux: 'gi',
    remplace: '$1 ' + MARQUE,
  },
  {
    nom: 'champ sensible',
    source:
      '((?:[\\w.-]*(?:passw(?:or)?d|passwd|mdp|secret|token|jeton|api[_-]?key|session[_-]?id|csrf|xsrf|' +
      'cookie|credential|authorization)[\\w.-]*|mots? de passe)["\']?\\s*[:=]\\s*)' +
      '("[^"]{4,}"|\'[^\']{4,}\'|[^\\s&,;}"\'<>\\[]{4,})',
    drapeaux: 'gi',
    remplace: '$1' + MARQUE,
  },
]);

const COMPILES = MOTIFS.map((m) => ({ ...m, expression: new RegExp(m.source, m.drapeaux) }));
const CARTE = /\b\d(?:[ -]?\d){12,18}\b/g;
const IBAN = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g;

/** Motifs de floutage : au moindre doute, on floute. */
export const MOTIFS_IMAGE = Object.freeze(
  [...MOTIFS, { source: CARTE.source, drapeaux: '' }, { source: IBAN.source, drapeaux: '' }]
    .map(({ source, drapeaux }) => ({ source, drapeaux })),
);
const PARAMETRE = /pass|secret|token|jeton|key|auth|session|sid|csrf|xsrf|code|state|signature|\bsig\b|credential/i;

/** En-têtes transmis tels quels ; tout autre en-tête voit sa valeur masquée. */
const ENTETES_CLAIRS = new Set([
  'accept', 'accept-encoding', 'accept-language', 'access-control-allow-credentials',
  'access-control-allow-headers', 'access-control-allow-methods', 'access-control-allow-origin',
  'access-control-max-age', 'age', 'allow', 'cache-control', 'connection', 'content-disposition',
  'content-encoding', 'content-language', 'content-length', 'content-security-policy',
  'content-security-policy-report-only', 'content-type', 'cross-origin-embedder-policy',
  'cross-origin-opener-policy', 'cross-origin-resource-policy', 'date', 'expires', 'last-modified',
  'origin', 'permissions-policy', 'pragma', 'referrer-policy', 'retry-after', 'server',
  'strict-transport-security', 'transfer-encoding', 'user-agent', 'vary', 'x-content-type-options',
  'x-frame-options', 'x-powered-by',
]);

export function luhn(/** @type {string} */ texte) {
  const n = texte.replace(/\D/g, '');
  let somme = 0;
  for (let i = 0; i < n.length; i++) {
    let c = Number(n[n.length - 1 - i]);
    if (i % 2) c = c > 4 ? c * 2 - 9 : c * 2;
    somme += c;
  }
  return somme % 10 === 0;
}

export function ibanValide(/** @type {string} */ texte) {
  const n = texte.replace(/ /g, '');
  if (n.length < 15 || n.length > 34) return false;
  let reste = 0;
  for (const c of n.slice(4) + n.slice(0, 4)) {
    for (const d of parseInt(c, 36).toString()) reste = (reste * 10 + Number(d)) % 97;
  }
  return reste === 1;
}

/** Applique le masquage et tient le compte de ce qui a été retiré. */
export class Masqueur {
  /** @type {Record<string, number>} */
  types = {};

  get total() {
    return Object.values(this.types).reduce((a, b) => a + b, 0);
  }

  /** @param {string} nom */
  #noter(nom) {
    this.types[nom] = (this.types[nom] ?? 0) + 1;
  }

  /** @param {string} brut */
  texte(brut) {
    if (!brut) return brut;
    let t = brut;
    for (const m of COMPILES) {
      t = t.replace(m.expression, (tout, ...groupes) => {
        this.#noter(m.nom);
        return (m.remplace ?? MARQUE).replace('$1', () => String(groupes[0]));
      });
    }
    t = t.replace(CARTE, (n) => (luhn(n) ? (this.#noter('carte'), MARQUE) : n));
    return t.replace(IBAN, (n) => (ibanValide(n) ? (this.#noter('IBAN'), MARQUE) : n));
  }

  /** @param {string} brut */
  adresse(brut) {
    let u;
    try {
      u = new URL(brut);
    } catch {
      return this.texte(brut);
    }
    if (u.protocol === 'data:' || u.protocol === 'blob:') return u.protocol + '…';
    if (u.username || u.password) {
      u.username = '';
      u.password = '';
      this.#noter('identifiants');
    }
    let recherche = '';
    if (u.search) {
      const parties = u.search.slice(1).split('&').map((p) => {
        const i = p.indexOf('=');
        if (i < 0 || !PARAMETRE.test(p.slice(0, i)) || i === p.length - 1) return p;
        this.#noter('paramètre');
        return p.slice(0, i + 1) + MARQUE;
      });
      recherche = '?' + parties.join('&');
    }
    const ancre = /[=]/.test(u.hash) ? '#' + MARQUE : u.hash;
    if (ancre !== u.hash) this.#noter('paramètre');
    return this.texte(u.origin + u.pathname + recherche + ancre);
  }

  /** @param {Record<string, string>} entetes */
  entetes(entetes) {
    /** @type {Record<string, string>} */
    const sortie = {};
    for (const [nom, valeur] of Object.entries(entetes)) {
      if (ENTETES_CLAIRS.has(nom.toLowerCase())) {
        sortie[nom] = this.texte(String(valeur));
      } else {
        sortie[nom] = MARQUE;
        this.#noter('en-tête');
      }
    }
    return sortie;
  }
}

/**
 * Masque un paquet entier. L'image est traitée dans la page, avant la prise de vue.
 * @param {import('../../../types/situlab').Paquet} p
 * @returns {import('../../../types/situlab').Paquet}
 */
export function masquerPaquet(p) {
  const m = new Masqueur();
  const sortie = {
    ...p,
    adresse: m.adresse(p.adresse),
    titre: m.texte(p.titre),
    vue: { ...p.vue, texte: masquerLiens(p.vue.texte, m) },
    console: p.console.map((c) => ({
      ...c,
      texte: m.texte(c.texte),
      source: c.source ? m.adresse(c.source) : '',
      pile: m.texte(c.pile),
    })),
    reseau: p.reseau.map((r) => ({
      ...r,
      adresse: m.adresse(r.adresse),
      ...(r.requete ? { requete: masquerEchange(r.requete, m) } : {}),
      ...(r.reponse ? { reponse: masquerEchange(r.reponse, m) } : {}),
    })),
  };
  sortie.masquage = { total: m.total, types: m.types, zones: p.masquage.zones };
  return sortie;
}

/** @param {{ entetes: Record<string, string>, corps: string }} e @param {Masqueur} m */
const masquerEchange = (e, m) => ({ entetes: m.entetes(e.entetes), corps: m.texte(e.corps) });

/** Les liens du texte structuré passent par le masquage d'adresse. @param {string} t @param {Masqueur} m */
const masquerLiens = (t, m) =>
  m.texte(t.replace(/\]\((https?:[^)\s]+)\)/g, (_, u) => '](' + m.adresse(u) + ')'));
