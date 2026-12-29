# Politique de sécurité

© 2026 APCOM Solutions SA, licence Apache 2.0.

## Signaler une vulnérabilité

Merci de ne pas ouvrir d'issue publique. Écrire à **gregory.liand@apcom.ch** avec une description, les étapes de reproduction, la version et l'impact estimé.

## Règles tenues par le code

- **Rien sans décision.** Sans autorisation enregistrée, l'agent doit demander. Fermer la fenêtre ou ne pas répondre vaut refus.
- **Le refus l'emporte**, y compris après une redirection. L'autorisation est revérifiée après la lecture et avant l'envoi.
- **Domaine exact.** Autoriser `exemple.ch` ne couvre ni `lab.exemple.ch`, ni un autre port.
- **L'agent demande, il n'accorde jamais.** Seules les vues de l'extension peuvent enregistrer une décision.
- **Aucun accès réseau.** La politique de contenu interdit toute connexion ; l'extension ne parle qu'à SituLab, par messagerie native.
- **Identité vérifiée des deux côtés.** La clé privée du navigateur n'est pas extractible. Si la clé de SituLab change, la liaison s'arrête.
- **Rien de votre navigation ne part** : une page non partagée n'est ni signalée, ni inscrite au journal de SituLab.
- **Le relevé ne vit qu'en mémoire**, pour les pages où le diagnostic est autorisé, et disparaît avec l'onglet. Celui d'un accord « une fois » se limite au site accordé et s'efface après la lecture.

## Permissions

| Permission | Raison |
|---|---|
| `<all_urls>`, `scripting` | Lire la page que vous autorisez. Aucune adresse n'est connue d'avance. |
| `tabs`, `tabGroups` | Ouvrir dans le groupe « Agent », tenir l'icône de chaque onglet. |
| `webRequest` | Relever les requêtes des pages en diagnostic. Aucune n'est modifiée. |
| `debugger` | Diagnostic complet et image d'un onglet en arrière-plan. Chromium affiche sa barre. |
| `nativeMessaging` | Parler à SituLab. |
| `storage`, `alarms` | Garder vos décisions et les faire expirer. |

## Limites connues

- Le masquage reconnaît des formes : jetons courants, champs nommés, cartes et IBAN valides. Un secret sans forme reconnaissable, ou séparé de son libellé dans un tableau, peut passer.
- L'image montre ce qui est à l'écran, valeurs de formulaire ordinaires comprises. Seules les zones reconnues comme sensibles sont floutées. L'attribut `data-situlab-masque` permet à un site de désigner les siennes.
- Le contenu d'une page peut chercher à influencer l'agent. Chaque envoi rappelle qu'il s'agit d'une donnée à examiner ; la décision reste à l'agent et à vous.
- Dans une application à page unique, les messages de console relevés sur un domaine autorisé peuvent provenir d'une sous-page refusée visitée sans rechargement.
- Un programme qui contrôle déjà votre compte système n'est pas arrêté par l'extension.
