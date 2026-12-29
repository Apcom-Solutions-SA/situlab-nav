# Architecture

```
agent (CLI, MCP) ── SituLab (démon) ── hôte natif ── service worker ── page
                                                         │
                                                  chrome.storage ── vues
```

## Dossiers

| Dossier | Rôle |
|---|---|
| `extension/src/commun` | Fonctions pures : protocole, adresses, règles, masquage, phrases. Testées sans navigateur. |
| `extension/src/fond` | Service worker : liaison, demandes, lecture, relevés, icône. |
| `extension/src/page` | Relevé de console, injecté seulement où le diagnostic est autorisé. |
| `extension/src/vues` | Panneau, fenêtre de demande, réglages, et leurs composants. |
| `types` | Types partagés, vérifiés par `tsc` sur du JavaScript annoté. |
| `outils` | Hôte d'essai, agent d'essai, archive. |
| `tests` | Unitaires, et parcours dans un vrai navigateur. |

## Circulation de l'état

`magasin.js` est le seul point d'écriture, et ses écritures passent l'une après l'autre. Les vues lisent `chrome.storage` et se redessinent quand il change ; pour agir, elles envoient une commande à `commandes.js`.

| Zone | Contenu |
|---|---|
| `storage.local` | Décisions, journal, profil, appairage |
| `storage.session` | Liaison, demandes, activités, projets : effacés à la fermeture |
| IndexedDB | Clé privée non extractible |
| Mémoire du service worker | Relevés réseau |

## Une demande d'agent

1. `liaison.js` vérifie l'enveloppe, l'appairage et l'état de SituLab.
2. `lecture.js` consulte les règles, et pose la question si aucune ne couvre la demande.
3. `onglets.js` ouvre la page dans le groupe « Agent » et réserve l'onglet pendant la lecture.
4. Après chargement, l'adresse d'arrivée est réévaluée. Une redirection vers un autre lieu repose la question ; accordée avec diagnostic, la page est rechargée pour être relevée en entier.
5. `capture.js` lit le texte, l'image, le diagnostic, revérifie l'autorisation, puis masque.
6. `liaison.js` vérifie une dernière fois que SituLab est ouvert, et répond.

## Règles

`regles.js` évalue une adresse. L'accord est étroit : origine exacte, ou adresse exacte avec ses paramètres. Le refus est large : une page refusée couvre tout ce qui se trouve dessous.

## Ajouter

- Une méthode du protocole : nom dans `protocole.js`, traitement dans `index.js`, description dans `PROTOCOLE.md`, réponse dans l'hôte d'essai.
- Une action d'interface : une entrée dans `commandes.js`.
- Un motif de masquage : une ligne dans `masquage.js` et un cas de test. Il vaut aussitôt pour l'image.
