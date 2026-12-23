import { useEffect, useState } from 'react';
import { Badge, Stack, Text } from '@mantine/core';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { DOC_FILES, type DocFileEntry } from 'virtual:doc-manifest';
import { FolderIcon, WordDocIcon } from '../icons/XpIcons';
import { useClippyEmit } from '../../context/ClippyContext';
import { useWindowManager } from '../../context/WindowManagerContext';
import styles from './DocFolderApp.module.scss';

type ViewMode = 'icons' | 'details';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  return `${(bytes / 1024).toFixed(1)} Ko`;
}

function formatDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function DocFolderApp() {
  const [viewMode, setViewMode] = useState<ViewMode>('icons');
  const [selectedId, setSelectedId] = useState<string | null>(
    DOC_FILES[0]?.id ?? null,
  );
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [markdown, setMarkdown] = useState<string>('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  const emitClippyAction = useClippyEmit();
  const { target } = useWindowManager().windows.doc;

  const selectedDoc: DocFileEntry | null =
    DOC_FILES.find((d) => d.id === selectedId) ?? null;
  const openedDoc: DocFileEntry | null =
    DOC_FILES.find((d) => d.id === openedId) ?? null;

  useEffect(() => {
    if (!openedDoc) {
      setStatus('idle');
      setMarkdown('');
      setErrorMessage('');
      return;
    }

    let active = true;
    setStatus('loading');
    setErrorMessage('');

    const separator = openedDoc.fetchPath.includes('?') ? '&' : '?';
    const url = reloadNonce > 0 ? `${openedDoc.fetchPath}${separator}t=${reloadNonce}` : openedDoc.fetchPath;

    fetch(url)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const contentType = res.headers?.get?.('content-type') ?? '';
        if (contentType.toLowerCase().includes('text/html')) {
          throw new Error('Fichier Markdown introuvable (réponse HTML reçue)');
        }
        return res.text();
      })
      .then((text) => {
        if (!active) return;
        setMarkdown(text);
        setStatus('ready');
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error
            ? `Impossible de charger ${openedDoc.displayName} (${err.message}).`
            : `Impossible de charger ${openedDoc.displayName}.`,
        );
        setMarkdown('');
        setStatus('error');
      });

    return () => {
      active = false;
    };
  }, [openedDoc, reloadNonce]);

  const openDocument = (id: string) => {
    setSelectedId(id);
    setOpenedId(id);
    emitClippyAction({
      type: 'doc:open',
      payload: { document: `${id}.doc` },
      signature: `doc:open:${id}`,
    });
  };

  // Ouverture demandée depuis l'extérieur de la fenêtre, par exemple par Clippy.
  useEffect(() => {
    if (target) openDocument(target.itemId);
  }, [target]);

  const goParent = () => {
    setOpenedId(null);
  };

  const address = openedDoc
    ? `C:\\Portfolio\\Bureau\\doc\\${openedDoc.displayName}`
    : 'C:\\Portfolio\\Bureau\\doc';

  return (
    <div className={styles.docRoot}>
      <div className={styles.menuBar}>
        <span className={styles.menuLabel}>Fichier</span>
        <span className={styles.menuLabel}>Édition</span>
        <span className={styles.menuLabel}>Affichage</span>
        <span className={styles.menuLabel}>Outils</span>
        <span className={styles.menuLabel}>?</span>
      </div>

      <div className={styles.toolbar}>
        <button
          type="button"
          className="xp-classic-btn"
          disabled={!openedDoc}
          onClick={goParent}
          aria-label="Revenir au dossier doc"
        >
          <img src="/icons/ie-back.png" alt="" width={16} height={16} />
          <span>Précédente</span>
        </button>
        <button
          type="button"
          className="xp-classic-btn"
          disabled={!openedDoc}
          onClick={goParent}
        >
          <FolderIcon size={16} />
          <span>Dossier parent</span>
        </button>

        {openedDoc ? (
          <div className={styles.toolbarRight}>
            <Badge size="sm" color="xpBlue" variant="light">
              Lecture seule
            </Badge>
            <button
              type="button"
              className="xp-classic-btn"
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              Actualiser
            </button>
            <a
              href={openedDoc.fetchPath}
              download={openedDoc.sourceFile}
              className="xp-classic-btn"
            >
              Télécharger (.md)
            </a>
          </div>
        ) : (
          <div className={styles.toolbarRight}>
            <button
              type="button"
              className={`xp-classic-btn ${viewMode === 'icons' ? styles.activeTool : ''}`}
              onClick={() => setViewMode('icons')}
            >
              Icônes
            </button>
            <button
              type="button"
              className={`xp-classic-btn ${viewMode === 'details' ? styles.activeTool : ''}`}
              onClick={() => setViewMode('details')}
            >
              Détails
            </button>
          </div>
        )}
      </div>

      <div className={styles.addressBar}>
        <span className={styles.addressLabel}>Adresse</span>
        <div className={styles.addressField} title={address}>
          {openedDoc ? <WordDocIcon size={14} /> : <FolderIcon size={14} />}
          <span>{address}</span>
        </div>
      </div>

      <div className={styles.workspace}>
        <aside className={styles.taskPane} aria-label="Volet des tâches">
          <div className={styles.taskCard}>
            <div className={styles.taskCardHeader}>Tâches des documents</div>
            <div className={styles.taskCardBody}>
              {openedDoc ? (
                <>
                  <button type="button" className={styles.taskLink} onClick={goParent}>
                    ← Revenir au dossier doc
                  </button>
                  <button
                    type="button"
                    className={styles.taskLink}
                    onClick={() => setReloadNonce((n) => n + 1)}
                  >
                    Recharger le document
                  </button>
                </>
              ) : selectedDoc ? (
                <button
                  type="button"
                  className={styles.taskLink}
                  onClick={() => openDocument(selectedDoc.id)}
                >
                  Ouvrir « {selectedDoc.displayName} »
                </button>
              ) : (
                <span className={styles.taskMuted}>
                  Ajoutez des fichiers .md dans public/doc/.
                </span>
              )}
            </div>
          </div>

          <div className={styles.taskCard}>
            <div className={styles.taskCardHeader}>Détails</div>
            <div className={styles.taskCardBody}>
              {openedDoc ?? selectedDoc ? (
                <Stack gap={5}>
                  <Text size="xs" fw={700}>
                    {(openedDoc ?? selectedDoc)!.displayName}
                  </Text>
                  <Text size="xs" c="dimmed">
                    Source : {(openedDoc ?? selectedDoc)!.sourceFile}
                  </Text>
                  <Text size="xs" c="dimmed">
                    Taille : {formatBytes((openedDoc ?? selectedDoc)!.sizeBytes)}
                  </Text>
                  <Text size="xs" c="dimmed">
                    Modifié : {formatDate((openedDoc ?? selectedDoc)!.updatedAt)}
                  </Text>
                  <Text size="xs" fw={600} c="xpBlue.8">
                    Accès : Lecture seule
                  </Text>
                </Stack>
              ) : (
                <Text size="xs" c="dimmed">
                  Dossier doc — {DOC_FILES.length} document(s)
                </Text>
              )}
            </div>
          </div>
        </aside>

        <div className={styles.contentPane}>
          {openedDoc ? (
            <div className={styles.readerViewport}>
              {status === 'loading' && (
                <div className={styles.readerMessage}>
                  Chargement de {openedDoc.displayName}...
                </div>
              )}
              {status === 'error' && (
                <div className={styles.errorBox} role="alert">
                  {errorMessage}
                </div>
              )}
              {status === 'ready' && (
                <article
                  className={styles.documentSheet}
                  aria-label={`Contenu en lecture seule de ${openedDoc.displayName}`}
                >
                  <div className={styles.markdownBody}>
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      components={{
                        a: ({ href, children }) => (
                          <a href={href} target="_blank" rel="noopener noreferrer">
                            {children}
                          </a>
                        ),
                      }}
                    >
                      {markdown}
                    </ReactMarkdown>
                  </div>
                </article>
              )}
            </div>
          ) : DOC_FILES.length === 0 ? (
            <div className={styles.emptyState}>
              Aucun fichier <code>.md</code> trouvé dans <code>public/doc/</code>.
            </div>
          ) : viewMode === 'icons' ? (
            <div className={styles.iconGrid} role="list" aria-label="Liste des documents">
              {DOC_FILES.map((doc) => {
                const isSelected = selectedId === doc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    role="listitem"
                    className={`${styles.docItem} ${isSelected ? styles.selected : ''}`}
                    onClick={() => setSelectedId(doc.id)}
                    onDoubleClick={() => openDocument(doc.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') openDocument(doc.id);
                    }}
                    title={`${doc.displayName} (${doc.sourceFile}) — Lecture seule`}
                  >
                    <WordDocIcon size={36} />
                    <span className={styles.itemLabel}>{doc.displayName}</span>
                    <span className={styles.itemSub}>{formatBytes(doc.sizeBytes)}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <table className={styles.detailsTable}>
              <thead>
                <tr>
                  <th>Nom</th>
                  <th>Type</th>
                  <th>Taille</th>
                  <th>Modifié le</th>
                </tr>
              </thead>
              <tbody>
                {DOC_FILES.map((doc) => {
                  const isSelected = selectedId === doc.id;
                  return (
                    <tr
                      key={doc.id}
                      className={isSelected ? styles.rowSelected : ''}
                      onClick={() => setSelectedId(doc.id)}
                      onDoubleClick={() => openDocument(doc.id)}
                    >
                      <td className={styles.nameCell}>
                        <WordDocIcon size={16} />
                        <span>{doc.displayName}</span>
                      </td>
                      <td>Document Markdown (lecture seule)</td>
                      <td>{formatBytes(doc.sizeBytes)}</td>
                      <td>{formatDate(doc.updatedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <footer className={styles.statusBar}>
        <span>
          {openedDoc
            ? `${openedDoc.displayName} — Lecture seule`
            : `${DOC_FILES.length} document${DOC_FILES.length > 1 ? 's' : ''}`}
        </span>
        <span>
          {openedDoc
            ? `Source : ${openedDoc.sourceFile}`
            : selectedDoc
              ? `Sélection : ${selectedDoc.displayName}`
              : 'Dossier doc'}
        </span>
      </footer>
    </div>
  );
}
