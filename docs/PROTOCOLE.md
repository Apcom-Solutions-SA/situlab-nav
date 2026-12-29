# Protocole situlab-nav, version 1

Référence commune à l'extension et à SituLab. Implémentation côté extension : `extension/src/commun/protocole.js`, `extension/src/fond/liaison.js`. Hôte d'essai : `outils/simulateur/hote.mjs`.

## Transport

Messagerie native de Chromium. Le navigateur lance l'hôte et lui parle par l'entrée et la sortie standard. Chaque message est un JSON UTF-8 précédé de sa longueur sur 32 bits, dans l'ordre du processeur (petit-boutiste sur x64 et ARM64).

| | Valeur |
|---|---|
| Nom de l'hôte | `ch.apcom.situlab` |
| Identifiant de l'extension | `nhlfemdnijmaphadoaaamkeleoaipokg` |
| Argument reçu par l'hôte | `chrome-extension://nhlfemdnijmaphadoaaamkeleoaipokg/` |
| Vers l'extension | 1 Mo par message au plus |
| Vers l'hôte | 64 Mio par message au plus |

La sortie standard ne porte que des messages du protocole. L'hôte s'arrête quand son entrée se ferme.

Manifeste de l'hôte :

```json
{
  "name": "ch.apcom.situlab",
  "description": "SituLab",
  "path": "C:\\Program Files\\SituLab\\situlab.exe",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://nhlfemdnijmaphadoaaamkeleoaipokg/"]
}
```

Windows : chemin du manifeste en valeur par défaut de `HKCU\Software\Chromium\NativeMessagingHosts\ch.apcom.situlab`. Linux : `~/.config/chromium/NativeMessagingHosts/ch.apcom.situlab.json`. macOS : `~/Library/Application Support/Chromium/NativeMessagingHosts/ch.apcom.situlab.json`.

## Enveloppe

```json
{ "v": 1, "id": "…", "methode": "…", "params": {} }
{ "v": 1, "id": "…", "ok": true, "resultat": {} }
{ "v": 1, "id": "…", "ok": false, "erreur": { "code": "…", "message": "…" } }
{ "v": 1, "evenement": "…", "params": {} }
```

Les deux côtés posent des requêtes, avec leurs propres identifiants. Un message d'une autre version ou mal formé est ignoré. Un champ inconnu est ignoré.

## Ouverture

L'extension parle la première.

### `bonjour` (extension vers SituLab, 15 s)

```json
{
  "protocole": 1,
  "extension": { "id": "nhlf…", "version": "0.1.0" },
  "navigateur": { "nom": "Grand-Désert", "version": "159" },
  "profil": { "id": "uuid", "nom": "Profil principal" },
  "clePublique": "base64url",
  "nonce": "base64url"
}
```

Réponse :

```json
{
  "situlab": { "version": "1.26.0" },
  "clePublique": "base64url",
  "nonce": "base64url",
  "appaire": true,
  "preuve": "base64url",
  "etat": { "session": "ouverte", "politique": "deverrouille" }
}
```

`appaire` vaut `true` si le profil est connu **avec cette clé publique**. `preuve` et `etat` ne sont présents que dans ce cas. Une version de protocole non prise en charge se refuse par `protocole-incompatible`, avec un message qui dit quoi mettre à jour.

### `prouver` (extension vers SituLab, 15 s)

`{ "preuve": "…" }`, réponse `{}`. Tant que cette preuve n'est pas vérifiée, SituLab n'envoie aucune requête et refuse les autres méthodes.

### `appairer` (extension vers SituLab, 130 s)

`{ "preuve": "…" }`. SituLab vérifie la preuve, affiche le code, le nom du profil et le navigateur, puis demande le PIN. Réponse : `{ "preuve": "…", "etat": { … } }`. Refus : `refuse`. Délai dépassé : `expire`.

## Cryptographie

- ECDSA sur P-256 avec SHA-256.
- Clé publique : point non compressé, 65 octets, en base64url sans remplissage.
- Signature : `r || s`, 64 octets, en base64url sans remplissage. En Go, `ecdsa.Sign` puis `FillBytes` sur 32 octets pour chaque entier ; le format ASN.1 n'est pas accepté.
- Nonce : 32 octets aléatoires, nouveaux à chaque `bonjour`, en base64url sans remplissage.
- Texte signé, en UTF-8 : `situlab-nav|1|<rôle>|<profil.id>|<nonce extension>|<nonce SituLab>`. Le rôle vaut `situlab` ou `extension` selon le signataire.
- Code d'appairage : `SHA-256("code|<clé extension>|<clé SituLab>|<nonce extension>|<nonce SituLab>")`, quatre premiers octets lus en gros-boutiste non signé, modulo 1 000 000, sur six chiffres avec zéros en tête. Clés et nonces sont pris dans leur forme base64url.

Vecteur de contrôle : voir `tests/unitaires/vecteurs.json`.

## Évènements de SituLab

