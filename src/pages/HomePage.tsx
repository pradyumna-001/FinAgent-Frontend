import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { QueryError } from '@/components/morning-notes/QueryError';
import { StatusBadge } from '@/components/morning-notes/StatusBadge';
import { EmptyState } from '@/components/ui/empty-state/EmptyState';
import { Skeleton } from '@/components/ui/skeleton/Skeleton';
import { useMorningNotes } from '@/hooks/useMorningNotes';
import { useAuthStore } from '@/stores/authStore';
import type { MorningNoteListItem } from '@/types/api';
import { formatBrtDateTime } from '@/utils/dates';
import { noteExcerpt, noteTitle } from '@/utils/morningNote';
import {
    availableTickers,
    filterNotes,
    hasActiveFilters,
    isInvertedRange,
    parseNoteFilters,
    type NoteFilters,
} from '@/utils/noteFilters';

/**
 * Home = morning-note list (GET /morning-notes, most recent first).
 * Each card links to the note detail at /notes/:id.
 *
 * History search (ticker + BRT date range) filters the loaded notes
 * on the client — the list endpoint takes no query params and caps at
 * the 50 most recent notes (see src/utils/noteFilters.ts). Active
 * filters live in the URL search params (?ticker=&from=&to=) so a
 * filtered view survives reload and can be shared; unrelated params
 * are preserved.
 */
export function HomePage() {
    const manager = useAuthStore((state) => state.manager);
    const logout = useAuthStore((state) => state.logout);
    const navigate = useNavigate();
    const notesQuery = useMorningNotes();
    const [searchParams, setSearchParams] = useSearchParams();
    const filters = parseNoteFilters(searchParams);

    const notes = notesQuery.data;
    // At most 50 notes: filtering inline per render is cheaper than
    // memo bookkeeping.
    const tickers = availableTickers(notes ?? []);
    const visibleNotes = notes ? filterNotes(notes, filters) : [];
    const filtering = hasActiveFilters(filters);

    const updateFilters = (patch: Partial<NoteFilters>) => {
        setSearchParams(
            (previous) => {
                const next = new URLSearchParams(previous);
                for (const [key, value] of Object.entries(patch)) {
                    if (value) next.set(key, value);
                    else next.delete(key);
                }
                return next;
            },
            { replace: true },
        );
    };

    const clearFilters = () => updateFilters({ ticker: '', from: '', to: '' });

    const onLogout = () => {
        logout();
        navigate('/login', { replace: true });
    };

    return (
        <main className="mx-auto w-full max-w-3xl px-4 py-6 text-left sm:px-6 sm:py-10">
            <header className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-sm font-semibold uppercase tracking-wide text-[var(--accent)]">
                        FinAgent
                    </p>
                    <h1 className="mt-1 text-3xl font-semibold leading-tight text-[var(--text-h)]">
                        Morning notes
                    </h1>
                    {manager && (
                        <p className="mt-1 text-sm text-[var(--text)]">
                            Signed in as {manager.name} ({manager.email})
                        </p>
                    )}
                </div>
                <button
                    type="button"
                    onClick={onLogout}
                    className="shrink-0 rounded-md border border-[var(--border)] px-3 py-1.5 text-sm font-medium text-[var(--text-h)]"
                >
                    Sign out
                </button>
            </header>

            <section className="mt-8" aria-label="Morning notes">
                {notesQuery.isPending ? (
                    <NoteListSkeleton />
                ) : notesQuery.isError ? (
                    <QueryError
                        title="Could not load your morning notes."
                        error={notesQuery.error}
                        onRetry={() => void notesQuery.refetch()}
                    />
                ) : notes && notes.length === 0 && !filtering ? (
                    <EmptyState
                        title="No morning notes yet."
                        description="When a note is generated for your portfolio, it will appear here."
                    />
                ) : notes ? (
                    <>
                        {notes.length > 0 && (
                            <NoteFiltersBar
                                tickers={tickers}
                                filters={filters}
                                filtering={filtering}
                                resultCount={visibleNotes.length}
                                totalCount={notes.length}
                                onChange={updateFilters}
                                onClear={clearFilters}
                            />
                        )}
                        {visibleNotes.length === 0 ? (
                            <>
                                <EmptyState
                                    title="No notes match these filters."
                                    description="Try a different ticker or a wider date range. Search covers your 50 most recent notes."
                                    className="mt-4"
                                />
                                <button
                                    type="button"
                                    onClick={clearFilters}
                                    className="mt-3 rounded-md border border-[var(--border)] px-3 py-1.5 text-sm font-medium text-[var(--text-h)]"
                                >
                                    Clear filters
                                </button>
                            </>
                        ) : (
                            <ul className="mt-4 space-y-3">
                                {visibleNotes.map((note) => (
                                    <li key={note.id}>
                                        <NoteCard note={note} />
                                    </li>
                                ))}
                            </ul>
                        )}
                    </>
                ) : null}
            </section>
        </main>
    );
}

