import { useState } from 'react';
import type { HelpTopic, HelpTopicTree, MathBlock } from '../../services/helpService';
import ScreenshotPlaceholder from './ScreenshotPlaceholder';

interface Props {
  topic: HelpTopic;
  subTopics?: HelpTopicTree[];
  screenshotNumbers?: Map<string, number>;
  onNavigate?: (slug: string) => void;
}

// ── Inline text formatter ──────────────────────────────────────────────────────
// Supports **bold**, *italic*, and [[slug|Label]] cross-topic links.

const INLINE_RE = /(\*\*[^*]+\*\*|\*[^*]+\*|\[\[[^\]]+\]\])/g;

function renderToken(token: string, idx: number, onNavigate?: (slug: string) => void): React.ReactNode {
  if (token.startsWith('**') && token.endsWith('**')) {
    return <strong key={idx} className="font-semibold text-gray-900 dark:text-white">{token.slice(2, -2)}</strong>;
  }
  if (token.startsWith('*') && token.endsWith('*')) {
    return <em key={idx} className="italic">{token.slice(1, -1)}</em>;
  }
  if (token.startsWith('[[') && token.endsWith(']]')) {
    const inner = token.slice(2, -2);
    const pipeIdx = inner.indexOf('|');
    const slug = pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner;
    const label = pipeIdx >= 0 ? inner.slice(pipeIdx + 1) : inner;
    return (
      <button
        key={idx}
        onClick={() => onNavigate?.(slug)}
        className="text-indigo-600 dark:text-indigo-400 underline underline-offset-2 hover:text-indigo-800 dark:hover:text-indigo-300 transition-colors"
      >
        {label}
      </button>
    );
  }
  return token;
}

function InlineText({ text, onNavigate }: { text: string; onNavigate?: (slug: string) => void }) {
  const parts = text.split(INLINE_RE);
  return <>{parts.map((part, i) => renderToken(part, i, onNavigate))}</>;
}

// ── "For the nerds" collapsible math section ───────────────────────────────────

interface KatexModule {
  renderToString: (latex: string, opts: { displayMode: boolean; throwOnError: boolean }) => string;
}

function MathBlockCard({ block, katex }: { block: MathBlock; katex: KatexModule }) {
  const rendered = katex.renderToString(block.latex, { displayMode: true, throwOnError: false });
  return (
    <div className="space-y-3">
      <h4 className="text-sm font-semibold text-indigo-600 dark:text-indigo-300">{block.heading}</h4>
      {block.description && (
        <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">{block.description}</p>
      )}
      {/*
        KaTeX renders SVG/HTML with its own internal colours. Setting `color: inherit`
        on the container lets the OS dark/light preference flow through into the math.
        The wrapper uses explicit text colours so dark mode gets white and light mode
        gets black, both of which KaTeX honours via `currentColor`.
      */}
      <div
        className="py-2 px-4 rounded-lg overflow-x-auto text-center text-gray-900 dark:text-white"
        dangerouslySetInnerHTML={{ __html: rendered }}
      />
    </div>
  );
}

