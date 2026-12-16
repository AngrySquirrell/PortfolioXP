/**
 * Configuration centrale du portfolio Windows XP.
 * Modifie `userName`, `userSubtitle`, `userAvatarUrl`, `links` et les favoris IE ici.
 */
export interface AppConfig {
  userName: string;
  userSubtitle: string;
  userAvatarUrl: string;
  siteTitle: string;
  links: {
    githubUrl: string;
    linkedinUrl: string;
  };
  internetExplorer: {
    homeUrl: string;
    favorites: Array<{
      id: string;
      label: string;
      url: string;
      description: string;
      externalOnly?: boolean;
    }>;
  };
}

const githubUrl =
  import.meta.env.VITE_GITHUB_URL ?? "https://github.com/AngrySquirrell";
const linkedinUrl =
  import.meta.env.VITE_LINKEDIN_URL ??
  "https://www.linkedin.com/in/guillaume-maugin/";

export const APP_CONFIG: AppConfig = {
  userName: "Guillaume Maugin",
  userSubtitle: "",
  userAvatarUrl: "/images/avatar.jpg",
  siteTitle: "Portfolio XP — Guillaume Maugin",
  links: {
    githubUrl,
    linkedinUrl,
  },
  internetExplorer: {
    homeUrl: "xp://accueil",
    favorites: [
      {
        id: "github-profile",
        label: "GitHub",
        url: githubUrl,
        description:
          "Profil GitHub et dépôts publics (ouverture dans un nouvel onglet)",
        externalOnly: true,
      },
      {
        id: "google-search",
        label: "Google",
        url: "https://google.com",
        description:
          "Moteur de recherche Google (ouverture dans un nouvel onglet)",
        externalOnly: true,
      },
      {
        id: "mdn-docs",
        label: "MDN Web Docs",
        url: "https://developer.mozilla.org/fr/",
        description: "Documentation web de référence (HTML, CSS, JavaScript)",
        externalOnly: true,
      },
    ],
  },
};
