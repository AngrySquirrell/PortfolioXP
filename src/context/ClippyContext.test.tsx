import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { ClippyAssistant } from '../components/clippy/ClippyAssistant';
import { CLIPPY_RATE_LIMIT } from '../config/clippyConfig';
import type { ClippyAiResponse, ClippyCommand, ClippyRequestPayload } from '../types/clippy';
import {
  ClippyProvider,
  shouldTriggerClippy,
  useClippyEmit,
  type ClippyGateState,
} from './ClippyContext';
import { WindowManagerProvider, useWindowManager } from './WindowManagerContext';

const TIP: ClippyAiResponse = {
  message: 'Une astuce',
  animation: 'wave',
  sound: 'balloon',
  expectsReply: false,
  replyPrompt: null,
  quickReplies: [],
  replyToken: null,
};
const QUESTION: ClippyAiResponse = {
  ...TIP,
  message: 'Une question ?',
  expectsReply: true,
  replyPrompt: 'Votre réponse...',
  quickReplies: ['Oui'],
  replyToken: 'jeton',
};

let response: ClippyAiResponse;
const fetchMock = vi.fn();

function TestControls() {
  const emit = useClippyEmit();
  const { openApp, windows } = useWindowManager();
  const opened = Object.values(windows).filter((win) => win.isOpen);
  return (
    <>
      <button type="button" onClick={() => openApp('cv')}>
        Ouvrir CV
      </button>
      <button type="button" onClick={() => emit({ type: 'desktop:minimize_all' })}>
        Réduire
      </button>
      <div data-testid="fenetres">
        {opened.map((win) => [win.id, win.target?.itemId].filter(Boolean).join(':')).join(' ')}
      </div>
    </>
  );
}

function renderClippy() {
  return render(
    <MantineProvider>
      <WindowManagerProvider>
        <ClippyProvider>
          <TestControls />
          <ClippyAssistant />
        </ClippyProvider>
      </WindowManagerProvider>
    </MantineProvider>,
  );
}

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const sentPayload = (index: number): ClippyRequestPayload =>
  JSON.parse(fetchMock.mock.calls[index][1].body);

