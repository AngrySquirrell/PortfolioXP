import { useEffect, useState } from 'react';
import { Badge, Group, Stack, Text } from '@mantine/core';
import { PERSONAL_PROJECTS, type ProjectItem } from '../../config/projectsConfig';
import { useClippyEmit } from '../../context/ClippyContext';
import { useWindowManager } from '../../context/WindowManagerContext';
import { FolderIcon, ProjectFileIcon } from '../icons/XpIcons';
import styles from './ProjectsFolderApp.module.scss';

type ViewMode = 'icons' | 'details';

const STATUS_BADGE_COLOR: Record<ProjectItem['status'], string> = {
  Terminé: 'green',
  'En cours': 'xpBlue',
  Prototype: 'orange',
};

export function ProjectsFolderApp() {
  const [viewMode, setViewMode] = useState<ViewMode>('icons');
  const [selectedId, setSelectedId] = useState<string | null>(
    PERSONAL_PROJECTS[0]?.id ?? null,
  );
  const [openedProjectId, setOpenedProjectId] = useState<string | null>(null);

  const emitClippyAction = useClippyEmit();
  const { target } = useWindowManager().windows.projets;

  const selectedProject =
    PERSONAL_PROJECTS.find((p) => p.id === selectedId) ?? null;
  const openedProject =
    PERSONAL_PROJECTS.find((p) => p.id === openedProjectId) ?? null;

  const address = openedProject
    ? `C:\\Portfolio\\Bureau\\projets\\${openedProject.shortLabel}`
    : 'C:\\Portfolio\\Bureau\\projets';

  const openProject = (id: string) => {
    setSelectedId(id);
    setOpenedProjectId(id);
    const project = PERSONAL_PROJECTS.find((p) => p.id === id);
    if (project) {
      emitClippyAction({
        type: 'projets:inspect',
        payload: {
          project: project.title,
          summary: project.summary,
          stack: project.stack.join(', '),
        },
        signature: `projets:inspect:${id}`,
      });
    }
  };

  // Ouverture demandée depuis l'extérieur de la fenêtre, par exemple par Clippy.
  useEffect(() => {
    if (target) openProject(target.itemId);
  }, [target]);

  const goParent = () => {
    setOpenedProjectId(null);
  };

  return (
    <div className={styles.explorerRoot}>
      <div className={styles.menuBar}>
        <span className={styles.menuLabel}>Fichier</span>
        <span className={styles.menuLabel}>Édition</span>
        <span className={styles.menuLabel}>Affichage</span>
        <span className={styles.menuLabel}>Favoris</span>
        <span className={styles.menuLabel}>Outils</span>
        <span className={styles.menuLabel}>?</span>
      </div>

      <div className={styles.toolbar}>
        <button
          type="button"
          className="xp-classic-btn"
          disabled={!openedProject}
          onClick={goParent}
          aria-label="Revenir au dossier projets"
        >
          <img src="/icons/ie-back.png" alt="" width={16} height={16} />
          <span>Précédente</span>
        </button>
        <button
          type="button"
          className="xp-classic-btn"
          disabled={!openedProject}
          onClick={goParent}
        >
          <FolderIcon size={16} />
          <span>Dossier parent</span>
        </button>

        {!openedProject && (
          <div className={styles.viewSwitch}>
            <button
              type="button"
              className={`xp-classic-btn ${viewMode === 'icons' ? styles.activeTool : ''}`}
              onClick={() => setViewMode('icons')}
            >
              Icônes
            </button>
            <button
              type="button"
              className={`xp-classic-btn ${viewMode === 'details' ? styles.activeTool : ''}`}
              onClick={() => setViewMode('details')}
            >
              Détails
            </button>
          </div>
        )}
      </div>

      <div className={styles.addressBar}>
        <span className={styles.addressLabel}>Adresse</span>
        <div className={styles.addressField} title={address}>
          <FolderIcon size={14} />
          <span>{address}</span>
        </div>
      </div>

      <div className={styles.workspace}>
        <aside className={styles.taskPane} aria-label="Volet des tâches">
          <div className={styles.taskCard}>
            <div className={styles.taskCardHeader}>Tâches des projets</div>
            <div className={styles.taskCardBody}>
              {openedProject ? (
                <>
                  <button
                    type="button"
                    className={styles.taskLink}
                    onClick={goParent}
                  >
                    ← Revenir au dossier projets
                  </button>
                  {openedProject.repoUrl && (
                    <a
                      href={openedProject.repoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.taskLink}
                    >
                      Ouvrir le dépôt GitHub ↗
                    </a>
                  )}
                  {openedProject.demoUrl && (
                    <a
                      href={openedProject.demoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.taskLink}
                    >
                      Ouvrir la démo ↗
                    </a>
                  )}
                </>
              ) : selectedProject ? (
                <>
                  <button
                    type="button"
                    className={styles.taskLink}
                    onClick={() => openProject(selectedProject.id)}
                  >
                    Ouvrir « {selectedProject.shortLabel} »
                  </button>
                  {selectedProject.repoUrl && (
                    <a
                      href={selectedProject.repoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.taskLink}
                    >
                      Dépôt GitHub ↗
                    </a>
                  )}
                </>
              ) : (
                <span className={styles.taskMuted}>
                  Sélectionnez un projet pour afficher les actions.
                </span>
              )}
            </div>
          </div>

          <div className={styles.taskCard}>
            <div className={styles.taskCardHeader}>Détails</div>
            <div className={styles.taskCardBody}>
              {openedProject ?? selectedProject ? (
                <Stack gap={6}>
                  <Text size="xs" fw={700}>
                    {(openedProject ?? selectedProject)!.title}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {(openedProject ?? selectedProject)!.status} •{' '}
                    {(openedProject ?? selectedProject)!.year}
                  </Text>
                  <Text size="xs">
                    {(openedProject ?? selectedProject)!.summary}
                  </Text>
                </Stack>
              ) : (
                <Text size="xs" c="dimmed">
                  Dossier système — {PERSONAL_PROJECTS.length} projet(s)
                </Text>
              )}
            </div>
          </div>
        </aside>

        <div className={styles.contentPane}>
          {openedProject ? (
            <article key={openedProject.id} className={styles.projectDetail}>
              <header className={styles.detailHeader}>
                <ProjectFileIcon size={40} />
                <div className={styles.detailTitleWrap}>
                  <h2 className={styles.detailTitle}>{openedProject.title}</h2>
                  <Group gap={8} mt={4}>
                    <Badge
                      size="sm"
                      color={STATUS_BADGE_COLOR[openedProject.status]}
                      variant="light"
                    >
                      {openedProject.status}
                    </Badge>
                    <Badge size="sm" color="gray" variant="outline">
                      {openedProject.year}
                    </Badge>
                  </Group>
                </div>
              </header>

              <p className={styles.detailDescription}>
                {openedProject.description}
              </p>

              <section className={styles.detailSection}>
                <h3>Technologies</h3>
                <Group gap={6} wrap="wrap">
                  {openedProject.stack.map((tech) => (
                    <Badge key={tech} size="sm" color="xpBlue" variant="light">
                      {tech}
                    </Badge>
                  ))}
                </Group>
              </section>

              {openedProject.highlights && openedProject.highlights.length > 0 && (
                <section className={styles.detailSection}>
                  <h3>Points clés</h3>
                  <ul className={styles.highlightsList}>
                    {openedProject.highlights.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </section>
              )}

              <div className={styles.detailActions}>
                {openedProject.repoUrl && (
                  <a
                    href={openedProject.repoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="xp-classic-btn"
                  >
                    Voir sur GitHub ↗
                  </a>
                )}
                {openedProject.demoUrl && (
                  <a
                    href={openedProject.demoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="xp-classic-btn"
                  >
                    Ouvrir la démo ↗
                  </a>
                )}
                <button
                  type="button"
                  className="xp-classic-btn"
                  onClick={goParent}
                >
                  ← Retour aux projets
                </button>
              </div>
            </article>
          ) : PERSONAL_PROJECTS.length === 0 ? (
            <div className={styles.emptyState}>
              Aucun projet configuré dans <code>src/config/projectsConfig.ts</code>.
            </div>
          ) : viewMode === 'icons' ? (
            <div className={styles.iconGrid} role="list" aria-label="Liste des projets">
              {PERSONAL_PROJECTS.map((project) => {
                const isSelected = selectedId === project.id;
                return (
                  <button
                    key={project.id}
                    type="button"
                    role="listitem"
                    className={`${styles.folderItem} ${isSelected ? styles.selected : ''}`}
                    onClick={() => setSelectedId(project.id)}
                    onDoubleClick={() => openProject(project.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') openProject(project.id);
                    }}
                    title={`${project.title} — Double-cliquer pour ouvrir`}
                  >
                    <ProjectFileIcon size={36} />
                    <span className={styles.itemLabel}>{project.shortLabel}</span>
                    <span className={styles.itemSub}>{project.year}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <table className={styles.detailsTable}>
              <thead>
                <tr>
                  <th>Nom</th>
                  <th>Année</th>
                  <th>Statut</th>
                  <th>Technologies</th>
                </tr>
              </thead>
              <tbody>
                {PERSONAL_PROJECTS.map((project) => {
                  const isSelected = selectedId === project.id;
                  return (
                    <tr
                      key={project.id}
                      className={isSelected ? styles.rowSelected : ''}
                      onClick={() => setSelectedId(project.id)}
                      onDoubleClick={() => openProject(project.id)}
                    >
                      <td className={styles.nameCell}>
                        <ProjectFileIcon size={16} />
                        <span>{project.title}</span>
                      </td>
                      <td>{project.year}</td>
                      <td>{project.status}</td>
                      <td>{project.stack.join(', ')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <footer className={styles.statusBar}>
        <span>
          {openedProject
            ? `Projet : ${openedProject.title}`
            : `${PERSONAL_PROJECTS.length} objet${PERSONAL_PROJECTS.length > 1 ? 's' : ''}`}
        </span>
        <span>
          {openedProject
            ? openedProject.status
            : selectedProject
              ? `Sélection : ${selectedProject.shortLabel}`
              : 'Dossier projets'}
        </span>
      </footer>
    </div>
  );
}
