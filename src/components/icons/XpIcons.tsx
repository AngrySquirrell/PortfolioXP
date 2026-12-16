import { useState, type CSSProperties } from 'react';
import { APP_CONFIG } from '../../config/appConfig';
import type { ShortcutId } from '../../types/desktop';

interface IconProps {
  size?: number;
  style?: CSSProperties;
  className?: string;
}

function RasterIcon({
  src,
  alt = '',
  size = 32,
  style,
  className,
}: IconProps & { src: string; alt?: string }) {
  return (
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      draggable={false}
      style={{
        width: size,
        height: size,
        objectFit: 'contain',
        display: 'block',
        ...style,
      }}
      className={className}
      aria-hidden={alt === '' ? true : undefined}
    />
  );
}

export function NotepadIcon({ size = 32, style, className }: IconProps) {
  const src = size <= 20 ? '/icons/notepad-16.png' : '/icons/notepad-32.png';
  return <RasterIcon src={src} size={size} style={style} className={className} />;
}

export function PdfIcon({ size = 32, style, className }: IconProps) {
  return <RasterIcon src="/icons/pdf-48.png" size={size} style={style} className={className} />;
}

export function FolderIcon({ size = 32, style, className }: IconProps) {
  return <RasterIcon src="/icons/doc-32.png" size={size} style={style} className={className} />;
}

export function ProjectsFolderIcon({ size = 32, style, className }: IconProps) {
  return <RasterIcon src="/icons/app-307.png" size={size} style={style} className={className} />;
}

export function InternetExplorerIcon({ size = 32, style, className }: IconProps) {
  const src = size <= 20 ? '/icons/ie-16.png' : '/icons/ie-32.png';
  return <RasterIcon src={src} size={size} style={style} className={className} />;
}

export function ExecutableIcon({ size = 32, style, className }: IconProps) {
  return <RasterIcon src="/icons/exe-winxp.png" size={size} style={style} className={className} />;
}

export function WindowsFlagIcon({ size = 20, style, className }: IconProps) {
  return <RasterIcon src="/icons/windows-flag.png" size={size} style={style} className={className} />;
}

/** Icône XP classique pour les fichiers .doc (Word / WordPad). */
export function WordDocIcon({ size = 32, style, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      style={style}
      className={className}
      aria-hidden="true"
    >
      <path
        d="M5 3h15l7 7v19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"
        fill="#ffffff"
        stroke="#4f6d9a"
        strokeWidth="1.5"
      />
      <path d="M20 3v7h7" fill="#d9e6fa" stroke="#4f6d9a" strokeWidth="1.3" strokeLinejoin="round" />
      <rect x="7" y="7" width="11" height="10" rx="1.5" fill="#1e5bc6" />
      <text
        x="12.5"
        y="15"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="8.5"
        fontWeight="bold"
        fontFamily="Georgia, serif"
      >
        W
      </text>
      <line x1="7" y1="20.5" x2="24" y2="20.5" stroke="#7f9db9" strokeWidth="1.4" />
      <line x1="7" y1="24" x2="24" y2="24" stroke="#7f9db9" strokeWidth="1.4" />
      <line x1="7" y1="27" x2="19" y2="27" stroke="#7f9db9" strokeWidth="1.4" />
    </svg>
  );
}

/** Icône XP pour un élément de projet dans le dossier `projets`. */
export function ProjectFileIcon({ size = 32, style, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      style={style}
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="4" width="26" height="24" rx="3" fill="#ece9d8" stroke="#0054e3" strokeWidth="1.6" />
      <rect x="3" y="4" width="26" height="6" rx="2" fill="#245edc" />
      <circle cx="24.5" cy="7" r="1.2" fill="#ffffff" />
      <rect x="6" y="13" width="20" height="12" fill="#ffffff" stroke="#aca899" strokeWidth="1" />
      <path d="M11 17l-3 2 3 2M21 17l3 2-3 2M17 16l-2 6" fill="none" stroke="#1941a5" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function GitHubShortcutIcon({ size = 32, style, className }: IconProps) {
  return (
    <span style={{ position: 'relative', display: 'inline-block', width: size, height: size, ...style }} className={className}>
      <span
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: size,
          height: size,
          borderRadius: 6,
          backgroundColor: '#ffffff',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.45)',
          padding: Math.max(2, Math.round(size * 0.08)),
        }}
      >
        <RasterIcon src="/icons/github.png" size={Math.round(size * 0.84)} />
      </span>
      <ShortcutArrowBadge size={size} />
    </span>
  );
}

