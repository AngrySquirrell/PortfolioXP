# Hycoon : jeu de gestion industrielle multijoueur dans le navigateur

**Hycoon** est un jeu *idle / factory-building* multijoueur qui se joue dans le navigateur. Chaque joueur bâtit sa
colonie : il pose des mines et des usines, chaîne les ressources brutes vers des produits de plus en plus élaborés
(titane → cuivre et silicium → électronique, eau → bois → nourriture...) et améliore ses bâtiments, soit pour le
rendement, soit pour l'écologie (pollution). Un **arbre de quêtes** débloque peu à peu les nouveaux bâtiments, et un
**score** classe les joueurs.

La production tourne côté serveur, **une fois par seconde**, et l'interface se met à jour en temps réel.

---

## Fonctionnalités

- **Carte interactive** : les bâtiments sont des nœuds qu'on déplace librement sur une carte (React Flow).
- **Chaînes de production** : chaque bâtiment consomme des *inputs* et produit des *outputs*. Si les inputs manquent,
  il s'arrête.
- **Améliorations** sur deux axes, *efficiency* et *ecology*, avec un coût qui croît à chaque niveau.
- **Overclock** : on règle la cadence d'un bâtiment, au prix d'une consommation plus forte.
- **Arbre de quêtes** en deux branches, industrielle et organique, qui se rejoignent en fin de partie. Il est affiché
  sous forme de graphe orienté, mis en page automatiquement (dagre).
- **Score** : il combine les ressources stockées (courbe logarithmique, ou exponentielle pour la pollution) et les
  bâtiments possédés.
- **Panneau d'administration en jeu** : on y modifie les bâtiments, les ressources, leurs coûts et leurs icônes, et on
  teste les endpoints du serveur, le tout à chaud.

## Stack technique

| Couche | Technologies |
|---|---|
| **Front-end** | React 18, TypeScript, Vite, Mantine UI, React Flow + dagre, React Router, socket.io-client |
| **Serveur de jeu** | Node.js 20, TypeScript (ESM), Socket.IO 4, SDK JavaScript de PocketBase |
| **Base de données / BaaS** | PocketBase (SQLite) : comptes, données, stockage des icônes, temps réel (SSE), règles d'accès par collection |
| **Infra** | Docker et Docker Compose, Nginx en reverse proxy (SPA + `/pb` + `/socket.io` sur une seule origine), migrations PocketBase versionnées |

## Architecture

```
            ┌──────────────────────── frontend (nginx) ─────────────────────────┐
 navigateur►│  /            SPA React (build Vite)                               │
            │  /pb/*      ──► PocketBase   auth, données, temps réel, admin      │
            │  /socket.io ──► serveur Node  actions de jeu + tick de 1 s         │
            └────────────────────────────────────────────────────────────────────┘
                              serveur Node ──► PocketBase (compte admin)
```

Les responsabilités sont réparties clairement :

- **PocketBase** est la source de vérité persistante. Les règles d'accès limitent un joueur à **la lecture de ses
  propres données** : toute écriture qui touche la logique du jeu passe par le serveur.
- **Le serveur Node** est autoritaire. Il valide chaque action (coût, ressources disponibles, déblocages), garde en
  mémoire l'état des joueurs connectés et calcule la production à chaque tick.
- **Le client** ne fait qu'afficher et envoyer des intentions (« construire », « améliorer », « valider la quête »).
  Il reçoit les mises à jour par les abonnements temps réel de PocketBase et par des notifications Socket.IO.

Les données du jeu (bâtiments, ressources, quêtes) sont **pilotées par la base**, pas codées en dur. On équilibre ou
on ajoute du contenu depuis le panneau d'admin, sans redéployer : le serveur se tient à jour en s'abonnant aux
changements.

## Design patterns

### Command + file d'exécution par joueur (Command Queue)

C'est le cœur du serveur. Chaque événement Socket.IO est **encapsulé dans une commande**, une closure qui contient
l'action et ses paramètres, puis placé dans une **file FIFO propre à la connexion du joueur**. Les commandes d'un même
joueur s'exécutent donc **une par une, dans l'ordre**, même si elles sont asynchrones (appels à la base).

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

**Problème résolu** : sans cette file, un joueur qui clique deux fois très vite sur « construire » déclencherait deux
vérifications de ressources en parallèle. Les deux réussiraient avant que la première débite le stock, et le joueur
paierait une seule fois pour deux bâtiments. La file supprime cette *race condition* sans verrou ni transaction.

Autre bénéfice : tous les endpoints ont la même signature `(params, context, callback)` et sont déclarés dans une
**table de dispatch**. Ajouter une action de jeu revient à écrire une fonction et à l'enregistrer.

### Observer : synchronisation temps réel

- **Côté serveur**, le catalogue des bâtiments et ressources est mis en cache dans une `Map` en mémoire et **s'abonne**
  aux changements de la collection PocketBase. Une modification faite dans l'admin s'applique tout de suite, sans
  redémarrage.
- **Côté client**, un hook générique `useSubscribe<T>()` charge une collection, s'abonne à ses événements
  (`create` / `update` / `delete`) et tient l'état React à jour. On peut fournir son propre handler ou forcer un
  rechargement complet.

### Provider / contextes React découpés

L'état du joueur est exposé par plusieurs **contextes React distincts** et mémoïsés : identité, ressources (qui
changent chaque seconde), revenus, quêtes et déblocages (qui changent rarement). Un composant qui n'affiche que l'arbre
de quêtes n'est donc pas re-rendu à chaque tick de production.

## Ce que le projet m'a appris

- Concevoir un **serveur autoritaire** pour un jeu multijoueur, et ne jamais faire confiance au client.
- Gérer la **concurrence en JavaScript asynchrone** sans primitives de verrouillage.
- Tirer parti d'un **BaaS (PocketBase)** pour l'auth, le stockage et le temps réel, tout en gardant la logique métier
  dans un service dédié.
- **Optimiser le rendu React** d'une interface mise à jour en continu (découpage des contextes, mémoïsation).
- **Conteneuriser** une application en trois services derrière un reverse proxy, avec un schéma de base versionné par
  migrations.
