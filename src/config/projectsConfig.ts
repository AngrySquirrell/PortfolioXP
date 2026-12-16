import { APP_CONFIG } from './appConfig';

export type ProjectStatus = 'Terminé' | 'En cours' | 'Prototype';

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
    id: 'portfolio-xp',
    title: 'Portfolio Windows XP',
    shortLabel: 'PortfolioXP',
    summary: 'Bureau Windows XP Luna interactif avec fenêtres, sons système et mini-jeu 3D.',
    description:
      "Reproduction interactive de l'environnement Windows XP dans le navigateur : gestionnaire de fenêtres déplaçables et redimensionnables, barre des tâches, visionneuse PDF, lecteur Markdown en lecture seule et scène 3D Three.js.",
    stack: ['React 19', 'TypeScript', 'Mantine 7', 'SCSS Modules', 'Three.js'],
    year: '2026',
    status: 'Terminé',
    repoUrl: APP_CONFIG.links.githubUrl,
    highlights: [
      'Gestionnaire de fenêtres complet (drag, resize, réduction, agrandissement)',
      'Dossier `doc` alimenté automatiquement par des fichiers Markdown dans `public/doc/`',
      'Dossier `projets` extensible via une configuration dédiée',
    ],
  },
  {
    id: 'projet-exemple',
    title: 'Projet personnel (exemple)',
    shortLabel: 'MonProjet',
    summary: 'Emplacement prêt à personnaliser pour présenter un autre projet personnel.',
    description:
      'Modifiez ou dupliquez cette entrée dans `src/config/projectsConfig.ts` pour ajouter vos projets personnels (applications web, outils CLI, jeux, expériences 3D, etc.).',
    stack: ['TypeScript', 'Node.js', 'Vite'],
    year: '2026',
    status: 'En cours',
    repoUrl: APP_CONFIG.links.githubUrl,
    highlights: [
      'Ajoutez un objet dans `PERSONAL_PROJECTS` pour le voir apparaître automatiquement',
      'Renseignez `repoUrl` et `demoUrl` pour activer les liens directs',
    ],
  },
];