describe('Clippy', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    response = TIP;
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => ({ ok: true, json: async () => response }));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('se présente d’abord, avec le journal des actions précédentes', async () => {
    renderClippy();
    fireEvent.click(screen.getByText('Ouvrir CV'));
    await advance(1000);
    expect(fetchMock).not.toHaveBeenCalled();

    await advance(CLIPPY_RATE_LIMIT.initialGreetingDelayMs);
    expect(screen.getByText('Une astuce')).toBeInTheDocument();
    expect(sentPayload(0).action.type).toBe('desktop:ready');
    expect(sentPayload(0).journal[0]).toMatchObject({ type: 'app:open', payload: { appId: 'cv' } });
  });

  it('n’affiche aucun champ de réponse sans invitation', async () => {
    renderClippy();
    await advance(CLIPPY_RATE_LIMIT.initialGreetingDelayMs);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('transmet la réponse avec le jeton d’invitation, puis referme l’échange', async () => {
    response = QUESTION;
    renderClippy();
    await advance(CLIPPY_RATE_LIMIT.initialGreetingDelayMs);
    expect(screen.getByRole('textbox', { name: 'Répondre à Clippy' })).toBeInTheDocument();

    response = TIP;
    fireEvent.click(screen.getByText('Oui'));
    await advance(0);
    expect(sentPayload(1)).toMatchObject({ userReply: 'Oui', replyToken: 'jeton' });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('avertit le visiteur quand sa réponse échoue, puis la renvoie sans la ressaisir', async () => {
    response = QUESTION;
    renderClippy();
    await advance(CLIPPY_RATE_LIMIT.initialGreetingDelayMs);
    fetchMock.mockImplementationOnce(async () => ({ ok: false, status: 502 }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Je suis recruteur' } });
    fireEvent.click(screen.getByText('OK'));
    await advance(0);
    expect(screen.getByRole('alert')).toHaveTextContent(/pas pu traiter votre réponse/);
    expect(screen.getByRole('textbox')).toHaveValue('Je suis recruteur');

    response = TIP;
    fireEvent.click(screen.getByText('Réessayer'));
    await advance(0);
    expect(sentPayload(2)).toMatchObject({ userReply: 'Je suis recruteur', replyToken: 'jeton' });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('ne propose pas de réessayer une question expirée', async () => {
    response = QUESTION;
    renderClippy();
    await advance(CLIPPY_RATE_LIMIT.initialGreetingDelayMs);
    fetchMock.mockImplementationOnce(async () => ({ ok: false, status: 403 }));
    fireEvent.click(screen.getByText('Oui'));
    await advance(0);
    expect(screen.getByRole('alert')).toHaveTextContent(/a expiré/);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('efface la bulle seule, puis réagit de nouveau après le délai', async () => {
    renderClippy();
    await advance(CLIPPY_RATE_LIMIT.initialGreetingDelayMs);
    fireEvent.click(screen.getByText('Réduire'));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await advance(CLIPPY_RATE_LIMIT.globalCooldownMs);
    expect(screen.queryByText('Une astuce')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Réduire'));
    await advance(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sentPayload(1).previousMessages).toEqual(['Une astuce']);
  });

  it('ignore une réponse arrivée après le masquage et mémorise ce choix', async () => {
    let resolveFetch: (value: unknown) => void = () => {};
    fetchMock.mockImplementation(() => new Promise((resolve) => (resolveFetch = resolve)));
    renderClippy();
    await advance(CLIPPY_RATE_LIMIT.initialGreetingDelayMs);
    fireEvent.click(screen.getByRole('button', { name: 'Clippy' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Masquer' }));
    resolveFetch({ ok: true, json: async () => TIP });
    await advance(0);
    expect(screen.queryByText('Une astuce')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clippy' })).not.toBeInTheDocument();
    expect(localStorage.getItem('portfolio_winxp_clippy_visibility')).toBe('hidden');
  });

  it('utilise une réplique locale quand l’API est en panne', async () => {
    fetchMock.mockImplementation(async () => ({ ok: false, status: 503 }));
    renderClippy();
    await advance(CLIPPY_RATE_LIMIT.initialGreetingDelayMs);
    expect(screen.getByRole('status')).toHaveTextContent(/portfolio Windows XP/);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Voir le CV'));
    await advance(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Voici/)).toHaveTextContent(/curriculum_vitae\.pdf/);
    expect(screen.getByTestId('fenetres')).toHaveTextContent('cv');
  });

  it.each([
    [{ type: 'open_app', target: 'cv' }, 'cv'],
    [{ type: 'open_project', target: 'Hycoon' }, 'projets:hycoon'],
    [{ type: 'open_project', target: 'inconnu' }, 'projets'],
    [{ type: 'open_doc', target: 'AppyBonsai.md' }, 'doc:AppyBonsai'],
    [{ type: 'open_app', target: 'excel' }, ''],
  ] as Array<[ClippyCommand, string]>)('exécute %o à la demande du visiteur', async (command, expected) => {
    response = QUESTION;
    renderClippy();
    await advance(CLIPPY_RATE_LIMIT.initialGreetingDelayMs);
    response = { ...TIP, command };
    fireEvent.click(screen.getByText('Oui'));
    await advance(0);
    expect(screen.getByTestId('fenetres').textContent).toBe(expected);
    // L'ouverture faite par Clippy ne le fait pas réagir à son tour.
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('n’agit pas lors d’une réaction spontanée', async () => {
    response = { ...TIP, command: { type: 'open_app', target: 'cv' } };
    renderClippy();
    await advance(CLIPPY_RATE_LIMIT.initialGreetingDelayMs);
    expect(screen.getByText('Une astuce')).toBeInTheDocument();
    expect(screen.getByTestId('fenetres').textContent).toBe('');
  });

  it('propose un lien externe à cliquer', async () => {
    response = QUESTION;
    renderClippy();
    await advance(CLIPPY_RATE_LIMIT.initialGreetingDelayMs);
    response = { ...TIP, command: { type: 'open_link', target: 'github' } };
    fireEvent.click(screen.getByText('Oui'));
    await advance(0);
    expect(screen.getByRole('link', { name: /Ouvrir GitHub/ })).toHaveAttribute(
      'href',
      expect.stringContaining('github.com'),
    );
  });
});

describe('shouldTriggerClippy', () => {
  const gate: ClippyGateState = {
    isVisible: true,
    isLoading: false,
    hasActiveBubble: false,
    snoozeUntil: 0,
    lastAutoReactionAt: 0,
    autoReactionsCount: 0,
    seenSignatures: new Set(),
  };
  const trigger = (overrides: Partial<ClippyGateState>, random = 0) =>
    shouldTriggerClippy({ type: 'app:open' }, { ...gate, ...overrides }, 1_000_000, () => random);

  it('respecte sourdine, délai, plafond et probabilité', () => {
    expect(trigger({})).toBe(true);
    expect(trigger({}, 0.99)).toBe(false);
    expect(trigger({ snoozeUntil: 1_000_001 })).toBe(false);
    expect(trigger({ lastAutoReactionAt: 999_000 })).toBe(false);
    expect(trigger({ autoReactionsCount: CLIPPY_RATE_LIMIT.maxAutoReactionsPerSession })).toBe(false);
  });
});
