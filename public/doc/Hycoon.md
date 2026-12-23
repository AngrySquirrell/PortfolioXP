# 🏭 Hycoon

> Jeu de gestion industrielle (*idle / factory-building*) multijoueur dans le navigateur, avec simulation temps réel côté serveur.

**Hycoon** est un jeu multijoueur dans lequel chaque joueur bâtit sa colonie : il pose des mines et des usines, chaîne les ressources brutes vers des produits de plus en plus élaborés (titane → cuivre et silicium → électronique, eau → bois → nourriture…) et améliore ses bâtiments pour le rendement ou pour l'écologie (pollution). Un **arbre de quêtes** débloque progressivement les nouveaux bâtiments, et un **score** classe les joueurs.

La production tourne côté serveur **une fois par seconde**, et l'interface se met à jour en temps réel.

---

## ✨ Fonctionnalités principales

- **Carte interactive** : les bâtiments sont des nœuds déplaçables librement sur une carte (React Flow).
- **Chaînes de production** : chaque bâtiment consomme des *inputs* et produit des *outputs* ; si les *inputs* manquent, la production s'arrête.
- **Améliorations** : progression sur deux axes (*efficiency* et *ecology*), avec un coût croissant à chaque niveau.
- **Overclock** : réglage de la cadence d'un bâtiment, au prix d'une consommation plus élevée.
- **Arbre de quêtes** : deux branches (industrielle et organique) qui se rejoignent en fin de partie, affichées sous forme de graphe orienté mis en page automatiquement (`dagre`).
- **Score** : combinaison des ressources stockées (courbe logarithmique, ou exponentielle pour la pollution) et des bâtiments possédés.
- **Panneau d'administration en jeu** : modification à chaud des bâtiments, des ressources, de leurs coûts et de leurs icônes, et test direct des endpoints du serveur.

---

## 🛠️ Stack technique

### Front-end

| Domaine | Technologies |
|---|---|
| **Framework & UI** | **React 18**, **TypeScript**, **Vite**, **Mantine UI** |
| **Graphes & Carte** | **React Flow** + **dagre** |
| **Navigation** | React Router |
| **Temps réel** | `socket.io-client` |

### Backend & Base de données

| Domaine | Technologies |
|---|---|
| **Serveur de jeu** | **Node.js 20**, **TypeScript (ESM)**, **Socket.IO 4**, SDK JavaScript de PocketBase |
| **BaaS / Base de données** | **PocketBase (SQLite)** : comptes, données, stockage des icônes, temps réel (SSE), règles d'accès par collection |

### Infrastructure

| Domaine | Technologies |
|---|---|
| **Conteneurisation** | **Docker** et **Docker Compose** |
| **Reverse proxy** | **Nginx** (SPA + `/pb` + `/socket.io` sur une seule origine) |
| **Base de données** | Migrations PocketBase versionnées |

---

## 🧩 Architecture et design patterns

### Vue d'ensemble

```text
            ┌──────────────────────── frontend (nginx) ─────────────────────────┐
 navigateur►│  /            SPA React (build Vite)                               │
            │  /pb/*      ──► PocketBase   auth, données, temps réel, admin      │
            │  /socket.io ──► serveur Node  actions de jeu + tick de 1 s         │
            └────────────────────────────────────────────────────────────────────┘
                              serveur Node ──► PocketBase (compte admin)
```

Les responsabilités sont clairement réparties :

- **PocketBase** est la source de vérité persistante. Les règles d'accès limitent un joueur à **la lecture de ses propres données** : toute écriture touchant à la logique du jeu passe par le serveur.
- **Le serveur Node** est autoritaire. Il valide chaque action (coût, ressources disponibles, déblocages), conserve en mémoire l'état des joueurs connectés et calcule la production à chaque tick.
- **Le client** affiche l'état et envoie des intentions (« construire », « améliorer », « valider la quête »). Il reçoit les mises à jour via les abonnements temps réel de PocketBase et les notifications Socket.IO.

Les données du jeu (bâtiments, ressources, quêtes) sont **pilotées par la base** et non codées en dur : il est possible d'équilibrer ou d'ajouter du contenu depuis le panneau d'administration sans redéployer, le serveur se mettant à jour en s'abonnant aux changements.

### Patterns mis en œuvre

- **Command + file d'exécution par joueur (Command Queue)** : cœur du serveur. Chaque événement Socket.IO est encapsulé dans une commande (une closure contenant l'action et ses paramètres), puis placé dans une **file FIFO propre à la connexion du joueur**. Les commandes d'un même joueur s'exécutent ainsi **une par une, dans l'ordre**, même lorsqu'elles sont asynchrones (appels à la base). Tous les endpoints partagent la signature `(params, context, callback)` et sont déclarés dans une **table de dispatch** :

```ts
// endpointConstructor.ts : table des endpoints → commandes mises en file
const endpointConstructor = (context: context, socket: Socket) => {
    Object.keys(ends).forEach((key) => {
        const func = ends[key];
        socket.on(key, (params, callback) => {
            context.queue.enqueue(() => func(params, context, callback));
        });
    });
};
```

```ts
// Queue.ts : exécution séquentielle de tâches asynchrones
class Queue<T extends () => Promise<void>> {
    elements: T[] = [];
    current?: T = undefined;

    enqueue(func: T) {
        this.elements.push(func);
        if (!this.current) {
            this.current = this.elements[0];
            this.exec();
        }
    }

    async exec() {
        if (!this.current) return;
        await this.current();
        this.elements.shift();
        this.current = this.elements[0];
        this.exec();
    }
}
```

- **Observer (synchronisation temps réel)** : côté serveur, le catalogue des bâtiments et ressources est mis en cache dans une `Map` en mémoire et s'abonne aux changements de la collection PocketBase (toute modification dans l'admin s'applique immédiatement sans redémarrage). Côté client, le hook générique `useSubscribe<T>()` charge une collection, s'abonne à ses événements (`create` / `update` / `delete`) et maintient l'état React à jour.
- **Provider / contextes React découpés** : l'état du joueur est exposé via plusieurs contextes React distincts et mémoïsés (identité, ressources mises à jour chaque seconde, revenus, quêtes et déblocages), évitant qu'un composant comme l'arbre de quêtes soit re-rendu à chaque tick de production.

---

## 🔐 Points techniques notables

- **Suppression des *race conditions* sans verrou** : sans la file FIFO par joueur, un double clic rapide sur « construire » déclencherait deux vérifications de ressources en parallèle avant le débit du stock. La Command Queue élimine ce problème sans verrou ni transaction.
- **Serveur autoritaire et pilotage par la base** : séparation stricte entre l'affichage client et la validation serveur, couplée à un équilibrage à chaud depuis l'interface d'administration.
- **Optimisation du rendu React** : découpage fin des contextes et mémoïsation pour absorber une mise à jour continue toutes les secondes.
- **Conteneurisation multi-services** : orchestration de trois services derrière un reverse proxy Nginx sur une origine unique, avec schéma de base versionné par migrations.

---

## 💡 Ce que le projet m'a appris

- Concevoir un **serveur autoritaire** pour un jeu multijoueur et ne jamais faire confiance au client.
- Gérer la **concurrence en JavaScript asynchrone** sans primitives de verrouillage.
- Tirer parti d'un **BaaS (PocketBase)** pour l'authentification, le stockage et le temps réel, tout en conservant la logique métier dans un service dédié.
- **Optimiser le rendu React** d'une interface mise à jour en continu.
- **Conteneuriser** une application en trois services derrière un reverse proxy, avec un schéma de base versionné par migrations.
