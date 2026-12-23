import type { ClippyAnimation } from '../../types/clippy';
import styles from './ClippyCharacter.module.scss';

/** Fil du trombone : boucle intérieure, grande boucle, puis retour vers la boucle du bas. */
const WIRE_BODY =
  'M69 47 L68 72 C67 84 53 83 53 72 L55 26 C56 7 83 8 82 27 L79 78 C77 101 43 100 43 79';
/** Extrémité libre du fil, qui sert de bras à Clippy. */
const WIRE_ARM = 'M43 79 L45 48';

function Wire({ d }: { d: string }) {
  return (
    <>
      <path d={d} className={styles.wireOutline} />
      <path d={d} className={styles.wireMetal} />
      <path d={d} className={styles.wireShine} />
    </>
  );
}

function Eye({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g>
      <ellipse cx={cx} cy={cy} rx={9} ry={9.5} className={styles.eyeball} />
      <g className={styles.pupil}>
        <circle cx={cx + 1} cy={cy + 1} r={4.2} />
        <circle cx={cx + 2.4} cy={cy - 0.6} r={1.3} className={styles.glint} />
      </g>
      <g className={styles.eyelid}>
        <ellipse cx={cx} cy={cy} rx={9} ry={9.5} className={styles.lid} />
        <path d={`M${cx - 8} ${cy + 2} Q${cx} ${cy + 7} ${cx + 8} ${cy + 2}`} className={styles.lash} />
      </g>
    </g>
  );
}

interface ClippyCharacterProps {
  animation: ClippyAnimation;
}

/** Clippy redessiné en SVG d'après le Compagnon Office : fil métallique, gros yeux et feuille jaune lignée. */
export function ClippyCharacter({ animation }: ClippyCharacterProps) {
  return (
    <svg
      viewBox="0 0 124 116"
      className={styles.character}
      data-animation={animation}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="clippy-metal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d5dae0" />
          <stop offset="0.5" stopColor="#9aa2ac" />
          <stop offset="1" stopColor="#6d757f" />
        </linearGradient>
      </defs>

      <g>
        <path d="M20 60 L99 52 L114 105 L31 114 Z" className={styles.paperShadow} />
        <path d="M17 57 L96 49 L111 102 L28 111 Z" className={styles.paper} />
        <path
          d="M20 66 L98 58 M22 74 L101 66 M24 82 L103 74 M25 90 L105 82 M27 98 L107 90 M28 105 L110 97"
          className={styles.paperLines}
        />
        <path d="M29 56 L41 109" className={styles.paperMargin} />
      </g>

      <path d="M90 96 l4 -3 l4 3 l4 -4 l4 2" className={styles.scribble} />

      <g className={styles.body}>
        <ellipse cx={62} cy={98} rx={22} ry={3.5} className={styles.groundShadow} />
        <Wire d={WIRE_BODY} />
        <g className={styles.arm}>
          <Wire d={WIRE_ARM} />
        </g>
        <Eye cx={53} cy={38} />
        <Eye cx={79} cy={37} />
        <path d="M40 25 Q49 16 59 22" className={`${styles.brow} ${styles.browLeft}`} />
        <path d="M73 21 Q83 14 92 23" className={`${styles.brow} ${styles.browRight}`} />
      </g>

      <g className={styles.pencil}>
        <path d="M91 95 L94 86 L110 58 L116 61 L100 90 Z" className={styles.pencilWood} />
        <path d="M91 95 L92.4 91 L94.6 92.4 Z" className={styles.pencilTip} />
      </g>

      <g className={styles.sleepMarks}>
        <text x={92} y={30} fontSize={13}>z</text>
        <text x={101} y={19} fontSize={17}>Z</text>
      </g>
    </svg>
  );
}
