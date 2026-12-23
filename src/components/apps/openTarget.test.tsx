import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { ClippyProvider } from '../../context/ClippyContext';
import { WindowManagerProvider, useWindowManager } from '../../context/WindowManagerContext';
import { DocFolderApp } from './DocFolderApp';
// Préchargé : le premier import à la demande peut dépasser le délai d'attente des tests.
import './MarkdownDocument';
import { ProjectsFolderApp } from './ProjectsFolderApp';

function Harness() {
  const { windows, openApp } = useWindowManager();
  return (
    <>
      <button onClick={() => openApp('projets', 'hycoon')}>projet Hycoon</button>
      <button onClick={() => openApp('projets', 'appybonsai')}>projet AppyBonsai</button>
      <button onClick={() => openApp('doc', 'Hycoon')}>document Hycoon</button>
      {windows.projets.isOpen && <ProjectsFolderApp />}
      {windows.doc.isOpen && <DocFolderApp />}
    </>
  );
}

beforeEach(() => {
  localStorage.setItem('portfolio_winxp_clippy_visibility', 'hidden');
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '# Contenu' })));
});

it('affiche le projet ou le document demandé, fenêtre fermée ou déjà ouverte', async () => {
  render(
    <MantineProvider>
      <WindowManagerProvider>
        <ClippyProvider>
          <Harness />
        </ClippyProvider>
      </WindowManagerProvider>
    </MantineProvider>,
  );
  fireEvent.click(screen.getByText('projet Hycoon'));
  expect(screen.getByRole('heading', { name: 'Hycoon' })).toBeInTheDocument();
  fireEvent.click(screen.getByText('projet AppyBonsai'));
  expect(screen.getByRole('heading', { name: 'AppyBonsai' })).toBeInTheDocument();
  fireEvent.click(screen.getByText('document Hycoon'));
  expect(await screen.findByRole('heading', { name: 'Contenu' })).toBeInTheDocument();
});
