/**
 * Decorative loading placeholder bar. Size and spacing come from the
 * caller's className (e.g. "h-4 w-1/3"); the pulse and fill are shared
 * so every screen's loading state looks the same. Always aria-hidden:
 * the surrounding region carries aria-busy/aria-label for assistive
 * tech, the bars themselves announce nothing.
 */
export function Skeleton({ className = '' }: { className?: string }) {
    return (
        <div
            aria-hidden="true"
            data-testid="skeleton"
            className={`rounded bg-[var(--border)] motion-safe:animate-pulse ${className}`}
        />
    );
}
