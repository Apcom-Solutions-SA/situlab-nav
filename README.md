<p align="center">
  <img src="extension/icones/situlab-128.png" alt="SituLab" width="88">
</p>

<h1 align="center">SituLab pour Grand-Désert</h1>

<p align="center">
  <b>Vos agents demandent une page web, vous décidez.</b><br>
  Extension du navigateur <a href="https://grand-desert.ch">Grand-Désert</a>, reliée au <a href="https://github.com/Apcom-Solutions-SA/situlab">SituLab</a> de votre poste.<br>
  Elle transmet la vue et le diagnostic d'une page. Lecture seule.
</p>

<p align="center">
  <a href="https://github.com/Apcom-Solutions-SA/situlab-nav/actions/workflows/ci.yml"><img src="https://github.com/Apcom-Solutions-SA/situlab-nav/actions/workflows/ci.yml/badge.svg" alt="ci"></a>
</p>

> [!IMPORTANT]
> **Version ALPHA**, pilote en cours. Des défauts sont possibles, le fonctionnement peut changer.
> L'extension demande [SituLab 1.26.1](https://github.com/Apcom-Solutions-SA/situlab/releases/latest) ou plus récent.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/img/demande.png" alt="Fenêtre de demande : adresse, raison, projet, portée, durée, puis autoriser ou refuser"><br><sub><b>Demande</b> : l'agent donne l'adresse et sa raison.</sub></td>
<td width="50%" valign="top"><img src="docs/img/panneau.png" alt="Panneau de l'extension : accès en cours et partage de la page"><br><sub><b>Panneau</b> : l'accès en cours et le partage de la page.</sub></td>
</tr>
</table>

## Télécharger

| | |
|---|---|
| Version | [0.1.1 ALPHA](https://github.com/Apcom-Solutions-SA/situlab-nav/releases/tag/v0.1.1) |
| Archive | [`situlab-nav-0.1.1.zip`](https://github.com/Apcom-Solutions-SA/situlab-nav/releases/download/v0.1.1/situlab-nav-0.1.1.zip), 85 Ko |
| Signature d'apcom | [`SHA256SUMS.txt`](https://github.com/Apcom-Solutions-SA/situlab-nav/releases/download/v0.1.1/SHA256SUMS.txt) et [`SHA256SUMS.txt.sig`](https://github.com/Apcom-Solutions-SA/situlab-nav/releases/download/v0.1.1/SHA256SUMS.txt.sig) |
| Navigateur | [Grand-Désert](https://grand-desert.ch), Windows et Linux |
| SituLab | [1.26.1](https://github.com/Apcom-Solutions-SA/situlab/releases/latest) ou plus récent, sur le même poste |

### Vérifier

Contrôlez l'archive avant de l'installer : une extension chargée à la main n'est pas vérifiée par le navigateur. Placer dans le même dossier l'archive, `SHA256SUMS.txt`, `SHA256SUMS.txt.sig` et la clé publique [`apcom.pub`](https://grand-desert.ch/apcom.pub).

```powershell
cmd /c "ssh-keygen -Y verify -f apcom.pub -I apcom -n file -s SHA256SUMS.txt.sig < SHA256SUMS.txt"
Get-FileHash .\situlab-nav-0.1.1.zip
```

Réponse attendue : `Good "file" signature for apcom`, puis une empreinte identique à celle de `SHA256SUMS.txt`, majuscules ou minuscules.

### Installer

1. Décompresser l'archive dans un dossier à conserver.
2. Ouvrir `chrome://extensions` dans Grand-Désert et activer le mode développeur. Le laisser actif.
3. « Charger l'extension non empaquetée », choisir le dossier.

Pas de mise à jour automatique : une nouvelle version se télécharge et se contrôle de la même façon.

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

<p align="center"><img src="docs/img/partage.png" alt="Étapes d'un partage : rechargement, lecture, image, diagnostic, masquage de deux éléments, envoi" width="440"></p>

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
- **Démarrage.** L'extension a manqué un démarrage lors d'essais automatisés, cause inconnue. Non reproduit avec l'installation décrite ici : 5 démarrages sur 5.
- **Linux.** À partir de SituLab 1.26.1. La liaison avec SituLab a été essayée sous Ubuntu 22.04. L'appairage et la lecture d'une page n'ont pas encore été essayés.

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

## Signaler un défaut

[Ouvrir une issue](https://github.com/Apcom-Solutions-SA/situlab-nav/issues) avec la version de l'extension, de Grand-Désert et de SituLab, et les étapes pour reproduire. Aucun secret, aucune capture privée.

## Contribuer

Flux de travail et contrôles : [`CONTRIBUTING.md`](CONTRIBUTING.md). Règles : [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md). Une vulnérabilité se signale en privé, jamais en issue publique : [`SECURITY.md`](SECURITY.md).

## Licence

Logiciel libre sous licence Apache 2.0 : [`LICENSE`](LICENSE) et [`NOTICE`](NOTICE). « SituLab », « Grand-Désert » et leurs logos sont des marques d'APCOM Solutions SA, non couvertes par la licence (section 6, « Trademarks »).

© 2026 APCOM Solutions SA, sous licence Apache 2.0.
