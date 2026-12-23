import { DOC_FILES } from 'virtual:doc-manifest';
import { PERSONAL_PROJECTS } from '../config/projectsConfig';
import { DESKTOP_SHORTCUTS } from '../context/WindowManagerContext';
import type { ClippyCommand } from '../types/clippy';
import type { AppId } from '../types/desktop';

interface CommandActions {
  openApp: (id: AppId, itemId?: string) => void;
  closeWindow: (id: AppId) => void;
  minimizeAll: () => void;
}

function normalize(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\.(md|doc)$/, '');
}

function findAppId(target: string): AppId | undefined {
  const shortcut = DESKTOP_SHORTCUTS.find((item) => item.kind === 'app' && item.id === target);
  return shortcut?.id as AppId | undefined;
}

/** Lien proposé par Clippy. Il exige un clic : un onglet ouvert après l'attente de l'IA serait bloqué. */
export function getClippyLink(command?: ClippyCommand | null) {
  if (command?.type !== 'open_link') return undefined;
  return DESKTOP_SHORTCUTS.find((item) => item.kind === 'external' && item.id === command.target);
}

/** Exécute une commande de Clippy. Une cible inconnue est ignorée, ou ouvre le dossier concerné. */
export function runClippyCommand(command: ClippyCommand, actions: CommandActions): void {
  const wanted = normalize(command.target);
  switch (command.type) {
    case 'open_app': {
      const appId = findAppId(command.target);
      if (appId) actions.openApp(appId);
      break;
    }
    case 'close_app': {
      const appId = findAppId(command.target);
      if (appId) actions.closeWindow(appId);
      break;
    }
    case 'open_project': {
      const project = PERSONAL_PROJECTS.find(({ id, title, shortLabel }) =>
        [id, title, shortLabel].some((name) => normalize(name) === wanted),
      );
      actions.openApp('projets', project?.id);
      break;
    }
    case 'open_doc':
      actions.openApp('doc', DOC_FILES.find(({ id }) => normalize(id) === wanted)?.id);
      break;
    case 'minimize_all':
      actions.minimizeAll();
      break;
    case 'open_link':
      // Affiché dans la bulle, voir `getClippyLink`.
      break;
  }
}
