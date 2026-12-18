import { APP_CONFIG } from "./appConfig";

export type ProjectStatus = "Terminé" | "En cours" | "Prototype";

export interface ProjectItem {
  /** Identifiant unique du projet. */
  id: string;
  /** Nom complet affiché dans la fiche détaillée. */
  title: string;
  /** Libellé court affiché sous l'icône dans le dossier `projets`. */
  shortLabel: string;
  /** Résumé en une phrase (affiché dans la vue Détails et le volet gauche). */
  summary: string;
  /** Description complète affichée à l'ouverture du projet. */
  description: string;
  /** Technologies principales utilisées. */
  stack: string[];
  /** Année ou période du projet. */
  year: string;
  /** État d'avancement. */
  status: ProjectStatus;
  /** Lien optionnel vers le dépôt source. */
  repoUrl?: string;
  /** Lien optionnel vers une démo en ligne. */
  demoUrl?: string;
  /** Points clés / fonctionnalités marquantes. */
  highlights?: string[];
}

/**
 * Liste des projets personnels affichés dans le dossier `projets`.
 *
 * Pour ajouter un nouveau projet perso :
 * ajoutez simplement un objet `ProjectItem` dans ce tableau.
 */
export const PERSONAL_PROJECTS: ProjectItem[] = [
  {
    id: "portfolio-xp",
    title: "Portfolio Windows XP",
    shortLabel: "PortfolioXP",
    summary:
      "Bureau Windows XP Luna interactif avec fenêtres, sons système et mini-jeu 3D.",
    description:
      "Reproduction interactive de l'environnement Windows XP dans le navigateur : gestionnaire de fenêtres déplaçables et redimensionnables, barre des tâches, visionneuse PDF, lecteur Markdown en lecture seule et scène 3D Three.js.",
    stack: ["React 19", "TypeScript", "Mantine 7", "SCSS Modules", "Three.js"],
    year: "2026",
    status: "Terminé",
    repoUrl: APP_CONFIG.links.githubUrl,
    highlights: [
      "Gestionnaire de fenêtres complet (drag, resize, réduction, agrandissement)",
      "Dossier `doc` alimenté automatiquement par des fichiers Markdown dans `public/doc/`",
      "Dossier `projets` extensible via une configuration dédiée",
    ],
  },
  {
    id: "appybonsai",
    title: "AppyBonsai",
    shortLabel: "AppyBonsai",
    summary:
      "Application mobile iOS et Android de gestion et de suivi de collection de bonsaïs.",
    description:
      "Application mobile cross-platform dédiée aux passionnés de bonsaï : fiches détaillées par arbre et matériel associé, rappels de soins, galerie photo avec lecture EXIF, données botaniques (USDA / climat de Köppen), transfert entre utilisateurs, modèle freemium par achats intégrés et interface traduite dynamiquement en 60 langues.",
    stack: ["React Native", "React 19", "TypeScript", "Expo", "PocketBase"],
    year: "2023",
    status: "En cours",
    highlights: [
      "Gestion de 7 types d'objets de collection et plus de 30 collections PocketBase (\~36 000 lignes de TypeScript)",
      "Authentification OAuth2 par deeplink, achats intégrés (App Store / Google Play) et internationalisation dynamique en 60 langues",
      "Architecture résiliente : cache-aside avec TTL, chunked storage pour AsyncStorage, retry sur opérations critiques",
    ],
  },
  {
    id: "hycoon",
    title: "Hycoon",
    shortLabel: "Hycoon",
    repoUrl: "https://github.com/Hydevs-Corp/ppOps",
    summary:
      "Jeu de gestion industrielle multijoueur dans le navigateur avec simulation temps réel côté serveur.",
    description:
      "Jeu idle / factory-building multijoueur dans le navigateur où chaque joueur bâtit sa colonie sur une carte interactive, gère des chaînes de production, améliore ses bâtiments (rendement et écologie) et progresse dans un arbre de quêtes. La simulation tourne côté serveur chaque seconde via Node.js, Socket.IO et PocketBase.",
    stack: [
      "React 18",
      "TypeScript",
      "Mantine UI",
      "React Flow",
      "Node.js",
      "Socket.IO",
      "PocketBase",
      "Docker",
    ],
    year: "2021",
    status: "Terminé",
    highlights: [
      "Serveur Node.js autoritaire avec tick de production toutes les secondes et file FIFO par joueur (Command Queue) anti-race condition",
      "Carte interactive (React Flow) et arbre de quêtes en graphe orienté (dagre) avec contextes React découpés",
      "Données de jeu pilotées par PocketBase avec synchronisation temps réel et déploiement conteneurisé derrière Nginx",
    ],
  },
  // {
  //   id: 'projet-exemple',
  //   title: 'Projet personnel (exemple)',
  //   shortLabel: 'MonProjet',
  //   summary: 'Emplacement prêt à personnaliser pour présenter un autre projet personnel.',
  //   description:
  //     'Modifiez ou dupliquez cette entrée dans `src/config/projectsConfig.ts` pour ajouter vos projets personnels (applications web, outils CLI, jeux, expériences 3D, etc.).',
  //   stack: ['TypeScript', 'Node.js', 'Vite'],
  //   year: '2026',
  //   status: 'En cours',
  //   repoUrl: APP_CONFIG.links.githubUrl,
  //   highlights: [
  //     'Ajoutez un objet dans `PERSONAL_PROJECTS` pour le voir apparaître automatiquement',
  //     'Renseignez `repoUrl` et `demoUrl` pour activer les liens directs',
  //   ],
  // },
];
