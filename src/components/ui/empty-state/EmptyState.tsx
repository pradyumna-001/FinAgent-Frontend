/**
 * "Nothing here" panel: a headline and one line of explanation in the
 * bordered card the note screens already use for empty and not-found
 * states. Spacing around the panel is the caller's (className).
 */
export function EmptyState({
    title,
    description,
    className = '',
}: {
    title: string;
    description: string;
    className?: string;
}) {
    return (
        <div
            className={`rounded-xl border border-[var(--border)] bg-[var(--social-bg)] px-5 py-8 ${className}`}
        >
            <p className="font-semibold text-[var(--text-h)]">{title}</p>
            <p className="mt-1 text-sm text-[var(--text)]">{description}</p>
        </div>
    );
}
