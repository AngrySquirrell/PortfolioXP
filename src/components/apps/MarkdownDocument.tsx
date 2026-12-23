import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/** Rendu Markdown, isolé pour n'être téléchargé qu'à l'ouverture d'un document. */
export default function MarkdownDocument({ markdown }: { markdown: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        a: ({ href, children }) => (
          <a href={href} target="_blank" rel="noopener noreferrer">
            {children}
          </a>
        ),
      }}
    >
      {markdown}
    </ReactMarkdown>
  );
}
