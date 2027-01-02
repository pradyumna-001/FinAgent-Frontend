import { Link, useParams } from 'react-router-dom';
import { FeedbackButton } from '@/components/feedback/FeedbackButton';
import { NoteBody } from '@/components/morning-notes/NoteBody';
import { PipelineProgress } from '@/components/morning-notes/PipelineProgress';
import { QueryError } from '@/components/morning-notes/QueryError';
import { StatusBadge } from '@/components/morning-notes/StatusBadge';
import { SkipLink } from '@/components/ui/skip-link/SkipLink';
import { EmptyState } from '@/components/ui/empty-state/EmptyState';
import { Skeleton } from '@/components/ui/skeleton/Skeleton';
import { toApiError } from '@/hooks/useApiError';
import { useMorningNote } from '@/hooks/useMorningNotes';
import { useNotePipelineStream } from '@/hooks/useNotePipelineStream';
import type { MorningNoteDetail } from '@/types/api';
import { formatBrtDateTime } from '@/utils/dates';
import {
    normalizeConfidenceScores,
    normalizeDataFreshness,
    normalizeFlags,
    normalizeRecommendations,
    noteTitle,
    type LabelValueRow,
    type RecommendationRow,
} from '@/utils/morningNote';

/**
 * Morning-note detail (GET /morning-notes/{id}) — the product's core
 * screen. Verdict first (per-ticker recommendations), then the note
 * itself at a comfortable reading width, then the audit metadata
 * (confidence, data freshness, flags).
 */
export function MorningNoteDetailPage() {
    const { id } = useParams();
    const noteId = Number(id);
    const validId = Number.isInteger(noteId) && noteId > 0;
    const noteQuery = useMorningNote(noteId);

    return (
        <main
            id="main-content"
            tabIndex={-1}
            className="mx-auto w-full max-w-3xl px-4 py-6 text-left outline-none sm:px-6 sm:py-10"
        >
            <SkipLink />
            <Link
                to="/"
                className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--accent)] no-underline hover:underline"
            >
                <span aria-hidden="true">←&nbsp;</span>Morning notes
            </Link>
            {!noteQuery.data && <h1 className="sr-only">Morning note</h1>}

            {!validId ? (
                <EmptyState
                    className="mt-8"
                    title="Note not found."
                    description="This link does not point to a morning note."
                />
            ) : noteQuery.isPending ? (
                <NoteDetailSkeleton />
            ) : noteQuery.isError ? (
                <div className="mt-8">
                    {toApiError(noteQuery.error)?.isNotFound ? (
                        <EmptyState
                            title="Note not found."
                            description="This note does not exist or is not available to your account."
                        />
                    ) : (
                        <QueryError
                            title="Could not load this morning note."
                            error={noteQuery.error}
                            onRetry={() => void noteQuery.refetch()}
                        />
                    )}
                </div>
            ) : (
                <NoteDetail note={noteQuery.data} />
            )}
        </main>
    );
}

