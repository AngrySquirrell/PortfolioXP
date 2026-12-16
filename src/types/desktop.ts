export type AppId =
  | 'motivation'
  | 'cv'
  | 'ie'
  | 'keep-pushing'
  | 'projets'
  | 'doc'
  | 'credits';

export type ShortcutId = AppId | 'github' | 'linkedin';

export interface WindowPosition {
  x: number;
  y: number;
}

export interface WindowSize {
  width: number;
  height: number;
}

export interface WindowState {
  id: AppId;
  title: string;
  isOpen: boolean;
  isMinimized: boolean;
  isMaximized: boolean;
  zIndex: number;
  position: WindowPosition;
  size: WindowSize;
}

export interface DesktopShortcut {
  id: ShortcutId;
  label: string;
  kind: 'app' | 'external';
  externalUrl?: string;
}
