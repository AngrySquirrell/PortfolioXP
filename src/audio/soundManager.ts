import { useSyncExternalStore } from 'react';

/**
 * Gestionnaire des sons système façon Windows XP.
 * Les fichiers proviennent de `public/sounds`. Le volume et l'état muet
 * sont persistés dans le localStorage.
 */
export const XP_SOUNDS = {
  startup: 'Windows XP Startup.wav',
  shutdown: 'Windows XP Shutdown.wav',
  logon: 'Windows XP Logon Sound.wav',
  logoff: 'Windows XP Logoff Sound.wav',
  error: 'Windows XP Error.wav',
  exclamation: 'Windows XP Exclamation.wav',
  ding: 'Windows XP Ding.wav',
  balloon: 'Windows XP Balloon.wav',
  minimize: 'Windows XP Minimize.wav',
  restore: 'Windows XP Restore.wav',
  menu: 'Windows XP Menu Command.wav',
  navigate: 'Windows Navigation Start.wav',
  notify: 'Windows XP Notify.wav',
  tada: 'tada.wav',
} as const;

export type XpSoundName = keyof typeof XP_SOUNDS;

export interface SoundSettings {
  /** Volume entre 0 et 1. */
  volume: number;
  muted: boolean;
}

const STORAGE_KEY = 'portfolio_winxp_sound_settings';
const DEFAULT_SETTINGS: SoundSettings = { volume: 0.6, muted: false };

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SETTINGS.volume;
  return Math.min(1, Math.max(0, value));
}

function loadSettings(): SoundSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SoundSettings>;
    return {
      volume: clampVolume(Number(parsed.volume)),
      muted: parsed.muted === true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

let settings: SoundSettings = loadSettings();
const listeners = new Set<() => void>();
const audioCache = new Map<XpSoundName, HTMLAudioElement>();

function emit() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Stockage indisponible : on garde juste l'état en mémoire.
  }
  listeners.forEach((listener) => listener());
}

export function getSoundSettings(): SoundSettings {
  return settings;
}

export function setVolume(volume: number): void {
  settings = { ...settings, volume: clampVolume(volume) };
  emit();
}

export function setMuted(muted: boolean): void {
  settings = { ...settings, muted };
  emit();
}

export function toggleMuted(): void {
  setMuted(!settings.muted);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSoundSettings(): SoundSettings {
  return useSyncExternalStore(subscribe, getSoundSettings, getSoundSettings);
}

function getBaseAudio(name: XpSoundName): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;
  let audio = audioCache.get(name);
  if (!audio) {
    audio = new Audio(encodeURI(`/sounds/${XP_SOUNDS[name]}`));
    audio.preload = 'auto';
    audioCache.set(name, audio);
  }
  return audio;
}

/** Précharge les sons principaux pour éviter la latence au premier déclenchement. */
export function preloadSounds(names: XpSoundName[] = Object.keys(XP_SOUNDS) as XpSoundName[]): void {
  names.forEach((name) => getBaseAudio(name));
}

/**
 * Joue un son système. Ne fait rien si le son est coupé, et ignore
 * silencieusement les refus d'autoplay du navigateur.
 */
export function playSound(name: XpSoundName): void {
  if (settings.muted || settings.volume <= 0) return;
  const base = getBaseAudio(name);
  if (!base) return;
  try {
    // Un clone permet de superposer plusieurs lectures du même son.
    const instance = base.cloneNode(true) as HTMLAudioElement;
    instance.volume = settings.volume;
    const result = instance.play();
    if (result && typeof result.catch === 'function') {
      result.catch(() => {
        // Autoplay bloqué tant que l'utilisateur n'a pas interagi : on ignore.
      });
    }
  } catch {
    // Environnement sans support audio.
  }
}