| Évènement | Paramètres | Quand |
|---|---|---|
| `etat` | `session` : `ouverte`, `verrouillee` ; `politique` : `toujours`, `deverrouille`, `jamais` | À chaque changement de l'un ou de l'autre |
| `revoque` | `{}` | L'appairage est retiré dans SituLab |

Le dialogue est ouvert si la politique vaut `toujours`, ou si elle vaut `deverrouille` et que la session est ouverte.

## Requêtes de SituLab

### `page.obtenir` (240 s)

```json
{
  "demande": "uuid",
  "agent": { "nom": "Agent d’essai", "projet": "situlab-nav" },
  "raison": "Vérifier la correction du menu",
  "adresse": "https://exemple.ch/page",
  "contenu": "vue",
  "image": "auto",
  "complet": false
}
```

| Champ | Règle |
|---|---|
| `demande` | Obligatoire, 80 caractères au plus |
| `agent.nom`, `agent.projet` | 60 caractères au plus, affichés à l'utilisateur |
| `raison` | 240 caractères au plus, affichée à l'utilisateur |
| `adresse` ou `onglet` | L'un des deux. `onglet` vient de `onglets.lister` |
| `contenu` | `vue` ou `diagnostic` |
| `image` | `auto` : si l'onglet est affiché. `oui` : toujours, avec la barre de débogage pour un onglet en arrière-plan. `non` |
| `complet` | Diagnostic complet. Pose toujours la question et recharge la page |

Réponse : un paquet. Si l'utilisateur n'accorde que la vue, `contenu` vaut `vue` dans le paquet.

### `onglets.lister` (15 s)

Réponse : `[{ "onglet": 12, "adresse": "…", "titre": "…", "contenu": "vue", "affiche": true }]`. Seuls les onglets déjà autorisés y figurent.

### `demande.annuler` (15 s)

`{ "demande": "uuid" }`, réponse `{ "annulee": true }`. Retire une question en attente. Une lecture déjà commencée va à son terme.

## Autres requêtes de l'extension

| Méthode | Paramètres | Réponse | Délai |
|---|---|---|---|
| `partage.deposer` | Un paquet, `origine` : `partage` | `{}` une fois le partage conservé | 30 s |
| `journal.ajouter` | `id`, `date` (ms), `genre` (`partage`, `lecture`, `refus`, `liaison`), `hote`, `adresse` sans paramètres, `agent`, `texte` | `{}` | 15 s |
| `projet.resoudre` | `{ "origine": "https://exemple.ch" }` | `{ "depot": "…", "spoke": "…" }` ou `{}` | 15 s |

## Paquet

Type complet : `Paquet` dans `types/situlab.d.ts`.

| Champ | Contenu |
|---|---|
| `version`, `id`, `date` | 1, UUID, ISO 8601 |
| `origine`, `agent` | `partage` ou `agent` ; l'agent, ou `null` |
| `adresse`, `titre` | De la page lue, après redirection |
| `contenu`, `profondeur` | `vue` ou `diagnostic` ; `simple` ou `complet` |
| `partiel` | Vide, ou la raison pour laquelle le diagnostic est incomplet |
| `vue` | `texte` (proche de Markdown), `tronque`, `image` (URL `data:image/webp`) ou `null`, `imageAbsente` |
| `console` | `niveau`, `texte`, `source`, `ligne`, `colonne`, `pile`, `date`, `nombre` |
| `reseau` | `methode`, `adresse`, `genre`, `statut`, `duree`, `taille`, `erreur`, `cache`, `date`, et en complet `requete` et `reponse` |
| `contexte` | Langue, navigateur, fenêtre, défilement, temps de chargement |
| `masquage` | `total`, `types`, `zones` floutées |
| `avertissement` | Rappel que la page est une donnée. À transmettre à l'agent |

## Codes d'erreur

| Code | Sens |
|---|---|
| `refuse` | Refus de l'utilisateur, ou onglet non partagé |
| `expire` | Pas de réponse à temps |
| `annule` | Demande retirée par l'agent |
| `verrouille` | SituLab est verrouillé |
| `interdit` | Le réglage de SituLab interdit le dialogue |
| `non-appaire` | Appairage absent |
| `injoignable` | Liaison coupée |
| `adresse-invalide` | Autre chose que http ou https |
| `parametres-invalides`, `methode-inconnue` | Requête incorrecte |
| `trop-de-demandes` | Cinq questions en attente, ou question déjà posée |
| `chargement-impossible` | La page ne s'ouvre pas ou ne se lit pas |
| `page-changee` | La page a changé pendant la lecture. Rien n'est transmis |
| `saisie-en-cours` | Un formulaire commencé empêche le rechargement |
| `debogage-interrompu` | Barre de débogage fermée, ou onglet déjà débogué |
| `protocole-incompatible` | Versions trop éloignées |
| `interne` | Autre défaut |

## Reprise

Si l'hôte s'arrête, l'extension le relance après 1, 3, 10, puis 30 secondes, et une alarme repasse chaque minute.
