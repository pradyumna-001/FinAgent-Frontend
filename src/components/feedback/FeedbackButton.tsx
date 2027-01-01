import { useState } from 'react';
import { FeedbackModal } from './FeedbackModal';

export function FeedbackButton({
    noteId,
    noteStatus,
    describedById,
}: {
    noteId: number;
    noteStatus: string;
    /** Element explaining why feedback is unavailable, while disabled. */
    describedById?: string;
}) {
    const [open, setOpen] = useState(false);
    const [recorded, setRecorded] = useState(false);
    const disabled = noteStatus !== 'completed' || recorded;
    return (
        <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={disabled} onClick={() => setOpen(true)}
                aria-describedby={disabled ? describedById : undefined}
                className="min-h-11 rounded-md border border-[var(--border)] px-4 py-2 text-base text-[var(--text-h)] disabled:opacity-60">
                Give feedback
            </button>
            {recorded && (
                <p role="status" className="w-full rounded-md border border-[var(--keep)] bg-[var(--keep-bg)] px-3 py-2 text-base font-semibold text-[var(--keep)]">
                    Feedback recorded. Thank you.
                </p>
            )}
            {open && (
                <FeedbackModal
                    noteId={noteId}
                    onClose={() => setOpen(false)}
                    onSuccess={() => setRecorded(true)}
                />
            )}
        </div>
    );
}
