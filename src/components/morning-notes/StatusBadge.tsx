import type { MorningNoteStatus } from '@/types/api';

const STATUS_STYLES: Record<MorningNoteStatus, { label: string; className: string }> = {
    completed: {
        label: 'Completed',
        className: 'bg-[var(--buy-bg)] text-[var(--buy)]',
    },
    generating: {
        label: 'Generating',
        className: 'bg-[var(--accent-bg)] text-[var(--accent)]',
    },
    pending: {
        label: 'Pending',
        className: 'bg-[var(--keep-bg)] text-[var(--keep)]',
    },
    failed: {
        label: 'Failed',
        className: 'bg-[var(--sell-bg)] text-[var(--sell)]',
    },
};

/** Status pill; tolerates an unknown status string from the backend. */
export function StatusBadge({ status }: { status: MorningNoteStatus | string }) {
    const style = STATUS_STYLES[status as MorningNoteStatus] ?? {
        label: status,
        className: 'bg-[var(--social-bg)] text-[var(--text)]',
    };
    return (
        <span
            className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${style.className}`}
        >
            {style.label}
        </span>
    );
}
