import { toApiError } from '@/hooks/useApiError';

/**
 * Inline error state for a failed query, with retry. The client
 * interceptor already toasts; this keeps the failure visible in place
 * with the backend message (ApiError envelope) when there is one.
 */
export function QueryError({
    title,
    error,
    onRetry,
}: {
    title: string;
    error: unknown;
    onRetry: () => void;
}) {
    const apiError = toApiError(error);
    const message = apiError?.message ?? 'Something went wrong. Please try again.';

    return (
        <div
            role="alert"
            className="rounded-xl border border-[var(--border)] bg-[var(--social-bg)] px-5 py-6 text-left"
        >
            <h2 className="text-base font-semibold text-[var(--text-h)]">{title}</h2>
            <p className="mt-1 text-sm text-[var(--text)]">{message}</p>
            <button
                type="button"
                onClick={onRetry}
                className="mt-4 min-h-11 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white"
            >
                Try again
            </button>
        </div>
    );
}