export function LinkedInShortcutIcon({ size = 32, style, className }: IconProps) {
  return (
    <span style={{ position: 'relative', display: 'inline-block', width: size, height: size, ...style }} className={className}>
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="xpLinkedInGrad" x1="0" y1="0" x2="0" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2E88D8" />
            <stop offset="100%" stopColor="#0A559B" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="32" height="32" rx="5" fill="url(#xpLinkedInGrad)" stroke="#FFFFFF" strokeWidth="1.5" />
        <text
          x="18"
          y="24.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="18"
          fontWeight="bold"
          fontFamily="Tahoma, Arial, sans-serif"
        >
          in
        </text>
      </svg>
      <ShortcutArrowBadge size={size} />
    </span>
  );
}

/** Bouton d'alimentation XP (carré rouge-orangé avec le symbole marche/arrêt). */
export function PowerIcon({ size = 28, style, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      style={style}
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="xpPowerGrad" x1="0" y1="0" x2="0" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5A97F" />
          <stop offset="45%" stopColor="#E2582A" />
          <stop offset="100%" stopColor="#B32D07" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="5" fill="url(#xpPowerGrad)" stroke="#FFFFFF" strokeWidth="1.6" />
      <path
        d="M11 10.2A8 8 0 1 0 21 10.2"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <line x1="16" y1="6.5" x2="16" y2="15.5" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

function ShortcutArrowBadge({ size }: { size: number }) {
  const badgeSize = Math.max(10, Math.round(size * 0.38));
  return (
    <svg
      width={badgeSize}
      height={badgeSize}
      viewBox="0 0 12 12"
      style={{ position: 'absolute', left: 0, bottom: 0 }}
      aria-hidden="true"
    >
      <rect x="0.5" y="0.5" width="11" height="11" fill="#FFFFFF" stroke="#555555" strokeWidth="1" />
      <path d="M3 9L8.5 3.5M8.5 3.5H4.5M8.5 3.5V7.5" stroke="#0054E3" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function UserAvatarIcon({
  size = 48,
  style,
  className,
  src: srcProp = APP_CONFIG.userAvatarUrl,
  userName = APP_CONFIG.userName,
}: IconProps & { src?: string; userName?: string }) {
  const [src, setSrc] = useState(srcProp);

  return (
    <img
      src={src}
      alt={`Avatar ${userName}`}
      width={size}
      height={size}
      onError={() => {
        if (src !== '/icons/user-avatar.png') {
          setSrc('/icons/user-avatar.png');
        }
      }}
      style={{
        width: size,
        height: size,
        objectFit: 'cover',
        borderRadius: 4,
        display: 'block',
        ...style,
      }}
      className={className}
    />
  );
}

export function AppIcon({ appId, size = 32 }: { appId: ShortcutId; size?: number }) {
  switch (appId) {
    case 'motivation':
    case 'credits':
      return <NotepadIcon size={size} />;
    case 'cv':
      return <PdfIcon size={size} />;
    case 'ie':
      return <InternetExplorerIcon size={size} />;
    case 'keep-pushing':
      return <ExecutableIcon size={size} />;
    case 'projets':
      return <ProjectsFolderIcon size={size} />;
    case 'doc':
      return <FolderIcon size={size} />;
    case 'github':
      return <GitHubShortcutIcon size={size} />;
    case 'linkedin':
      return <LinkedInShortcutIcon size={size} />;
  }
}
