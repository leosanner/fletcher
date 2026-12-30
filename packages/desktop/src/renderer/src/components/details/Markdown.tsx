import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

// The file's headings go below the panel's own, and a heading stays close to
// what it names. Nothing in a file leaves the app or loads from outside it.
const components: Components = {
  h1: ({ children }) => <h3 className="text-heading">{children}</h3>,
  h2: ({ children }) => <h4 className="-mb-3 text-title">{children}</h4>,
  h3: ({ children }) => <h5 className="-mb-3 text-title">{children}</h5>,
  ul: ({ children }) => <ul className="list-inside list-disc">{children}</ul>,
  ol: ({ children }) => (
    <ol className="list-inside list-decimal">{children}</ol>
  ),
  pre: ({ children }) => (
    <pre className="whitespace-pre-wrap break-words bg-bg-raised px-3.5 py-3 font-mono text-mono">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <table className="border-collapse text-left">{children}</table>
  ),
  th: ({ children }) => (
    <th className="border border-border-hairline px-2.5 py-1.5 text-label">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border border-border-hairline px-2.5 py-1.5">{children}</td>
  ),
  code: ({ children }) => <code className="font-mono">{children}</code>,
  a: ({ children }) => <span className="underline">{children}</span>,
  img: ({ alt }) => <span className="text-text-muted">{alt}</span>,
};

export function Markdown({ children }: { children: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {children}
    </ReactMarkdown>
  );
}