function ForTheNerds({ blocks }: { blocks: MathBlock[] }) {
  const [open, setOpen] = useState(false);
  const [katex, setKatex] = useState<KatexModule | null>(null);
  const [loading, setLoading] = useState(false);

  const handleToggle = async () => {
    if (!open && !katex) {
      setLoading(true);
      try {
        const mod = await import('katex');
        setKatex(mod.default as unknown as KatexModule);
      } finally {
        setLoading(false);
      }
    }
    setOpen(o => !o);
  };

  return (
    <section className="mt-8">
      <button
        onClick={handleToggle}
        className={`flex items-center gap-2.5 text-sm font-medium transition-colors group ${
          open
            ? 'text-indigo-600 dark:text-indigo-400'
            : 'text-gray-500 dark:text-gray-500'
        }`}
        aria-expanded={open}
      >
        <span
          className={`flex items-center justify-center w-7 h-7 rounded-lg border transition-colors ${
            open
              ? 'border-indigo-300 bg-indigo-50 dark:border-indigo-500/50 dark:bg-indigo-600/12'
              : 'border-gray-200 bg-transparent dark:border-white/8'
          }`}
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 11h.01M12 11h.01M15 11h.01M4 19h16a2 2 0 002-2V7a2 2 0 00-2-2H4a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
        </span>
        <span>For the nerds: how the maths works</span>
        {loading ? (
          <span className="w-3.5 h-3.5 border border-indigo-500 border-t-transparent rounded-full animate-spin" />
        ) : (
          <svg
            className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
            fill="none" stroke="currentColor" viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        )}
      </button>

      {open && katex && (
        <div
          className="mt-4 rounded-xl border border-indigo-200 dark:border-indigo-500/20 bg-indigo-50/50 dark:bg-transparent p-6 space-y-6"
        >
          <p className="text-xs text-gray-500 dark:text-gray-500 leading-relaxed">
            The following equations are taken directly from the algorithm implementation.
            All notation uses standard probability conventions:
            {' '}<em>phi</em> is the standard normal PDF, <em>Phi</em> is the standard normal CDF,
            and <em>N</em>(<em>mu</em>, <em>sigma</em><sup>2</sup>) denotes a Gaussian distribution.
          </p>
          <div className="space-y-5">
            {blocks.map((block, i) => (
              <div key={i}>
                <MathBlockCard block={block} katex={katex} />
                {i < blocks.length - 1 && (
                  <div className="mt-5 border-t border-gray-200 dark:border-white/5" />
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

// ── Main renderer ──────────────────────────────────────────────────────────────

const TopicRenderer = ({ topic, subTopics = [], screenshotNumbers, onNavigate }: Props) => {
  const sectionLabel = topic.steps_label ?? 'Steps';
  const isSteps = !topic.steps_label;

  return (
    <article className="max-w-3xl">
      <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white mb-6">{topic.title}</h1>

      {topic.intro && (
        <section className="mb-8">
          <h2 className="text-xs font-semibold text-gray-500 dark:text-gray-500 uppercase tracking-wider mb-3">Overview</h2>
          {topic.intro.split('\n\n').map((para, i) => (
            <p key={i} className="text-gray-700 dark:text-gray-300 text-base leading-relaxed mb-3 last:mb-0">
              <InlineText text={para} onNavigate={onNavigate} />
            </p>
          ))}
        </section>
      )}

      {topic.steps.length > 0 && (
        <section className="mb-8">
          <h2 className="text-xs font-semibold text-gray-500 dark:text-gray-500 uppercase tracking-wider mb-5">{sectionLabel}</h2>

          {isSteps ? (
            <ol className="space-y-8">
              {topic.steps.map((step, i) => (
                <li key={i} className="flex gap-4">
                  <span className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold mt-0.5 bg-indigo-100 text-indigo-700 dark:bg-indigo-600/20 dark:text-indigo-400">
                    {i + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-gray-900 dark:text-white text-base mb-1">{step.title}</h3>
                    <p className="text-gray-600 dark:text-gray-400 leading-relaxed text-sm">
                      <InlineText text={step.description} onNavigate={onNavigate} />
                    </p>
                    {step.image_url ? (
                      <figure className="my-4">
                        <img
                          src={step.image_url}
                          alt={step.screenshot_caption ?? step.title}
                          className="rounded-lg border border-gray-200 dark:border-white/10 w-full h-auto object-cover shadow-sm"
                        />
                        {step.screenshot_caption && (
                          <figcaption className="mt-2 text-xs text-gray-400 dark:text-gray-500 text-center">{step.screenshot_caption}</figcaption>
                        )}
                      </figure>
                    ) : step.screenshot_caption ? (
                      <ScreenshotPlaceholder
                        caption={step.screenshot_caption}
                        screenshotNumber={screenshotNumbers?.get(`${topic.slug}-${i}`)}
                      />
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <div className="space-y-6">
              {topic.steps.map((step, i) => (
                <div
                  key={i}
                  className="pl-4 border-l-2 border-indigo-200 dark:border-indigo-500/30"
                >
                  <h3 className="font-semibold text-gray-900 dark:text-white text-base mb-1">{step.title}</h3>
                  <p className="text-gray-600 dark:text-gray-400 leading-relaxed text-sm">
                    <InlineText text={step.description} onNavigate={onNavigate} />
                  </p>
                  {step.image_url ? (
                    <figure className="my-4">
                      <img
                        src={step.image_url}
                        alt={step.screenshot_caption ?? step.title}
                        className="rounded-lg border border-gray-200 dark:border-white/10 w-full h-auto object-cover shadow-sm"
                      />
                      {step.screenshot_caption && (
                        <figcaption className="mt-2 text-xs text-gray-400 dark:text-gray-500 text-center">{step.screenshot_caption}</figcaption>
                      )}
                    </figure>
                  ) : step.screenshot_caption ? (
                    <ScreenshotPlaceholder
                      caption={step.screenshot_caption}
                      screenshotNumber={screenshotNumbers?.get(`${topic.slug}-${i}`)}
                    />
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {topic.math_blocks?.length > 0 && (
        <ForTheNerds blocks={topic.math_blocks} />
      )}

      {topic.tips.length > 0 && (
        <section className="rounded-lg border border-indigo-200 dark:border-indigo-500/20 bg-indigo-50 dark:bg-indigo-500/5 p-5 mt-8">
          <h2 className="text-sm font-semibold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider mb-3 flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
            Tips
          </h2>
          <ul className="space-y-2">
            {topic.tips.map((tip, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-300">
                <span className="text-indigo-500 dark:text-indigo-400 mt-1 shrink-0">
                  <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" clipRule="evenodd" />
                  </svg>
                </span>
                <InlineText text={tip} onNavigate={onNavigate} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {topic.related_topics && topic.related_topics.length > 0 && (
        <section className="mt-8 pt-6 border-t border-gray-200 dark:border-white/8">
          <h2 className="text-xs font-semibold text-gray-500 dark:text-gray-500 uppercase tracking-wider mb-3">See Also</h2>
          <ul className="flex flex-wrap gap-2">
            {topic.related_topics.map((rel, i) => (
              <li key={i}>
                <button
                  onClick={() => onNavigate?.(rel.slug)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm border border-indigo-200 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors"
                >
                  <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                  {rel.label}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {subTopics.length > 0 && (
        <section className="mt-8 pt-6 border-t border-gray-200 dark:border-white/8">
          <h2 className="text-xs font-semibold text-gray-500 dark:text-gray-500 uppercase tracking-wider mb-4">In this section</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {subTopics.map(child => (
              <li key={child.slug}>
                <button
                  onClick={() => onNavigate?.(child.slug)}
                  className="w-full text-left px-4 py-3 rounded-lg border border-gray-200 dark:border-white/8 hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:bg-indigo-50 dark:hover:bg-indigo-500/5 transition-colors group"
                >
                  <span className="flex items-center gap-2">
                    <svg className="w-3.5 h-3.5 shrink-0 text-indigo-400 dark:text-indigo-500 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                    <span className="text-sm font-medium text-gray-700 dark:text-gray-300 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 transition-colors">{child.title}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!topic.intro && topic.steps.length === 0 && (
        <p className="text-gray-400 dark:text-gray-500 italic">No content yet. Content can be added from the admin portal.</p>
      )}
    </article>
  );
};

export default TopicRenderer;
