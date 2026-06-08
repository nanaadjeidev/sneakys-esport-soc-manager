import type { HelpTopic } from '../../services/helpService';
import ScreenshotPlaceholder from './ScreenshotPlaceholder';

interface Props {
  topic: HelpTopic;
}

const TopicRenderer = ({ topic }: Props) => (
  <article className="max-w-3xl">
    <h1 className="text-2xl sm:text-3xl font-bold text-white mb-4">{topic.title}</h1>

    {topic.intro && (
      <p className="text-gray-300 text-base leading-relaxed mb-8">{topic.intro}</p>
    )}

    {topic.steps.length > 0 && (
      <section className="mb-8">
        <h2 className="text-lg font-semibold text-white mb-5">Steps</h2>
        <ol className="space-y-8">
          {topic.steps.map((step, i) => (
            <li key={i} className="flex gap-4">
              <span
                className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold mt-0.5"
                style={{ background: 'rgba(99,102,241,0.2)', color: '#818cf8' }}
              >
                {i + 1}
              </span>
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-white text-base mb-1">{step.title}</h3>
                <p className="text-gray-400 leading-relaxed text-sm">{step.description}</p>
                {step.screenshot_caption && (
                  <ScreenshotPlaceholder caption={step.screenshot_caption} />
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>
    )}

    {topic.tips.length > 0 && (
      <section className="rounded-lg border border-indigo-500/20 bg-indigo-500/5 p-5">
        <h2 className="text-sm font-semibold text-indigo-300 uppercase tracking-wider mb-3 flex items-center gap-2">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
          </svg>
          Tips
        </h2>
        <ul className="space-y-2">
          {topic.tips.map((tip, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-gray-300">
              <span className="text-indigo-400 mt-1 shrink-0">
                <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" clipRule="evenodd" />
                </svg>
              </span>
              {tip}
            </li>
          ))}
        </ul>
      </section>
    )}

    {!topic.intro && topic.steps.length === 0 && (
      <p className="text-gray-500 italic">No content yet. Content can be added from the admin portal.</p>
    )}
  </article>
);

export default TopicRenderer;
