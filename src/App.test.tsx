import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from './App';
// Préchargé : le premier import à la demande peut dépasser le délai d'attente des tests.
import './components/apps/MarkdownDocument';
import { APP_CONFIG } from './config/appConfig';

describe('Développeur WinXP Portfolio SPA', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    // Clippy réagit au hasard : on le rend silencieux pour ce parcours.
    localStorage.setItem('portfolio_winxp_clippy_visibility', 'hidden');
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        const markdownSample =
          '# Document de test\n\nContenu **Markdown** en *lecture seule*.\n\n- Élément A\n';
        return Promise.resolve({
          ok: true,
          text: () =>
            Promise.resolve(
              url.includes('/doc/') ? markdownSample : 'Contenu de test',
            ),
          arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)),
        } as Response);
      }),
    );
  });

  it('opens session without password, renders projets & read-only markdown doc folders, and supports taskbar close + IE Google fallback', async () => {
    render(<App />);

    // Écran de connexion sans mot de passe ni champ password
    expect(screen.queryByPlaceholderText('Mot de passe...')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Arrêter l'ordinateur" })).toBeInTheDocument();

    // Un clic sur l'utilisateur ouvre la session directement
    fireEvent.click(screen.getByRole('button', { name: `Ouvrir la session ${APP_CONFIG.userName}` }));

    // Animation « bienvenue » puis bureau
    expect(await screen.findByText('bienvenue')).toBeInTheDocument();
    await waitFor(
      () => {
        expect(screen.getByRole('button', { name: 'Menu Démarrer' })).toBeInTheDocument();
      },
      { timeout: 5000 },
    );

    // Calendrier et volume dans la zone de notification
    fireEvent.click(screen.getByRole('button', { name: /afficher le calendrier/i }));
    expect(screen.getByRole('dialog', { name: 'Calendrier' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Volume' }));
    const slider = screen.getByRole('slider', { name: 'Volume principal' });
    fireEvent.change(slider, { target: { value: '30' } });
    expect(JSON.parse(localStorage.getItem('portfolio_winxp_sound_settings')!).volume).toBeCloseTo(0.3);

    // Icônes du bureau dont projets et doc
    expect(screen.getByText('motivation.txt')).toBeInTheDocument();
    expect(screen.getByText('curriculum_vitae.pdf')).toBeInTheDocument();
    expect(screen.getByText('projets')).toBeInTheDocument();
    expect(screen.getByText('doc')).toBeInTheDocument();
    expect(screen.getByText('Internet Explorer')).toBeInTheDocument();
    expect(screen.getByText('keep-pushing.exe')).toBeInTheDocument();
    expect(screen.getByText('Credits.txt')).toBeInTheDocument();
    expect(screen.getByText('GitHub')).toBeInTheDocument();
    expect(screen.getByText('LinkedIn')).toBeInTheDocument();

    // Ouvre le dossier `projets` et inspecte un projet
    fireEvent.doubleClick(screen.getByText('projets'));
    expect(screen.getByText('PortfolioXP')).toBeInTheDocument();
    fireEvent.doubleClick(screen.getByText('PortfolioXP'));
    expect(screen.getByRole('heading', { name: 'Portfolio Windows XP' })).toBeInTheDocument();

    // Ouvre le dossier `doc`, ouvre un .doc et vérifie le rendu Markdown en lecture seule
    fireEvent.doubleClick(screen.getByText('doc'));
    const docEntries = await screen.findAllByText('AppyBonsai.doc');
    const docButton = docEntries.find((el) => el.closest('button'))!.closest('button')!;
    fireEvent.doubleClick(docButton);
    expect(await screen.findByRole('heading', { name: 'Document de test' })).toBeInTheDocument();
    expect(screen.getByText('Markdown').tagName).toBe('STRONG');
    expect(screen.getByText('Lecture seule')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    // Ouvre keep-pushing.exe via double-clic puis ferme depuis la barre des tâches
    fireEvent.doubleClick(screen.getByText('keep-pushing.exe'));
    expect(
      screen.getByText(/impossible d'afficher la 1000tipla/i),
    ).toBeInTheDocument();

    const taskbarCloseBtns = screen.getAllByRole('button', { name: 'Fermer keep-pushing.exe' });
    expect(taskbarCloseBtns.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(taskbarCloseBtns[taskbarCloseBtns.length - 1]);
    expect(
      screen.queryByText(/impossible d'afficher la 1000tipla/i),
    ).not.toBeInTheDocument();

    // Ouvre Internet Explorer et vérifie la navigation Google
    fireEvent.doubleClick(screen.getByText('Internet Explorer'));
    expect(
      screen.getByText(/Microsoft Internet Explorer — Accueil/i),
    ).toBeInTheDocument();

    const addressInput = screen.getByLabelText("Barre d'adresse Internet Explorer");
    fireEvent.change(addressInput, { target: { value: 'https://google.com' } });
    fireEvent.submit(addressInput.closest('form')!);
    expect(
      screen.getByText(/Google bloque l’affichage en cadre intégré/i),
    ).toBeInTheDocument();
  }, 15_000);
});
