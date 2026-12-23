# 🌳 AppyBonsai

> Application mobile de gestion de collection de bonsaïs, disponible sur **iOS** et **Android**.

AppyBonsai accompagne les passionnés de bonsaï dans le suivi de leur collection : fiches détaillées pour chaque arbre, historique d'entretien, rappels de soins, galerie photo de l'évolution et gestion de tout le matériel associé (pots, roches, outils, tablettes, accessoires et plantes d'accompagnement *shitakusa*).

---

## ✨ Fonctionnalités principales

- **Gestion de collection** : bonsaïs, pots, roches, outils, tablettes, accessoires et *shitakusa*, chacun avec sa fiche, ses photos et son historique.
- **Événements et rappels** : planification des soins (rempotage, taille, arrosage…), classés en *à venir*, *en retard* et *passés*, avec notifications locales par canal.
- **Galerie photo** : suivi visuel de l'évolution des arbres, lecture des dates EXIF, recadrage et compression avant envoi.
- **Données botaniques** : base d'espèces et de cultivars, styles de bonsaï, substrats, mycorhizes, zones de rusticité USDA et climat de Köppen déterminé à partir de la géolocalisation.
- **Calculateur de substrat** : outil d'aide à la préparation des mélanges.
- **Groupes** : organisation personnalisée de la collection.
- **Transfert d'objets entre utilisateurs** : vente ou don d'un arbre avec tout son historique via un code d'échange.
- **Statistiques** : vue d'ensemble et suivi chiffré de la collection.
- **Modèle freemium** : abonnement premium par achat intégré (App Store / Google Play) et codes promotionnels.
- **Authentification** : connexion par email ou OAuth2 (Google, Apple, Facebook…).
- **Application multilingue** : interface traduite en 60 langues, avec traductions gérées dynamiquement côté serveur.

---

## 🛠️ Stack technique

### Mobile

| Domaine | Technologies |
|---|---|
| **Framework** | **React Native 0.81**, **React 19**, **Expo SDK 54** (dev client, builds natifs) |
| **Langage** | **TypeScript** |
| **Navigation** | React Navigation 7 (native stack + bottom tabs) |
| **UI** | React Native Elements, composants maison, `expo-image` |
| **Médias** | `expo-camera`, `expo-image-picker`, `expo-image-manipulator`, `expo-file-system`, `expo-sharing` |
| **Notifications** | `expo-notifications` (canaux Android, rappels planifiés) |
| **Paiements** | `react-native-iap` (abonnements iOS / Android), Nitro Modules |
| **Auth** | `expo-auth-session`, `expo-web-browser` (OAuth2 par deeplink) |
| **Stockage local** | AsyncStorage |
| **Temps réel** | Server-Sent Events (`react-native-sse`) |

### Backend

| Domaine | Technologies |
|---|---|
| **BaaS** | **PocketBase** (auto-hébergé) : base de données, auth, fichiers, temps réel |
| **Logique serveur** | Hooks PocketBase en JavaScript (JSVM), ex. redirection OAuth2 vers l'application |
| **Accès aux données** | SDK PocketBase + `@hydevs/hypb` (hooks React pour PocketBase) |
| **API externes** | API climat Köppen (géolocalisation → zone climatique) |

### Outillage et livraison

| Domaine | Technologies |
|---|---|
| **Build & Déploiement** | **EAS Build / EAS Submit** : builds natifs et publication automatique sur les stores (`development`, `staging`, `production`) |
| **Configuration native** | **Expo Config Plugins** personnalisés (réglages natifs Android et Swift) |
| **Maintenance** | `patch-package` pour corriger des dépendances natives sans les forker |

---

## 🧩 Architecture et design patterns

### Organisation du code

```text
src/
├── components/
│   ├── globals/      # Composants réutilisables (formulaires, listes, images, modales…)
│   ├── layout/       # Header, Layout
│   ├── providers/    # Contextes React (traduction, premium, formulaires, navigation…)
│   └── routers/      # Navigation connectée / non connectée, tab navigator
├── pages/            # Un dossier par domaine : Bonsais, Pots, Rocks, Tools, Events, Settings…
├── scripts/          # Logique métier, hooks personnalisés, utilitaires
├── types/collections # Modèles TypeScript alignés sur le schéma PocketBase
└── styles/
```

### Patterns mis en œuvre

- **Provider / Context API** : l'état global (traduction, statut premium, options utilisateur, formulaires, transferts) est exposé par des providers React dédiés et consommé par des hooks (`usePremium()`, `useTranslate()`…), sans librairie de state management externe.
- **Custom Hooks** : la logique réutilisable est isolée dans des hooks (`useCanCreate` pour les limites du plan gratuit, `useIsPremium`, `useCacheCollection`, `useCachedSpecies`, `useDebounce`, `useFocusChanged`, `usePendingPurchases`…).
- **Cache-aside avec TTL** : `useCacheCollection` sert d'abord les données mises en cache localement (valides 1 h), puis les rafraîchit depuis l'API. L'application démarre plus vite et consomme moins de réseau pour les référentiels volumineux (espèces, cultivars).
- **Chunked Storage** : un « Gigantic Store » découpe les gros objets JSON en morceaux pour contourner la limite de taille par clé d'AsyncStorage.
- **Composants génériques par domaine** : les sept types d'objets (bonsaï, pot, roche, outil…) partagent la même structure (liste → fiche → formulaire → événements). Des composants génériques (`BaseEventsPage`, `ModelResume`, `EventList`, `AddObjectsModal`) évitent la duplication.
- **Retry avec délai** : les opérations critiques, comme le transfert de propriété d'un objet et de ses événements, passent par un utilitaire `retry()` qui relance les appels réseau en cas d'échec transitoire.
- **Feature gating (freemium)** : l'accès aux fonctionnalités dépend d'une combinaison abonnement IAP + codes promo + statistiques d'usage calculées côté serveur (vue `flat_stats`).
- **Routage conditionnel** : deux arbres de navigation distincts (utilisateur connecté et non connecté) sont choisis selon l'état d'authentification.
- **Gestion d'erreurs centralisée** : installation de handlers globaux au démarrage et remontée des erreurs (`reportError`).
- **Typage fort du modèle de données** : chaque collection PocketBase dispose de son modèle TypeScript, sécurisant les échanges client ↔ API.

---

## 🔐 Points techniques notables

- **OAuth2 par deeplink** : le flux OAuth2 a été repensé pour ne plus dépendre du canal temps réel du SDK. Un hook serveur PocketBase intercepte la redirection et renvoie le code vers l'application via le schéma `appybonsai://`, avec une page intermédiaire gérant le cas des applications natives (Facebook) qui interceptent la connexion.
- **Résilience réseau** : annulation des requêtes en cours lorsque l'application passe en arrière-plan, et mécanisme de *retry* sur les opérations sensibles.
- **Internationalisation dynamique** : les traductions sont stockées en base et mises en cache localement, avec repli sur la langue de l'appareil. Il est possible d'ajouter ou de corriger une langue sans republier l'application.
- **Achats intégrés** : gestion des achats en attente et synchronisation de l'état d'abonnement entre les stores et le backend.

---

## 📊 En chiffres

- **~36 000** lignes de TypeScript
- **7** types d'objets de collection et plus de **30** collections en base
- **60** langues prises en charge
- Publiée sur l'**App Store** et le **Google Play Store**
