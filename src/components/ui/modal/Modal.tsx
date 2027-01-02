import { useEffect, useRef, type ReactNode } from 'react';

const FOCUSABLE_SELECTOR =
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal dialog shell: dimmed overlay + centered panel, with the
 * dismissal and focus behavior a dialog owes the user — Escape and
 * backdrop click close it, focus moves in on open, Tab stays inside,
 * focus returns to the opener on close, and the page behind does not
 * scroll. Set dismissible={false} while an action is in flight so the
 * dialog cannot be closed out from under it (mirrors a disabled
 * Cancel button).
 */
export function Modal({
    label,
    labelledById,
    onClose,
    dismissible = true,
    children,
}: {
    label: string;
    /** Id of the visible heading naming the dialog; preferred over label. */
    labelledById?: string;
    onClose: () => void;
    dismissible?: boolean;
    children: ReactNode;
}) {
    const panelRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const previouslyFocused = document.activeElement as HTMLElement | null;
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const panel = panelRef.current;
        const firstFocusable = panel?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
        (firstFocusable ?? panel)?.focus();
        return () => {
            document.body.style.overflow = previousOverflow;
            previouslyFocused?.focus?.();
        };
    }, []);

    const handleKeyDown = (event: React.KeyboardEvent) => {
        if (event.key === 'Escape') {
            if (dismissible) {
                event.stopPropagation();
                onClose();
            }
            return;
        }
        if (event.key !== 'Tab') {
            return;
        }
        const panel = panelRef.current;
        if (!panel) {
            return;
        }
        const focusable = Array.from(
            panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        );
        if (focusable.length === 0) {
            event.preventDefault();
            return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!focusable.includes(document.activeElement as HTMLElement)) {
            // Focus sits on the panel itself (e.g. after clicking the
            // heading): Tab must re-enter the cycle, not leave the dialog.
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    };

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label={labelledById ? undefined : label}
            aria-labelledby={labelledById}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onKeyDown={handleKeyDown}
            onClick={(event) => {
                if (dismissible && event.target === event.currentTarget) {
                    onClose();
                }
            }}
        >
            <div
                ref={panelRef}
                tabIndex={-1}
                className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-lg bg-[var(--bg)] p-6 shadow-xl outline-none"
            >
                {children}
            </div>
        </div>
    );
}
