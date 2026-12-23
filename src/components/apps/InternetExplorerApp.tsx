import { useState, type FormEvent } from 'react';
import { APP_CONFIG } from '../../config/appConfig';
import { playSound } from '../../audio/soundManager';
import { useClippyEmit } from '../../context/ClippyContext';
import { InternetExplorerIcon } from '../icons/XpIcons';
import styles from './InternetExplorerApp.module.scss';

const BLOCKED_FRAME_HOSTS = [
  'youtube.com',
  'youtu.be',
  'google.',
  'github.com',
  'linkedin.com',
  'x.com',
  'twitter.com',
  'facebook.com',
  'instagram.com',
];

function normalizeUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return APP_CONFIG.internetExplorer.homeUrl;
  if (trimmed.startsWith('xp://')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[^\s]+\.[^\s]{2,}$/i.test(trimmed)) return `https://${trimmed}`;
  return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
}

function getBlockedHostReason(url: string): 'google' | 'youtube' | 'other' | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if ((host.includes('youtube.com') || host.includes('youtu.be')) && !parsed.pathname.startsWith('/embed/')) {
      return 'youtube';
    }
    if (host.includes('google.')) {
      return 'google';
    }
    if (BLOCKED_FRAME_HOSTS.some((blocked) => host.includes(blocked))) {
      return 'other';
    }
    return null;
  } catch {
    return null;
  }
}

/** Vie privée : seul le nom du site est signalé à Clippy, ni l'URL complète ni la recherche. */
function getSiteName(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return 'adresse invalide';
  }
}

