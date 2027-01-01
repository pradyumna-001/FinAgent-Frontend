import { Link, useNavigate } from 'react-router-dom';
import { QueryError } from '@/components/morning-notes/QueryError';
import { StatusBadge } from '@/components/morning-notes/StatusBadge';
import { useMorningNotes } from '@/hooks/useMorningNotes';
import { useAuthStore } from '@/stores/authStore';
import type { MorningNoteListItem } from '@/types/api';
import { formatBrtDateTime } from '@/utils/dates';
import { noteExcerpt, noteTitle } from '@/utils/morningNote';

/**
 * Home = morning-note list (GET /morning-notes, most recent first).
 * Each card links to the note detail at /notes/:id.
 */
export function HomePage() {
    const manager = useAuthStore((state) => state.manager);
    const logout = useAuthStore((state) => state.logout);
    const navigate = useNavigate();
    const notesQuery = useMorningNotes();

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
                ) : notesQuery.data.length === 0 ? (
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--social-bg)] px-5 py-8">
                        <p className="font-semibold text-[var(--text-h)]">No morning notes yet.</p>
                        <p className="mt-1 text-sm text-[var(--text)]">
                            When a note is generated for your portfolio, it will appear here.
                        </p>
                    </div>
                ) : (
                    <ul className="space-y-3">
                        {notesQuery.data.map((note) => (
                            <li key={note.id}>
                                <NoteCard note={note} />
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </main>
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
                    className="animate-pulse rounded-xl border border-[var(--border)] px-5 py-4"
                >
                    <div className="h-4 w-1/3 rounded bg-[var(--border)]" />
                    <div className="mt-3 h-3 w-1/4 rounded bg-[var(--border)]" />
                    <div className="mt-3 h-3 w-full rounded bg-[var(--border)]" />
                    <div className="mt-2 h-3 w-2/3 rounded bg-[var(--border)]" />
                </div>
            ))}
        </div>
    );
}
