import type { NotePipelineStream } from '@/hooks/useNotePipelineStream';

/**
 * Live generation panel on the note detail screen. Replaces the static
 * "still being generated" banner while the note is pending/generating:
 * pipeline steps as they stream in, a legible reconnecting state, and an
 * honest fallback line when the live stream is unavailable (the page
 * keeps refreshing itself via polling either way).
 */
export function PipelineProgress({
    status,
    stream,
}: {
    status: 'pending' | 'generating';
    stream: NotePipelineStream;
}) {
    const { connection, steps, reconnectAttempt, fallbackReason } = stream;
    const failed = connection === 'failed';

    const title = failed
        ? 'Generation of this note failed.'
        : connection === 'ready'
          ? 'Your note is ready.'
          : status === 'pending'
            ? 'This note is queued for generation.'
            : 'This note is still being generated.';

    const detail =
        connection === 'connecting'
            ? 'Connecting to live progress…'
            : connection === 'live'
              ? steps.length > 0
                  ? 'Live progress from the pipeline.'
                  : 'Live — waiting for the first pipeline step…'
              : connection === 'reconnecting'
                ? `Connection lost — reconnecting (attempt ${reconnectAttempt})… This page also refreshes on its own.`
                : connection === 'fallback' && fallbackReason === 'unavailable'
                  ? 'Live updates are unavailable right now. This page refreshes on its own when the note is ready.'
                  : connection === 'ready'
                    ? 'Refreshing the note…'
                    : failed
                      ? 'Refreshing the note status…'
                      : 'This page refreshes on its own when the note is ready.';

    return (
        <div
            className={`mt-6 rounded-xl border px-5 py-4 ${
                failed
                    ? 'border-[var(--border)] bg-[var(--sell-bg)]'
                    : 'border-[var(--accent-border)] bg-[var(--accent-bg)]'
            }`}
        >
            {/* One live region for the headline state; the step list below
                is its own polite region so step changes announce without
                re-reading the whole panel. */}
            <div role={failed ? 'alert' : 'status'}>
                <p className="font-semibold text-[var(--text-h)]">{title}</p>
                <p className="mt-1 text-sm text-[var(--text)]">{detail}</p>
            </div>

            {steps.length > 0 && (
                <ol aria-label="Pipeline progress" aria-live="polite" className="mt-4 space-y-2">
                    {steps.map((step) => (
                        <li key={step.agent} className="flex items-center gap-2.5 text-sm">
                            {step.state === 'completed' ? (
                                <span
                                    aria-hidden="true"
                                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--buy-bg)] text-xs font-bold text-[var(--buy)]"
                                >
                                    ✓
                                </span>
                            ) : (
                                <span
                                    aria-hidden="true"
                                    className="flex h-5 w-5 shrink-0 items-center justify-center"
                                >
                                    <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)] motion-safe:animate-pulse" />
                                </span>
                            )}
                            <span
                                className={
                                    step.state === 'completed'
                                        ? 'text-[var(--text)]'
                                        : 'font-medium text-[var(--text-h)]'
                                }
                            >
                                {step.label}
                            </span>
                            <span className="text-xs text-[var(--text)]">
                                {step.state === 'completed' ? 'Done' : 'Running…'}
                            </span>
                        </li>
                    ))}
                </ol>
            )}
        </div>
    );
}