export function InternetExplorerApp() {
  const homeUrl = APP_CONFIG.internetExplorer.homeUrl;
  const emitClippyAction = useClippyEmit();
  const [history, setHistory] = useState<string[]>([homeUrl]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);
  const [addressInput, setAddressInput] = useState<string>(homeUrl);
  const [googleQuery, setGoogleQuery] = useState<string>('');
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [favoritesOpen, setFavoritesOpen] = useState<boolean>(false);

  const currentUrl = history[historyIndex];
  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;

  const navigateTo = (targetUrl: string) => {
    const normalized = normalizeUrlInput(targetUrl);
    playSound('navigate');
    const nextHistory = [...history.slice(0, historyIndex + 1), normalized];
    setHistory(nextHistory);
    setHistoryIndex(nextHistory.length - 1);
    setAddressInput(normalized);
    setFavoritesOpen(false);
    if (normalized !== homeUrl) {
      const host = getSiteName(normalized);
      emitClippyAction({
        type: 'ie:navigate',
        payload: { host },
        signature: `ie:navigate:${host}`,
      });
    }
  };

  const handleGoBack = () => {
    if (!canGoBack) return;
    const nextIdx = historyIndex - 1;
    setHistoryIndex(nextIdx);
    setAddressInput(history[nextIdx]);
  };

  const handleGoForward = () => {
    if (!canGoForward) return;
    const nextIdx = historyIndex + 1;
    setHistoryIndex(nextIdx);
    setAddressInput(history[nextIdx]);
  };

  const handleAddressSubmit = (e: FormEvent) => {
    e.preventDefault();
    navigateTo(addressInput);
  };

  const handleGoogleSearch = (e: FormEvent) => {
    e.preventDefault();
    const query = googleQuery.trim();
    const target = query
      ? `https://www.google.com/search?q=${encodeURIComponent(query)}`
      : 'https://www.google.com';
    window.open(target, '_blank', 'noopener,noreferrer');
  };

  const isHome = currentUrl === homeUrl;
  const blockedReason = !isHome ? getBlockedHostReason(currentUrl) : null;

  return (
    <div className={styles.ieRoot} onClick={() => favoritesOpen && setFavoritesOpen(false)}>
      {/* Barre de menus */}
      <div className={styles.menuBar}>
        <span className={styles.menuLabel}>Fichier</span>
        <span className={styles.menuLabel}>Édition</span>
        <span className={styles.menuLabel}>Affichage</span>
        <div className={styles.favoritesDropdownWrap}>
          <button
            type="button"
            className={`${styles.menuButton} ${favoritesOpen ? styles.menuOpen : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              setFavoritesOpen((prev) => !prev);
            }}
          >
            Favoris ▾
          </button>
          {favoritesOpen && (
            <div className={styles.favoritesMenu} onClick={(e) => e.stopPropagation()}>
              {APP_CONFIG.internetExplorer.favorites.map((fav) => (
                <button
                  key={fav.id}
                  type="button"
                  className={styles.favoriteMenuItem}
                  onClick={() => navigateTo(fav.url)}
                >
                  <span className={styles.favStar}>★</span>
                  <span>{fav.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <span className={styles.menuLabel}>Outils</span>
        <span className={styles.menuLabel}>?</span>
      </div>

      {/* Barre d'outils standard */}
      <div className={styles.toolbar}>
        <button
          type="button"
          className="xp-classic-btn"
          disabled={!canGoBack}
          onClick={handleGoBack}
        >
          <img src="/icons/ie-back.png" alt="" width={16} height={16} />
          <span>Précédente</span>
        </button>
        <button
          type="button"
          className="xp-classic-btn"
          disabled={!canGoForward}
          onClick={handleGoForward}
        >
          <img src="/icons/ie-forward.png" alt="" width={16} height={16} />
          <span>Suivante</span>
        </button>
        <button
          type="button"
          className="xp-classic-btn"
          onClick={() => setReloadNonce((n) => n + 1)}
        >
          <img src="/icons/ie-refresh.png" alt="" width={16} height={16} />
          <span>Actualiser</span>
        </button>
        <button
          type="button"
          className="xp-classic-btn"
          onClick={() => navigateTo(homeUrl)}
        >
          <img src="/icons/ie-home.png" alt="" width={16} height={16} />
          <span>Démarrage</span>
        </button>
      </div>

      {/* Barre d'adresse */}
      <form className={styles.addressBar} onSubmit={handleAddressSubmit}>
        <label htmlFor="xp-ie-address" className={styles.addressLabel}>
          Adresse
        </label>
        <input
          id="xp-ie-address"
          type="text"
          className={styles.addressInput}
          value={addressInput}
          onChange={(e) => setAddressInput(e.currentTarget.value)}
          aria-label="Barre d'adresse Internet Explorer"
        />
        <button type="submit" className={styles.goBtn}>
          OK
        </button>
      </form>

      {/* Barre des liens favoris */}
      <div className={styles.linksBar}>
        <span className={styles.linksCaption}>Liens</span>
        {APP_CONFIG.internetExplorer.favorites.map((fav) => (
          <button
            key={fav.id}
            type="button"
            className={styles.linkChip}
            onClick={() => navigateTo(fav.url)}
            title={fav.url}
          >
            ★ {fav.label}
          </button>
        ))}
      </div>

      {/* Zone de navigation */}
      <div className={styles.viewport}>
        {isHome ? (
          <div className={styles.homePage}>
            <header className={styles.homeHero}>
              <InternetExplorerIcon size={44} />
              <div>
                <h2 className={styles.homeTitle}>Microsoft Internet Explorer — Accueil</h2>
                <p className={styles.homeSubtitle}>
                  Portail de navigation — {APP_CONFIG.siteTitle}
                </p>
              </div>
            </header>

            <div className={styles.homeGrid}>
              <section className={styles.homeCard}>
                <h3>Recherche rapide Google</h3>
                <form className={styles.googleForm} onSubmit={handleGoogleSearch}>
                  <input
                    type="text"
                    className={styles.googleInput}
                    placeholder="Rechercher sur Google (ouvre un nouvel onglet)..."
                    value={googleQuery}
                    onChange={(e) => setGoogleQuery(e.currentTarget.value)}
                  />
                  <button type="submit" className="xp-classic-btn">
                    Rechercher ↗
                  </button>
                </form>
              </section>

              <section className={styles.homeCard}>
                <h3>Favoris enregistrés</h3>
                <p className={styles.cardIntro}>
                  Accédez rapidement aux favoris enregistrés ou explorez le web ci-dessous :
                </p>
                <div className={styles.favCards}>
                  {APP_CONFIG.internetExplorer.favorites.map((fav) => (
                    <div key={fav.id} className={styles.favRow}>
                      <div>
                        <div className={styles.favTitle}>★ {fav.label}</div>
                        <div className={styles.favDesc}>{fav.description}</div>
                        <div className={styles.favUrl}>{fav.url}</div>
                      </div>
                      <div className={styles.favActions}>
                        {fav.externalOnly ? (
                          <a
                            href={fav.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="xp-classic-btn"
                          >
                            Ouvrir dans un onglet ↗
                          </a>
                        ) : (
                          <button
                            type="button"
                            className="xp-classic-btn"
                            onClick={() => navigateTo(fav.url)}
                          >
                            Visiter
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        ) : blockedReason ? (
          <div className={styles.blockedPage}>
            <div className={styles.blockedCard}>
              <div className={styles.blockedHeader}>
                <span className={styles.infoBadge}>i</span>
                <h3>
                  {blockedReason === 'google'
                    ? 'Google bloque l’affichage en cadre intégré (iframe)'
                    : 'Ouverture externe requise par ce site'}
                </h3>
              </div>
              <p>
                Pour des raisons de sécurité (<code>X-Frame-Options</code> / CSP), ce site refuse
                d’être affiché à l’intérieur d’une fenêtre intégrée :
              </p>
              <div className={styles.blockedUrl}>{currentUrl}</div>

              {blockedReason === 'google' && (
                <form className={styles.googleForm} onSubmit={handleGoogleSearch} style={{ marginBottom: 14 }}>
                  <input
                    type="text"
                    className={styles.googleInput}
                    placeholder="Lancer directement une recherche Google..."
                    value={googleQuery}
                    onChange={(e) => setGoogleQuery(e.currentTarget.value)}
                  />
                  <button type="submit" className="xp-classic-btn">
                    Rechercher sur Google ↗
                  </button>
                </form>
              )}

              <div className={styles.blockedActions}>
                <a
                  href={currentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="xp-classic-btn"
                >
                  Ouvrir dans un nouvel onglet ↗
                </a>
                <button
                  type="button"
                  className="xp-classic-btn"
                  onClick={() => navigateTo(homeUrl)}
                >
                  Revenir à l'accueil IE
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className={styles.iframeWrapper}>
            <div className={styles.iframeNotice}>
              <span>Navigation : {currentUrl}</span>
              <a
                href={currentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.externalLink}
              >
                Ouvrir dans un nouvel onglet ↗
              </a>
            </div>
            <iframe
              key={`${currentUrl}-${reloadNonce}`}
              src={currentUrl}
              title={`Internet Explorer — ${currentUrl}`}
              className={styles.webFrame}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            />
          </div>
        )}
      </div>

      {/* Barre d'état IE */}
      <footer className={styles.statusBar}>
        <span>{isHome ? 'Terminé' : `Page : ${currentUrl}`}</span>
        <span className={styles.zoneStatus}>
          <img src="/icons/earth.png" alt="" width={14} height={14} />
          <span>Zone Internet</span>
        </span>
      </footer>
    </div>
  );
}