function NoteDetail({ note }: { note: MorningNoteDetail }) {
    const inFlight = note.status === 'pending' || note.status === 'generating';
    const pipelineStream = useNotePipelineStream(note.id, inFlight);
    const recommendations = normalizeRecommendations(note);
    const confidence = normalizeConfidenceScores(note.confidence_scores);
    const freshness = normalizeDataFreshness(note.data_freshness, formatBrtDateTime);
    const flags = normalizeFlags(note.flags);
    const title = noteTitle(note);

    return (
        <article className="mt-6">
            <header>
                <div className="flex flex-wrap items-center gap-3">
                    <h1 className="text-3xl font-semibold leading-tight text-[var(--text-h)]">
                        {title}
                    </h1>
                    <StatusBadge status={note.status} />
                </div>
                <p className="mt-2 text-sm text-[var(--text)]">
                    {note.company_ticker && note.company_name && (
                        <span className="font-medium text-[var(--text-h)]">
                            {note.company_ticker} ·{' '}
                        </span>
                    )}
                    <time dateTime={note.generated_at}>
                        {formatBrtDateTime(note.generated_at)}
                    </time>
                    {note.manager_name && <> · for {note.manager_name}</>}
                </p>
            </header>

            {inFlight ? (
                <PipelineProgress
                    status={note.status === 'pending' ? 'pending' : 'generating'}
                    stream={pipelineStream}
                />
            ) : note.status === 'failed' ? (
                <div
                    role="alert"
                    className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--sell-bg)] px-5 py-4"
                >
                    <p className="font-semibold text-[var(--text-h)]">
                        Generation of this note failed.
                    </p>
                    <p className="mt-1 text-sm text-[var(--text)]">
                        Whatever text was produced before the failure is shown below.
                    </p>
                </div>
            ) : null}

            {recommendations.length > 0 && (
                <section aria-labelledby="recommendations-heading" className="mt-8">
                    <h2 id="recommendations-heading" className="text-sm font-semibold uppercase tracking-wide text-[var(--text)]">
                        Recommendations
                    </h2>
                    <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                        {recommendations.map((row) => (
                            <li key={row.ticker}>
                                <RecommendationCard row={row} />
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            <section aria-labelledby="note-heading" className="mt-10 max-w-prose">
                <h2 id="note-heading" className="sr-only">
                    Note
                </h2>
                <NoteBody text={note.note_text} />
            </section>

            <section
                aria-labelledby="feedback-heading"
                className="mt-12 rounded-xl border border-[var(--border)] bg-[var(--social-bg)] px-5 py-5"
            >
                <h2 id="feedback-heading" className="text-base font-semibold text-[var(--text-h)]">
                    Your feedback
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-[var(--text)]">
                    Agree or disagree with this call? Record your own call and
                    justification — it feeds back into the analysis.
                </p>
                <div className="mt-4">
                    <FeedbackButton
                        key={note.id}
                        noteId={note.id}
                        noteStatus={note.status}
                        describedById={
                            note.status !== 'completed' ? 'feedback-availability' : undefined
                        }
                    />
                </div>
                {note.status !== 'completed' && (
                    <p id="feedback-availability" className="mt-3 text-sm text-[var(--text)]">
                        Feedback is available once the note is completed.
                    </p>
                )}
            </section>

            {(confidence.length > 0 || freshness.length > 0 || flags.length > 0) && (
                <section
                    aria-labelledby="note-details-heading"
                    className="mt-12 space-y-6 border-t border-[var(--border)] pt-6"
                >
                    <h2 id="note-details-heading" className="sr-only">
                        Note details
                    </h2>
                    {confidence.length > 0 && (
                        <MetaList title="Confidence" rows={confidence} />
                    )}
                    {freshness.length > 0 && (
                        <MetaList title="Data freshness" rows={freshness} />
                    )}
                    {flags.length > 0 && (
                        <div>
                            <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--text)]">
                                Flags
                            </h3>
                            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[var(--text)]">
                                {flags.map((flag, index) => (
                                    <li key={index}>{flag}</li>
                                ))}
                            </ul>
                        </div>
                    )}
                </section>
            )}
        </article>
    );
}

const ACTION_STYLES: Record<RecommendationRow['action'], string> = {
    buy: 'bg-[var(--buy-bg)] text-[var(--buy)]',
    sell: 'bg-[var(--sell-bg)] text-[var(--sell)]',
    keep: 'bg-[var(--keep-bg)] text-[var(--keep)]',
    unknown: 'bg-[var(--social-bg)] text-[var(--text)]',
};

function RecommendationCard({ row }: { row: RecommendationRow }) {
    return (
        <div className="h-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-5 py-4 shadow-[var(--shadow)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-[var(--text-h)]">{row.ticker}</p>
                <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide ${ACTION_STYLES[row.action]}`}
                >
                    {row.actionLabel}
                </span>
            </div>
            {row.confidencePercent !== null && (
                <p className="mt-2 text-sm text-[var(--text)]">
                    Confidence{' '}
                    <span className="font-semibold text-[var(--text-h)]">
                        {row.confidencePercent}%
                    </span>
                </p>
            )}
            {row.justification && (
                <p className="mt-2 text-sm leading-relaxed text-[var(--text)]">
                    {row.justification}
                </p>
            )}
        </div>
    );
}

function MetaList({ title, rows }: { title: string; rows: LabelValueRow[] }) {
    return (
        <div>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--text)]">
                {title}
            </h3>
            <dl className="mt-2 space-y-1 text-sm">
                {rows.map((row) => (
                    <div key={row.label} className="flex flex-wrap justify-between gap-x-4">
                        <dt className="text-[var(--text)]">{row.label}</dt>
                        <dd className="font-medium text-[var(--text-h)]">{row.value}</dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}

function NoteDetailSkeleton() {
    return (
        <div role="status" aria-busy="true" aria-label="Loading morning note" className="mt-8">
            <Skeleton className="h-8 w-1/2" />
            <Skeleton className="mt-3 h-4 w-1/3" />
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
                <div className="h-28 rounded-xl border border-[var(--border)]" />
                <div className="h-28 rounded-xl border border-[var(--border)]" />
            </div>
            <div className="mt-10 space-y-3">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/5" />
            </div>
        </div>
    );
}
