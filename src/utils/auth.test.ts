import { beforeEach, describe, expect, it } from 'vitest';
import { isSessionAuthenticated, setSessionAuthenticated } from './auth';

describe('auth session utilities', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('defaults to unauthenticated and persists session state without password', () => {
    expect(isSessionAuthenticated()).toBe(false);
    setSessionAuthenticated(true);
    expect(isSessionAuthenticated()).toBe(true);
    setSessionAuthenticated(false);
    expect(isSessionAuthenticated()).toBe(false);
  });
});