const filterInputClassName =
    'mt-1 block h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-base text-[var(--text-h)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-border)]';
const filterLabelClassName = 'block text-sm font-medium text-[var(--text-h)]';

function NoteFiltersBar({
    tickers,
    filters,
    filtering,
    resultCount,
    totalCount,
    onChange,
    onClear,
}: {
    tickers: string[];
    filters: NoteFilters;
    filtering: boolean;
    resultCount: number;
    totalCount: number;
    onChange: (patch: Partial<NoteFilters>) => void;
    onClear: () => void;
}) {
    // A ticker from the URL that is not in the loaded notes stays
    // selectable, so the active filter is visible and clearable
    // instead of silently showing "All tickers" over an empty list.
    const tickerOptions =
        filters.ticker && !tickers.includes(filters.ticker)
            ? [...tickers, filters.ticker].sort((a, b) => a.localeCompare(b))
            : tickers;

    return (
        <div className="rounded-xl border border-[var(--border)] px-4 py-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                    <label htmlFor="note-filter-ticker" className={filterLabelClassName}>
                        Ticker
                    </label>
                    <select
                        id="note-filter-ticker"
                        value={filters.ticker}
                        onChange={(event) => onChange({ ticker: event.target.value })}
                        className={filterInputClassName}
                    >
                        <option value="">All tickers</option>
                        {tickerOptions.map((ticker) => (
                            <option key={ticker} value={ticker}>
                                {ticker}
                            </option>
                        ))}
                    </select>
                </div>
                <div>
                    <label htmlFor="note-filter-from" className={filterLabelClassName}>
                        From
                    </label>
                    <input
                        id="note-filter-from"
                        type="date"
                        value={filters.from}
                        max={filters.to || undefined}
                        onChange={(event) => onChange({ from: event.target.value })}
                        className={filterInputClassName}
                    />
                </div>
                <div>
                    <label htmlFor="note-filter-to" className={filterLabelClassName}>
                        To
                    </label>
                    <input
                        id="note-filter-to"
                        type="date"
                        value={filters.to}
                        min={filters.from || undefined}
                        onChange={(event) => onChange({ to: event.target.value })}
                        className={filterInputClassName}
                    />
                </div>
            </div>
            {isInvertedRange(filters) && (
                <p role="alert" className="mt-2 text-sm text-red-600">
                    The start date is after the end date.
                </p>
            )}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <p aria-live="polite" className="text-sm text-[var(--text)]">
                    Showing {resultCount} of {totalCount}{' '}
                    {totalCount === 1 ? 'note' : 'notes'}
                </p>
                {filtering && (
                    <button
                        type="button"
                        onClick={onClear}
                        className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm font-medium text-[var(--text-h)]"
                    >
                        Clear filters
                    </button>
                )}
            </div>
        </div>
    );
}

function NoteCard({ note }: { note: MorningNoteListItem }) {
    const title = noteTitle(note);
    const excerpt = noteExcerpt(note.note_text);
    return (
        <Link
            to={`/notes/${note.id}`}
            className="block rounded-xl border border-[var(--border)] bg-[var(--bg)] px-5 py-4 no-underline shadow-[var(--shadow)] transition-colors hover:border-[var(--accent-border)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-[var(--text-h)]">
                    {title}
                    {note.ticker && note.company_name && (
                        <span className="ml-2 text-sm font-medium text-[var(--text)]">
                            {note.ticker}
                        </span>
                    )}
                </p>
                <StatusBadge status={note.status} />
            </div>
            <p className="mt-1 text-sm text-[var(--text)]">
                <time dateTime={note.generated_at}>{formatBrtDateTime(note.generated_at)}</time>
            </p>
            {excerpt && (
                <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--text)]">
                    {excerpt}
                </p>
            )}
        </Link>
    );
}

function NoteListSkeleton() {
    return (
        <div aria-busy="true" aria-label="Loading morning notes" className="space-y-3">
            {[0, 1, 2].map((index) => (
                <div
                    key={index}
                    className="rounded-xl border border-[var(--border)] px-5 py-4"
                >
                    <Skeleton className="h-4 w-1/3" />
                    <Skeleton className="mt-3 h-3 w-1/4" />
                    <Skeleton className="mt-3 h-3 w-full" />
                    <Skeleton className="mt-2 h-3 w-2/3" />
                </div>
            ))}
        </div>
    );
}
