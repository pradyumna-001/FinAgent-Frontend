import { useState } from 'react';
import { FeedbackModal } from './FeedbackModal';

export function FeedbackButton({ noteId, noteStatus }: { noteId: number; noteStatus: string }) {
    const [open, setOpen] = useState(false);
    const disabled = noteStatus !== 'completed';
    return (
        <>
            <button type="button" disabled={disabled} onClick={() => setOpen(true)}
                title={disabled ? 'Available once the note is completed' : undefined}
                className="rounded-md border border-[var(--border)] px-4 py-2 text-base text-[var(--text-h)] disabled:opacity-60">
                Give feedback
            </button>
            {open && <FeedbackModal noteId={noteId} onClose={() => setOpen(false)} />}
        </>
    );
}
