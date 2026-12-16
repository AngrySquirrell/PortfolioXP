# Notes d'architecture

Aperçu rapide des choix techniques du portfolio :

| Couche | Technologie | Notes |
|---|---|---|
| Interface | React 19 + TypeScript | Typage strict activé |
| Composants UI | Mantine 7 | Thème Luna personnalisé |
| Styles | SCSS Modules | Pas de Tailwind |
| Rendu 3D | Three.js / R3F | Chargement paresseux (`lazy`) |

## Exemple de bloc de code

```ts
export function formatDocName(fileName: string): string {
  return fileName.replace(/\.md$/i, '.doc');
}
```

- [x] Dossier `projets` configurable
- [x] Dossier `doc` en lecture seule avec parseur Markdown
- [x] Session ouverte sans mot de passe
