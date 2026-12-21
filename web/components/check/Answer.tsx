import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { VerdictBadge } from "@/components/check/VerdictBadge";
import type { CheckSource } from "@/lib/check/sources";
import { splitByVerdicts } from "@/lib/check/verdict";

function safeHttps(href: string | undefined): string | null {
  if (!href) return null;
  try {
    return new URL(href).protocol === "https:" ? href : null;
  } catch {
    return null;
  }
}

const components: Components = {
  a: ({ href, children }) => {
    const url = safeHttps(href);
    if (!url) return <span>{children}</span>;
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-2 hover:text-primary-2">
        {children}
      </a>
    );
  },
  img: () => null,
};

/** An agent answer: verdict badges, then the markdown body (no raw HTML, https links only), then the cited sources. */
export function Answer({ content, sources }: { content: string; sources: CheckSource[] }) {
  const sections = splitByVerdicts(content);
  return (
    <div className="flex flex-col gap-3">
      {sections.map((section, i) => (
        <section key={i} className="flex flex-col gap-3">
          {section.verdict && (
            <div>
              <VerdictBadge verdict={section.verdict} />
            </div>
          )}
          {section.body && (
            <div className="answer text-[15px] leading-relaxed text-ink-2">
              <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml urlTransform={(u) => u} components={components}>
                {section.body}
              </ReactMarkdown>
            </div>
          )}
        </section>
      ))}
      {sources.length > 0 && (
        <div className="rounded-xl bg-soft p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-muted">Pages it actually read</p>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm">
            {sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2 hover:text-primary-2">
                  {s.title}
                </a>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
