import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentLoadingTask, RenderTask } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import styles from './PdfViewerApp.module.scss';

/** pdf.js est volumineux : il n'est téléchargé qu'à l'ouverture d'un PDF. */
async function loadPdfjs() {
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist/build/pdf.min.mjs');
  GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  return { getDocument };
}

interface PdfViewerAppProps {
  filePath: string;
  fileName: string;
}

export function PdfViewerApp({ filePath, fileName }: PdfViewerAppProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [numPages, setNumPages] = useState<number>(0);
  const [pageNumber, setPageNumber] = useState<number>(1);
  const [scale, setScale] = useState<number>(0.9);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorDetail, setErrorDetail] = useState<string>('');
  const [nativeMode, setNativeMode] = useState<boolean>(false);

  useEffect(() => {
    if (nativeMode) return;

    let cancelled = false;
    let loadingTask: PDFDocumentLoadingTask | null = null;
    let renderTask: RenderTask | null = null;

    async function loadAndRender() {
      setStatus('loading');
      setErrorDetail('');
      try {
        const [{ getDocument }, res] = await Promise.all([
          loadPdfjs(),
          fetch(`${filePath}?t=${reloadKey}`),
        ]);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const buffer = await res.arrayBuffer();
        if (cancelled) return;

        loadingTask = getDocument({ data: new Uint8Array(buffer) });
        const pdf = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }

        setNumPages(pdf.numPages);
        const safePage = Math.min(Math.max(1, pageNumber), pdf.numPages);
        const page = await pdf.getPage(safePage);
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }

        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const context = canvas.getContext('2d');
        if (!context) {
          setStatus('ready');
          return;
        }

        const ratio = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        renderTask = page.render({ canvasContext: context, viewport, canvas });
        await renderTask.promise;

        if (!cancelled) {
          setStatus('ready');
        }
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof Error ? err.name : '';
        if (name === 'RenderingCancelledException') return;
        setErrorDetail(err instanceof Error ? err.message : 'Erreur inconnue');
        setStatus('error');
      }
    }

    void loadAndRender();

    return () => {
      cancelled = true;
      renderTask?.cancel();
      void loadingTask?.destroy();
    };
  }, [filePath, nativeMode, pageNumber, reloadKey, scale]);

  return (
    <div className={styles.viewer}>
      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <span className={styles.docBadge}>PDF</span>
          <span className={styles.fileLabel}>{fileName}</span>
        </div>

        {!nativeMode && (
          <div className={styles.toolbarControls}>
            <button
              type="button"
              className="xp-classic-btn"
              disabled={pageNumber <= 1}
              onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
              aria-label="Page précédente"
            >
              ◀
            </button>
            <span className={styles.pageIndicator}>
              {numPages > 0 ? `${pageNumber} / ${numPages}` : '—'}
            </span>
            <button
              type="button"
              className="xp-classic-btn"
              disabled={pageNumber >= numPages}
              onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
              aria-label="Page suivante"
            >
              ▶
            </button>

            <button
              type="button"
              className="xp-classic-btn"
              onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))))}
              aria-label="Zoom arrière"
            >
              −
            </button>
            <span className={styles.zoomIndicator}>{Math.round(scale * 100)}%</span>
            <button
              type="button"
              className="xp-classic-btn"
              onClick={() => setScale((s) => Math.min(2, Number((s + 0.15).toFixed(2))))}
              aria-label="Zoom avant"
            >
              +
            </button>
          </div>
        )}

        <div className={styles.toolbarActions}>
          <button
            type="button"
            className="xp-classic-btn"
            onClick={() => setNativeMode((m) => !m)}
          >
            {nativeMode ? 'Vue Canvas' : 'Vue Native'}
          </button>
          <button
            type="button"
            className="xp-classic-btn"
            onClick={() => setReloadKey((k) => k + 1)}
          >
            Actualiser
          </button>
          <a
            href={filePath}
            target="_blank"
            rel="noopener noreferrer"
            className="xp-classic-btn"
          >
            Ouvrir
          </a>
          <a
            href={filePath}
            download={fileName}
            className="xp-classic-btn"
          >
            Télécharger
          </a>
        </div>
      </div>

      {nativeMode ? (
        <div className={styles.nativeViewport}>
          <iframe src={filePath} title={fileName} className={styles.nativeFrame} />
        </div>
      ) : (
        <div className={styles.canvasViewport}>
          {status === 'loading' && (
            <div className={styles.overlayMsg}>Chargement du document PDF...</div>
          )}
          {status === 'error' && (
            <div className={styles.errorCard}>
              <p>Impossible d'afficher l'aperçu PDF dans cette fenêtre ({errorDetail || 'erreur'}).</p>
              <a href={filePath} target="_blank" rel="noopener noreferrer" className="xp-classic-btn">
                Ouvrir {fileName} dans un nouvel onglet
              </a>
            </div>
          )}
          <div className={styles.pageSheet} style={{ display: status === 'error' ? 'none' : 'block' }}>
            <canvas ref={canvasRef} className={styles.pdfCanvas} />
          </div>
        </div>
      )}

      <div className={styles.statusBar}>
        <span>Document PDF : {fileName}</span>
        <span>
          {nativeMode
            ? 'Mode navigateur'
            : status === 'ready'
              ? `Prêt (${numPages} page${numPages > 1 ? 's' : ''})`
              : status === 'loading'
                ? 'Chargement...'
                : 'Erreur'}
        </span>
      </div>
    </div>
  );
}
