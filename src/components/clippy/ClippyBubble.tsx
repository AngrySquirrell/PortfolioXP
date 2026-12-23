import { useEffect, useState, type FormEvent } from 'react';
import { CloseButton, Group, Stack, Text, TextInput } from '@mantine/core';
import { getClippyLink } from '../../services/clippyCommands';
import type { ClippyBubbleData } from '../../types/clippy';
import styles from './ClippyBubble.module.scss';

const MIN_DISPLAY_MS = 10_000;
const DISPLAY_MS_PER_CHAR = 75;
/** Délai supplémentaire laissé au visiteur quand Clippy lui pose une question. */
const REPLY_EXTRA_MS = 15_000;
const MAX_REPLY_LENGTH = 400;

interface ClippyBubbleProps {
  bubble: ClippyBubbleData;
  isLoading: boolean;
  onReply: (text: string) => void;
  onClose: () => void;
  onExpire: () => void;
}

/** Affiche les `noms de fichiers` entourés d'accents graves en gras. */
function renderMessage(message: string) {
  return message
    .split('`')
    .map((part, i) => (i % 2 === 1 ? <strong key={i}>{part}</strong> : part));
}

/** Bulle jaune du Compagnon Office. Le champ de réponse n'existe que si Clippy y invite. */
export function ClippyBubble({ bubble, isLoading, onReply, onClose, onExpire }: ClippyBubbleProps) {
  const hasFailed = bubble.failedReply !== undefined;
  const link = getClippyLink(bubble.command);
  const [reply, setReply] = useState(bubble.failedReply ?? '');
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const isBusy = isHovered || isFocused || isLoading || (reply !== '' && bubble.expectsReply);

  // La bulle s'efface seule, sauf si le visiteur s'en sert ou si sa réponse attend un nouvel essai.
  useEffect(() => {
    if (isBusy) return;
    const delay =
      Math.max(MIN_DISPLAY_MS, bubble.message.length * DISPLAY_MS_PER_CHAR) +
      (bubble.expectsReply ? REPLY_EXTRA_MS : 0);
    const timer = window.setTimeout(onExpire, delay);
    return () => window.clearTimeout(timer);
  }, [bubble, isBusy, onExpire]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (reply.trim()) onReply(reply);
  };

  return (
    <div
      className={styles.bubble}
      onPointerEnter={() => setIsHovered(true)}
      onPointerLeave={() => setIsHovered(false)}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
    >
      <CloseButton
        size="xs"
        className={styles.closeBtn}
        onClick={onClose}
        aria-label="Fermer la bulle de Clippy"
      />
      <Stack gap={8}>
        <Text className={styles.message} role={hasFailed ? 'alert' : 'status'}>
          {isLoading ? 'Hmm, laissez-moi réfléchir...' : renderMessage(bubble.message)}
        </Text>

        {link && !isLoading && (
          <a
            className={styles.quickReply}
            href={link.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className={styles.bullet} aria-hidden="true" />
            Ouvrir {link.label} ↗
          </a>
        )}

        {bubble.expectsReply && !isLoading && (
          <>
            {bubble.quickReplies.length > 0 && (
              <Stack gap={3} align="flex-start">
                {bubble.quickReplies.map((text) => (
                  <button
                    key={text}
                    type="button"
                    className={styles.quickReply}
                    onClick={() => onReply(text)}
                  >
                    <span className={styles.bullet} aria-hidden="true" />
                    {text}
                  </button>
                ))}
              </Stack>
            )}
            {/* Une question locale n'accepte que ses choix : aucune IA ne lirait un texte libre. */}
            {bubble.replyToken && (
              <form onSubmit={handleSubmit}>
                <Group gap={5} wrap="nowrap">
                  <TextInput
                    className={styles.replyInput}
                    value={reply}
                    onChange={(e) => setReply(e.currentTarget.value)}
                    placeholder={bubble.replyPrompt ?? undefined}
                    maxLength={MAX_REPLY_LENGTH}
                    aria-label="Répondre à Clippy"
                  />
                  <button type="submit" className="xp-classic-btn" disabled={!reply.trim()}>
                    {hasFailed ? 'Réessayer' : 'OK'}
                  </button>
                </Group>
              </form>
            )}
          </>
        )}
      </Stack>
    </div>
  );
}
