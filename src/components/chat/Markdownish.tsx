import type { ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { jsonToTable } from "@/lib/fundsxp/client/tableUtils";

const tableWrap = (children: ReactNode) => (
  <div className="my-4 overflow-x-auto rounded-xl border border-[#2c2c2c]">
    <table className="w-full border-collapse text-left text-[13.5px]">{children}</table>
  </div>
);

/* GitHub-flavored markdown for chat answers. FundsXP answers lean on tables, headings and
   lists. react-markdown never renders raw HTML from the text, so this stays safe. */
const components: Components = {
  h1: ({ children }) => <h2 className="mt-6 mb-2 text-lg font-semibold text-white">{children}</h2>,
  h2: ({ children }) => <h3 className="mt-6 mb-2 text-base font-semibold text-white">{children}</h3>,
  h3: ({ children }) => <h4 className="mt-5 mb-2 text-[15px] font-semibold text-white">{children}</h4>,
  h4: ({ children }) => <h5 className="mt-4 mb-1.5 text-[15px] font-semibold text-[#e6e6e6]">{children}</h5>,
  p: ({ children }) => <p className="my-3">{children}</p>,
  strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
  ul: ({ children }) => <ul className="my-3 list-disc space-y-1.5 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="my-3 list-decimal space-y-1.5 pl-5">{children}</ol>,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-[#7aa2ff] underline underline-offset-2">
      {children}
    </a>
  ),
  hr: () => <hr className="my-5 border-[#2c2c2c]" />,
  blockquote: ({ children }) => <blockquote className="my-3 border-l-2 border-[#3b6cf6] pl-4 text-[#cfcfcf]">{children}</blockquote>,
  // The FundsXP prompt asks the model to send large tables as a ```json block of row objects;
  // render those as tables, as the FundsXPAI app does. Other code shows as code.
  // Fenced blocks are styled in `code` (it knows the language), so `pre` adds nothing.
  pre: ({ children }) => <>{children}</>,
  code: ({ className, children }) => {
    if (/language-json/.test(className || "")) {
      try {
        const table = jsonToTable(JSON.parse(String(children)));
        if (table) {
          return (
            <>
              {tableWrap(
                <>
                  <thead className="bg-[#1a1a1a] text-white">
                    <tr>{table.headers.map((h, j) => <th key={j} className="border-b border-[#2c2c2c] px-3 py-2 font-semibold whitespace-nowrap">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row, i) => (
                      <tr key={i}>{row.map((v, j) => <td key={j} className="border-b border-[#232323] px-3 py-2 align-top">{v}</td>)}</tr>
                    ))}
                  </tbody>
                </>,
              )}
            </>
          );
        }
      } catch {
        /* still streaming or not JSON: show as code */
      }
    }
    if (/language-/.test(className || "")) {
      return (
        <pre className="my-3 overflow-x-auto rounded-lg bg-[#1a1a1a] p-3 text-[13px]">
          <code>{children}</code>
        </pre>
      );
    }
    return <code className="rounded bg-[#1d1d1d] px-1.5 py-0.5 text-[13px]">{children}</code>;
  },
  table: ({ children }) => tableWrap(children),
  thead: ({ children }) => <thead className="bg-[#1a1a1a] text-white">{children}</thead>,
  th: ({ children }) => <th className="border-b border-[#2c2c2c] px-3 py-2 font-semibold whitespace-nowrap">{children}</th>,
  td: ({ children }) => <td className="border-b border-[#232323] px-3 py-2 align-top">{children}</td>,
};

export function Markdownish({ text }: { text: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {text}
    </ReactMarkdown>
  );
}
