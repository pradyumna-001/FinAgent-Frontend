import { useState } from 'react';
import { Modal } from '@/components/ui/modal/Modal';
import { Skeleton } from '@/components/ui/skeleton/Skeleton';
import { useApiError } from '@/hooks/useApiError';
import { usePortfolios, useTriggerNote } from '@/hooks/useTriggerNote';
import { useAuthStore } from '@/stores/authStore';
import type { TriggerResponse } from '@/types/api';

const inputClassName =
    'mt-1 block w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-base text-[var(--text-h)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-border)] disabled:opacity-60';
const labelClassName = 'block text-left text-sm font-medium text-[var(--text-h)]';

/**
 * "Generate note" flow: pick one of the manager's portfolios and trigger
 * the pipeline (POST /pipeline/trigger). The portfolio list comes from
 * GET /portfolios, an assumed contract until the backend endpoint lands
 * (see src/api/portfolios.ts) — load failures are shown, never papered
 * over with invented portfolios. On success the caller decides where to
 * go (detail screen when the response has the integer note id, otherwise
 * the refreshed list).
 */
export function TriggerNoteModal({
    onClose,
    onTriggered,
}: {
    onClose: () => void;
    onTriggered: (response: TriggerResponse) => void;
}) {
    const manager = useAuthStore((state) => state.manager);
    const portfoliosQuery = usePortfolios(true);
    const trigger = useTriggerNote();
    const handleError = useApiError();
    const [portfolioId, setPortfolioId] = useState<number | null>(null);
    const [submitError, setSubmitError] = useState<string | null>(null);

    const portfolios = portfoliosQuery.data ?? [];
    // Preselect the first portfolio until the user picks another.
    const selectedPortfolioId = portfolioId ?? portfolios[0]?.id ?? null;

    const pending = trigger.isPending;
    const canSubmit =
        !pending && manager !== null && selectedPortfolioId !== null;

    const onSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!canSubmit || manager === null || selectedPortfolioId === null) {
            return;
        }
        setSubmitError(null);
        try {
            const response = await trigger.mutateAsync({
                manager_id: manager.id,
                portfolio_id: selectedPortfolioId,
            });
            onTriggered(response);
            onClose();
        } catch (error) {
            handleError(error, 'Could not start note generation.');
            setSubmitError('Could not start note generation. Please try again.');
        }
    };

    return (
        <Modal label="Generate morning note" onClose={onClose} dismissible={!pending}>
            <h2 className="text-left text-lg font-semibold text-[var(--text-h)]">
                Generate morning note
            </h2>
            <p className="mt-1 text-left text-sm text-[var(--text)]">
                Pick a portfolio and the pipeline will generate a new note for
                its tickers.
            </p>
            <form onSubmit={onSubmit} noValidate className="mt-4 flex w-full flex-col gap-4">
                {portfoliosQuery.isPending ? (
                    <div aria-busy="true" aria-label="Loading portfolios">
                        <Skeleton className="h-4 w-1/3" />
                        <Skeleton className="mt-2 h-10 w-full" />
                    </div>
                ) : portfoliosQuery.isError ? (
                    <div className="text-left">
                        <p role="alert" className="text-sm text-red-600">
                            Could not load your portfolios.
                        </p>
                        <button
                            type="button"
                            onClick={() => void portfoliosQuery.refetch()}
                            className="mt-2 rounded-md border border-[var(--border)] px-3 py-1.5 text-sm font-medium text-[var(--text-h)]"
                        >
                            Try again
                        </button>
                    </div>
                ) : portfolios.length === 0 ? (
                    <p className="text-left text-sm text-[var(--text)]">
                        You have no portfolios yet, so there is nothing to
                        generate a note for.
                    </p>
                ) : (
                    <div>
                        <label htmlFor="trigger-portfolio" className={labelClassName}>
                            Portfolio
                        </label>
                        <select
                            id="trigger-portfolio"
                            className={inputClassName}
                            disabled={pending}
                            value={selectedPortfolioId ?? ''}
                            onChange={(event) =>
                                setPortfolioId(Number(event.target.value))
                            }
                        >
                            {portfolios.map((portfolio) => (
                                <option key={portfolio.id} value={portfolio.id}>
                                    {portfolio.name}
                                    {portfolio.tickers.length > 0
                                        ? ` (${portfolio.tickers.join(', ')})`
                                        : ''}
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                {submitError && (
                    <p role="alert" className="text-left text-sm text-red-600">
                        {submitError}
                    </p>
                )}

                <div className="flex gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={pending}
                        className="flex-1 rounded-md border border-[var(--border)] px-4 py-2 text-base text-[var(--text-h)] disabled:opacity-60"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={!canSubmit}
                        className="flex-1 rounded-md bg-[var(--accent)] px-4 py-2 text-base font-medium text-white disabled:opacity-60"
                    >
                        {pending ? 'Starting...' : 'Generate note'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
