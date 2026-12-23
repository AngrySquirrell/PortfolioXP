import fs from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vitest/config';

const VIRTUAL_DOC_MANIFEST_ID = 'virtual:doc-manifest';
const RESOLVED_VIRTUAL_DOC_MANIFEST_ID = `\0${VIRTUAL_DOC_MANIFEST_ID}`;

function buildDocManifestCode(rootDir: string): string {
  const docDir = path.join(rootDir, 'public', 'doc');
  if (!fs.existsSync(docDir)) {
    return 'export const DOC_FILES = [];';
  }

  const entries = fs
    .readdirSync(docDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.md'))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
    .map((entry) => {
      const fullPath = path.join(docDir, entry.name);
      const stat = fs.statSync(fullPath);
      const baseName = entry.name.replace(/\.md$/i, '');
      return {
        id: baseName,
        sourceFile: entry.name,
        displayName: `${baseName}.doc`,
        fetchPath: `/doc/${encodeURIComponent(entry.name)}`,
        sizeBytes: stat.size,
        updatedAt: stat.mtime.toISOString(),
      };
    });

  return `export const DOC_FILES = ${JSON.stringify(entries, null, 2)};`;
}

function docManifestPlugin(): Plugin {
  let rootDir = process.cwd();

  return {
    name: 'portfolio-doc-manifest',
    configResolved(config) {
      rootDir = config.root;
    },
    resolveId(id) {
      if (id === VIRTUAL_DOC_MANIFEST_ID) {
        return RESOLVED_VIRTUAL_DOC_MANIFEST_ID;
      }
      return null;
    },
    load(id) {
      if (id === RESOLVED_VIRTUAL_DOC_MANIFEST_ID) {
        return buildDocManifestCode(rootDir);
      }
      return null;
    },
    configureServer(server) {
      const docDir = path.resolve(rootDir, 'public', 'doc');
      server.watcher.add(docDir);

      // Sert directement les fichiers .md de public/doc/ en dev, même s'ils sont ajoutés à chaud
      // (évite le fallback SPA index.html quand publicFiles de Vite n'est pas encore à jour).
      server.middlewares.use((req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          return next();
        }
        const rawUrl = (req.url ?? '').split('?')[0];
        if (!rawUrl.startsWith('/doc/')) {
          return next();
        }
        let relativeName: string;
        try {
          relativeName = decodeURIComponent(rawUrl.slice('/doc/'.length));
        } catch {
          return next();
        }
        if (
          !relativeName ||
          relativeName.includes('/') ||
          relativeName.includes('\\') ||
          !relativeName.toLowerCase().endsWith('.md')
        ) {
          return next();
        }
        const targetPath = path.resolve(docDir, relativeName);
        if (!targetPath.startsWith(docDir + path.sep) || !fs.existsSync(targetPath)) {
          return next();
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        res.end(fs.readFileSync(targetPath));
      });

      const handleDocChange = (filePath: string) => {
        const resolved = path.resolve(filePath);
        if (
          resolved.startsWith(docDir + path.sep) &&
          resolved.toLowerCase().endsWith('.md')
        ) {
          const mod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_DOC_MANIFEST_ID);
          if (mod) {
            server.moduleGraph.invalidateModule(mod);
          }
          server.ws.send({ type: 'full-reload' });
        }
      };

      server.watcher.on('add', handleDocChange);
      server.watcher.on('unlink', handleDocChange);
      server.watcher.on('change', handleDocChange);
    },
  };
}

export default defineConfig({
  plugins: [react(), docManifestPlugin()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Three.js dépasse 500 ko à lui seul : ses deux moitiés sont téléchargées en parallèle.
        manualChunks(id) {
          if (id.endsWith('/three/build/three.core.js')) return 'three-core';
          if (id.endsWith('/three/build/three.module.js')) return 'three-webgl';
        },
      },
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        api: 'modern-compiler',
        additionalData: `@use "${path.join(process.cwd(), 'src/_mantine').replace(/\\/g, '/')}" as mantine;`,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
  },
});
