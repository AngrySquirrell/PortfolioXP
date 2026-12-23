import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useClippyEmit } from '../../context/ClippyContext';
import styles from './NotepadApp.module.scss';

/** Nombre de modifications avant de considérer que le visiteur écrit vraiment. */
const TYPING_THRESHOLD = 12;

interface NotepadAppProps {
  filePath: string;
  fileName: string;
}

export function NotepadApp({ filePath, fileName }: NotepadAppProps) {
  const [content, setContent] = useState<string>('Chargement du fichier...');
  const [wordWrap, setWordWrap] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const emitClippyAction = useClippyEmit();
  const editCountRef = useRef(0);

  useEffect(() => {
    let active = true;
    setError(null);

    fetch(filePath)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return res.text();
      })
      .then((text) => {
        if (active) {
          setContent(text);
        }
      })
      .catch(() => {
        if (active) {
          setError(`Impossible de charger ${fileName}.`);
          setContent('');
        }
      });

    return () => {
      active = false;
    };
  }, [fileName, filePath]);

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    setContent(e.currentTarget.value);
    editCountRef.current += 1;
    if (editCountRef.current === TYPING_THRESHOLD) {
      // Vie privée : on signale l'action, jamais le texte saisi.
      emitClippyAction({
        type: 'notepad:typing',
        payload: { document: fileName },
        signature: `notepad:typing:${fileName}`,
      });
    }
  };

  const handleDownload = () => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  };

  const lineCount = content ? content.split(/\r?\n/).length : 0;

  return (
    <div className={styles.notepad}>
      <div className={styles.menuBar} role="menubar" aria-label="Menu du Bloc-notes">
        <button type="button" className={styles.menuItem} onClick={handleDownload}>
          Télécharger (.txt)
        </button>
        <button
          type="button"
          className={styles.menuItem}
          onClick={() => setWordWrap((prev) => !prev)}
        >
          Retour automatique à la ligne : {wordWrap ? 'Activé' : 'Désactivé'}
        </button>
      </div>

      {error ? (
        <div className={styles.errorBox}>{error}</div>
      ) : (
        <textarea
          className={`${styles.editor} ${wordWrap ? styles.wrap : styles.nowrap}`}
          value={content}
          onChange={handleChange}
          aria-label={`Contenu de ${fileName}`}
          spellCheck={false}
        />
      )}

      <div className={styles.statusBar}>
        <span>{fileName}</span>
        <span>{lineCount} ligne{lineCount > 1 ? 's' : ''}</span>
      </div>
    </div>
  );
}
