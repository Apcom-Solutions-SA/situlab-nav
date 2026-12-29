# Contribuer à SituLab pour Grand-Désert

## Avant de commencer

- Node 24.
- Le code, les commentaires et les textes sont en **français**.
- Le code livré est le code écrit : modules JavaScript natifs, types en JSDoc, aucune compilation.

## Contrôles, tous bloquants

```bash
npm ci
npm run controle    # types, lint, tests unitaires
npm audit --audit-level=high
```

Sous Windows, avec Grand-Désert installé, ajouter `npm run essai` : parcours complets, dans un profil jetable.

Toute nouveauté s'accompagne de ses **tests**.

## Flux de travail

1. Forker, créer une branche `work/<sujet>` courte et ciblée.
2. Commits **petits et logiques**, messages clairs (quoi et pourquoi).
3. Contrôles au vert.
4. Ouvrir une demande de fusion qui décrit le changement et la vérification effectuée.

Un changement du protocole touche aussi SituLab : [`docs/PROTOCOLE.md`](docs/PROTOCOLE.md) et `tests/unitaires/vecteurs.json` changent ensemble.

## Sécurité et secrets

- **Aucun secret** dans le dépôt : jeton, clé, mot de passe.
- Une **vulnérabilité** se signale en privé ([`SECURITY.md`](SECURITY.md)), jamais en issue publique.

## Licence

En contribuant, vous acceptez que votre contribution soit distribuée sous la licence du projet (**Apache-2.0**, [`LICENSE`](LICENSE) et [`NOTICE`](NOTICE)).
