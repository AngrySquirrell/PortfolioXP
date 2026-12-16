import { APP_CONFIG } from '../../config/appConfig';
import { PowerIcon, UserAvatarIcon, WindowsFlagIcon } from '../icons/XpIcons';
import styles from './LoginScreen.module.scss';

interface LoginScreenProps {
  onLoginSuccess: () => void;
  onShutdown: () => void;
}

export function LoginScreen({ onLoginSuccess, onShutdown }: LoginScreenProps) {
  return (
    <main className={styles.loginPage}>
      <header className={styles.topBand} />

      <section className={styles.centerCanvas} aria-label="Écran de connexion Windows XP">
        <div className={styles.splitContainer}>
          <div className={styles.leftColumn}>
            <div className={styles.brandHeader}>
              <WindowsFlagIcon size={46} />
              <div className={styles.brandTitles}>
                <span className={styles.brandPrefix}>Microsoft&apos;s</span>
                <div className={styles.brandMain}>
                  <span>Windows</span>
                  <span className={styles.xpSuperscript}>XP</span>
                </div>
              </div>
            </div>
            <p className={styles.instruction}>
              Pour commencer, cliquez sur votre nom d&apos;utilisateur
            </p>
          </div>

          <div className={styles.verticalDivider} aria-hidden="true" />

          <div className={styles.rightColumn} role="list" aria-label="Comptes utilisateurs">
            <div role="listitem" style={{ width: '100%', maxWidth: 400 }}>
              <button
                type="button"
                className={`${styles.userCard} ${styles.userCardSelected} ${styles.userCardInteractive}`}
                onClick={onLoginSuccess}
                aria-label={`Ouvrir la session ${APP_CONFIG.userName}`}
              >
                <div className={styles.avatarBox}>
                  <UserAvatarIcon
                    size={56}
                    src={APP_CONFIG.userAvatarUrl}
                    userName={APP_CONFIG.userName}
                  />
                </div>

                <div className={styles.userFormArea}>
                  <div className={styles.userName}>{APP_CONFIG.userName}</div>
                  {APP_CONFIG.userSubtitle && (
                    <div className={styles.userRole}>{APP_CONFIG.userSubtitle}</div>
                  )}
                </div>

                <span className={styles.goButton} aria-hidden="true">
                  →
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <footer className={styles.bottomBand}>
        <div className={styles.footerLeft}>
          <button
            type="button"
            className={styles.powerButton}
            onClick={onShutdown}
            aria-label="Arrêter l'ordinateur"
          >
            <PowerIcon size={28} />
            <span>Arrêter l&apos;ordinateur</span>
          </button>
        </div>
        <div className={styles.footerRight}>
          <span>Session ouverte.</span>
          <span>Vous pouvez fermer la session à tout moment depuis le menu Démarrer.</span>
        </div>
      </footer>
    </main>
  );
}
