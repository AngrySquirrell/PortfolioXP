import { useCallback, useEffect, useState } from 'react';
import { MantineProvider } from '@mantine/core';
import { APP_CONFIG } from './config/appConfig';
import { mantineXpTheme } from './theme/mantineXpTheme';
import { ClippyProvider } from './context/ClippyContext';
import { WindowManagerProvider } from './context/WindowManagerContext';
import { LoginScreen } from './components/auth/LoginScreen';
import { Desktop } from './components/desktop/Desktop';
import { PowerCycleScreen, WelcomeScreen } from './components/system/PowerScreens';
import { playSound, preloadSounds } from './audio/soundManager';
import { isSessionAuthenticated, setSessionAuthenticated } from './utils/auth';

/** Étapes du « système » : connexion, bienvenue, bureau, extinction/redémarrage. */
type SystemPhase = 'login' | 'welcome' | 'desktop' | 'power-cycle';

export function App() {
  const [phase, setPhase] = useState<SystemPhase>(() =>
    isSessionAuthenticated() ? 'desktop' : 'login',
  );

  useEffect(() => {
    document.title = APP_CONFIG.siteTitle;
    preloadSounds(['logon', 'logoff', 'startup', 'shutdown', 'error']);
  }, []);

  const handleLoginSuccess = useCallback(() => {
    setSessionAuthenticated(true);
    setPhase('welcome');
  }, []);

  const handleWelcomeDone = useCallback(() => setPhase('desktop'), []);

  const handleLogout = useCallback(() => {
    playSound('logoff');
    setSessionAuthenticated(false);
    setPhase('login');
  }, []);

  const handleShutdown = useCallback(() => {
    setSessionAuthenticated(false);
    setPhase('power-cycle');
  }, []);

  const handleRestarted = useCallback(() => {
    playSound('startup');
    setPhase('login');
  }, []);

  return (
    <MantineProvider theme={mantineXpTheme} forceColorScheme="light">
      {phase === 'desktop' && (
        <WindowManagerProvider>
          <ClippyProvider>
            <Desktop onLogout={handleLogout} onShutdown={handleShutdown} />
          </ClippyProvider>
        </WindowManagerProvider>
      )}
      {phase === 'welcome' && (
        <WelcomeScreen userName={APP_CONFIG.userName} onDone={handleWelcomeDone} />
      )}
      {phase === 'login' && (
        <LoginScreen onLoginSuccess={handleLoginSuccess} onShutdown={handleShutdown} />
      )}
      {phase === 'power-cycle' && <PowerCycleScreen onRestarted={handleRestarted} />}
    </MantineProvider>
  );
}

export default App;
