# Journal des modifications

Format : [Keep a Changelog](https://keepachangelog.com/fr/). Versions : [SemVer](https://semver.org/lang/fr/).

## [0.1.1] - 2026-12-29, version ALPHA

### Corrigé

- Diagnostic partiel et console vide après un accord « une fois ». La page est désormais relevée dès son ouverture, y compris après une redirection vers un autre site.
- Erreurs survenues au démarrage d'une page, parfois absentes du diagnostic : la lecture attend 1,2 seconde après le chargement, au lieu de 0,4.
- Message de console compté deux fois quand une page était suivie à double titre.

### Modifié

- Présentation du dépôt, guide de contribution et code de conduite.
- Archive accompagnée de la licence, reproductible et signée par apcom.

### Sécurité

- Le relevé d'un accord « une fois » se limite au site accordé et s'efface après la lecture.

## [0.1.0] - 2026-12-29, version ALPHA, non publiée

Première version. Lecture seule.

### Ajouté

- Appairage avec SituLab par messagerie native : clés ECDSA, code à six chiffres, accord dans SituLab.
- Partage d'une page par l'utilisateur, avec rechargement proposé si le diagnostic est partiel.
- Demande d'une adresse par un agent, dans une fenêtre dédiée, refusée après une minute sans réponse.
- Autorisations et refus par page ou par domaine, avec ou sans durée.
- Groupe d'onglets « Agent ».
- Diagnostic simple et diagnostic complet.
- Masquage des secrets dans le texte, la console, le réseau et l'image.
- Icône par onglet, étapes en direct, journal local.
- Hôte d'essai et parcours automatiques dans Grand-Désert.
