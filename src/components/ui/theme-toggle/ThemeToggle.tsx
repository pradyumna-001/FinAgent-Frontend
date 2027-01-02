import { useTheme } from '@/providers/useTheme';

/**
 * Light/dark switch for the app header. Pressed = dark theme is on;
 * the choice is persisted by ThemeProvider (localStorage), and until
 * the user picks one the system preference decides.
 */
export function ThemeToggle() {
    const { resolvedTheme, setTheme } = useTheme();
    const isDark = resolvedTheme === 'dark';

    return (
        <button
            type="button"
            aria-pressed={isDark}
            onClick={() => setTheme(isDark ? 'light' : 'dark')}
            className="inline-flex min-h-11 min-w-11 items-center gap-2 rounded-md border border-[var(--border)] px-3 text-sm font-medium text-[var(--text-h)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        >
            <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
            >
                {!isDark ? (
                    <>
                        <circle cx="12" cy="12" r="4" />
                        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                    </>
                ) : (
                    <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
                )}
            </svg>
            Dark theme
        </button>
    );
}
