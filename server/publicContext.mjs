import fs from 'node:fs/promises';
import path from 'node:path';

const TEXT_EXTENSIONS = new Set(['.txt', '.md']);
const MAX_TEXT_FILE_BYTES = 16 * 1024;
const MAX_TOTAL_TEXT_BYTES = 64 * 1024;
const MAX_PDF_BYTES = 10 * 1024 * 1024;
const FILE_URI_TTL_MS = 40 * 60 * 60 * 1000; // Les fichiers Gemini expirent au bout de 48 h

const textCache = new Map();
const geminiFileCache = new Map();
const UPLOAD_TIMEOUT_MS = 30_000;
let pendingPdfParts = null;

async function listSubdirFiles(dirPath) {
  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile())
      .map((entry) => path.join(dirPath, entry.name))
      .sort((a, b) => a.localeCompare(b, 'fr'));
  } catch {
    return [];
  }
}

/**
 * Charge les fiches du dossier `projets` directement depuis leur configuration TypeScript,
 * lisible telle quelle par le modèle. Les lignes commentées sont ignorées.
 */
export async function loadProjectsContext(projectsFile) {
  try {
    const source = await fs.readFile(projectsFile, 'utf8');
    const start = source.indexOf('PERSONAL_PROJECTS');
    if (start === -1) throw new Error('PERSONAL_PROJECTS introuvable');
    const projects = source.slice(start).replace(/^\s*\/\/.*$/gm, '').trim();
    return `--- Fiches du dossier projets ---\n${projects.slice(0, MAX_TEXT_FILE_BYTES)}`;
  } catch (err) {
    console.error('[clippy-api] Projets ignorés :', err instanceof Error ? err.message : err);
    return '';
  }
}

/**
 * Charge les fichiers texte/Markdown de `public/files/` et `public/doc/`
 * avec mise en cache basée sur la date de modification et la taille.
 */
export async function loadPublicTextContext(publicDir) {
  const dirs = [path.join(publicDir, 'files'), path.join(publicDir, 'doc')];
  const sections = [];
  let totalBytes = 0;

  for (const dir of dirs) {
    const files = await listSubdirFiles(dir);
    for (const filePath of files) {
      const ext = path.extname(filePath).toLowerCase();
      if (!TEXT_EXTENSIONS.has(ext)) continue;

      try {
        const stat = await fs.stat(filePath);
        if (stat.size <= 0 || stat.size > MAX_TEXT_FILE_BYTES) continue;
        if (totalBytes + stat.size > MAX_TOTAL_TEXT_BYTES) break;

        const cached = textCache.get(filePath);
        let content;
        if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
          content = cached.content;
        } else {
          content = await fs.readFile(filePath, 'utf8');
          textCache.set(filePath, { mtimeMs: stat.mtimeMs, size: stat.size, content });
        }

        totalBytes += stat.size;
        const relPath = path.relative(publicDir, filePath).replace(/\\/g, '/');
        sections.push(`--- public/${relPath} ---\n${content.trim()}`);
      } catch {
        // Ignore un fichier illisible sans interrompre Clippy.
      }
    }
  }

  return sections.join('\n\n');
}

async function uploadPdfToGeminiFilesApi(filePath, displayName, apiKey, fetchImpl) {
  const buffer = await fs.readFile(filePath);
  if (buffer.byteLength <= 0 || buffer.byteLength > MAX_PDF_BYTES) {
    return null;
  }

  const startRes = await fetchImpl('https://generativelanguage.googleapis.com/upload/v1beta/files', {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'X-Goog-Upload-Protocol': 'resumable',
      'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': String(buffer.byteLength),
      'X-Goog-Upload-Header-Content-Type': 'application/pdf',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ file: { display_name: displayName } }),
    signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
  });

  if (!startRes.ok) {
    throw new Error(`Gemini Files start failed (${startRes.status})`);
  }

  const uploadUrl = startRes.headers.get('x-goog-upload-url');
  if (!uploadUrl) {
    throw new Error('Gemini Files upload URL missing');
  }

  const uploadRes = await fetchImpl(uploadUrl, {
    method: 'POST',
    headers: {
      'Content-Length': String(buffer.byteLength),
      'X-Goog-Upload-Offset': '0',
      'X-Goog-Upload-Command': 'upload, finalize',
    },
    body: buffer,
    signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
  });

  if (!uploadRes.ok) {
    throw new Error(`Gemini Files upload failed (${uploadRes.status})`);
  }

  const data = await uploadRes.json();
  const uri = data?.file?.uri;
  if (!uri) {
    throw new Error('Gemini Files URI missing');
  }

  return {
    fileData: {
      mimeType: data.file.mimeType || 'application/pdf',
      fileUri: uri,
    },
  };
}

/**
 * Prépare les fichiers PDF de `public/files/` (ex: curriculum_vitae.pdf)
 * via l'API Gemini Files avec cache mémoire 40 h. Les appels simultanés partagent le même envoi.
 */
export function getPublicPdfParts(publicDir, apiKey, fetchImpl = fetch) {
  if (!apiKey) return Promise.resolve([]);
  pendingPdfParts ??= collectPdfParts(publicDir, apiKey, fetchImpl).finally(() => {
    pendingPdfParts = null;
  });
  return pendingPdfParts;
}

async function collectPdfParts(publicDir, apiKey, fetchImpl) {
  const filesDir = path.join(publicDir, 'files');
  const files = await listSubdirFiles(filesDir);
  const parts = [];

  for (const filePath of files) {
    if (path.extname(filePath).toLowerCase() !== '.pdf') continue;
    try {
      const stat = await fs.stat(filePath);
      if (stat.size <= 0 || stat.size > MAX_PDF_BYTES) continue;

      const now = Date.now();
      const cached = geminiFileCache.get(filePath);
      if (
        cached &&
        cached.mtimeMs === stat.mtimeMs &&
        cached.size === stat.size &&
        now - cached.uploadedAt < FILE_URI_TTL_MS
      ) {
        parts.push(cached.part);
        continue;
      }

      const relName = path.relative(publicDir, filePath).replace(/\\/g, '/');
      const part = await uploadPdfToGeminiFilesApi(filePath, `public/${relName}`, apiKey, fetchImpl);
      if (part) {
        geminiFileCache.set(filePath, {
          mtimeMs: stat.mtimeMs,
          size: stat.size,
          uploadedAt: now,
          part,
        });
        parts.push(part);
      }
    } catch (err) {
      // En cas d'échec d'upload PDF, on continue avec le reste du contexte.
      console.error('[clippy-api] PDF ignoré :', err instanceof Error ? err.message : err);
    }
  }

  return parts;
}
