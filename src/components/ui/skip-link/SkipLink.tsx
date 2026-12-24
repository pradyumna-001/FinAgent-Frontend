/**
 * Keyboard-only shortcut past the page header: invisible until focused,
 * then a 44px-tall link that moves focus to the page's main landmark
 * (the page renders <main id="main-content" tabIndex={-1}>).
 */
export function SkipLink() {
    return (
        <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-md focus:bg-[var(--bg)] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-[var(--accent)] focus:shadow-[var(--shadow)]"
        >
            Skip to content
        </a>
    );
}
