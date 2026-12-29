# SituLab pour Grand-Désert

[![ci](https://github.com/Apcom-Solutions-SA/situlab-nav/actions/workflows/ci.yml/badge.svg)](https://github.com/Apcom-Solutions-SA/situlab-nav/actions/workflows/ci.yml)

**Vos agents demandent une page web, vous décidez.** Extension du navigateur [Grand-Désert](https://grand-desert.ch), reliée au [SituLab](https://github.com/Apcom-Solutions-SA/situlab) de votre poste. Elle transmet la vue et le diagnostic d'une page. Lecture seule.

> © 2026 APCOM Solutions SA, licence Apache 2.0

<table>
<tr>
<td width="50%" valign="top"><img src="docs/img/demande.png" alt="Fenêtre de demande : adresse, raison, projet, portée, durée, puis autoriser ou refuser"><br><sub><b>Demande</b> : l'agent donne l'adresse et sa raison.</sub></td>
<td width="50%" valign="top"><img src="docs/img/panneau.png" alt="Panneau de l'extension : accès en cours, partage de la page, étapes du partage"><br><sub><b>Panneau</b> : l'accès en cours, le partage et ses étapes.</sub></td>
</tr>
</table>

## Télécharger

| | |
|---|---|
| Où | [grand-desert.ch](https://grand-desert.ch), depuis Grand-Désert. Mise en ligne en préparation |
| Navigateur | Grand-Désert, Windows et Linux |
| SituLab | 1.26 ou plus récent |

## Trois modes

| Mode | Déroulement |
|---|---|
| Vous partagez | Panneau, contenu, envoi. L'agent lit le partage dans SituLab |
| L'agent demande | Adresse et raison affichées. Sans réponse en 60 secondes, c'est refusé |
| Vous autorisez d'avance | Une page ou un domaine, 1 heure, 8 heures ou sans limite |

## Ce que l'agent reçoit

| Contenu | Détail |
|---|---|
| Vue | Texte de la page. Image sur demande |
| Diagnostic | Vue, erreurs de console, requêtes réseau |
| Diagnostic complet | En-têtes et contenus des échanges en plus. La page est rechargée, la barre de débogage s'affiche, votre accord est demandé à chaque fois |

Mots de passe, jetons, cartes, IBAN et en-têtes sensibles sont masqués avant l'envoi.

## Vos décisions

- Un refus l'emporte sur toute autorisation.
- Un domaine autorisé ne couvre pas ses sous-domaines.
- Les pages ouvertes par l'agent vont dans un groupe « Agent ». Vos onglets ne bougent pas.
- SituLab verrouillé : le dialogue est fermé. Ce réglage se change dans SituLab.
- Les 300 derniers faits restent lisibles dans l'extension.

![Page Autorisations : une page refusée et un domaine autorisé](docs/img/autorisations.png)

## Relier à SituLab

1. Ouvrir SituLab, puis l'extension.
2. Cliquer « Appairer ce navigateur ».
3. Comparer le code affiché des deux côtés.
4. Entrer votre PIN dans SituLab. Il n'est plus demandé ensuite.

![Page Connexion : navigateur relié à SituLab](docs/img/connexion.png)

## Côté agent

En ligne de commande, ou par le serveur MCP de SituLab.

```bash
situlab nav page https://exemple.ch --intent "Contrôler le menu"
situlab nav page https://exemple.ch --diagnostic --intent "Trouver l'erreur du formulaire"
situlab nav share last
```

## Sécurité

L'extension n'ouvre aucune connexion réseau et ne parle qu'au SituLab du poste. Sans compte, sans serveur, sans télémétrie. Règles, permissions et limites : [`SECURITY.md`](SECURITY.md).

## Limites

- **Lecture seule.** L'extension ne clique pas et n'écrit pas dans une page.
- **Masquage par formes.** Un secret sans forme reconnaissable peut passer.
- **Diagnostic simple.** Certaines erreurs de console arrivent sans leur emplacement dans le code. Le diagnostic complet le donne.
- **Linux.** Non vérifié à ce jour.

## Développer

Modules JavaScript natifs, sans compilation ni dépendance livrée. Node 24.

```bash
npm ci
npm run controle    # types, lint, tests unitaires
npm run essai       # parcours complets dans Grand-Désert, Windows
npm run paquet      # archive de l'extension
```

| Document | Contenu |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Dossiers, état, parcours d'une demande |
| [`docs/PROTOCOLE.md`](docs/PROTOCOLE.md) | Échanges avec SituLab |
| [`CHANGELOG.md`](CHANGELOG.md) | Versions |

## Contribuer

Flux de travail et contrôles : [`CONTRIBUTING.md`](CONTRIBUTING.md). Règles : [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md). Une vulnérabilité se signale en privé, jamais en issue publique : [`SECURITY.md`](SECURITY.md).

## Licence

Logiciel libre sous licence Apache 2.0 : [`LICENSE`](LICENSE) et [`NOTICE`](NOTICE). « SituLab », « Grand-Désert » et leurs logos sont des marques d'APCOM Solutions SA, non couvertes par la licence (section 6, « Trademarks »).
