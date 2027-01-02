import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { feedbackSchema, type FeedbackFormValues } from '@/schemas/feedback';
import { useFeedback } from '@/hooks/useFeedback';
import { useApiError } from '@/hooks/useApiError';
import { ApiError } from '@/utils/apiError';
import { Modal } from '@/components/ui/modal/Modal';

const inputClassName = 'mt-1 block min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-base text-[var(--text-h)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-border)] disabled:opacity-60';
const labelClassName = 'block text-left text-sm font-medium text-[var(--text-h)]';
const errorClassName = 'mt-1 text-left text-sm font-medium text-[var(--sell)]';

export function FeedbackModal({
    noteId,
    onClose,
    onSuccess,
}: {
    noteId: number;
    onClose: () => void;
    onSuccess?: () => void;
}) {
    const handleError = useApiError();
    const feedback = useFeedback();
    const [submitError, setSubmitError] = useState<string | null>(null);
    const { register, handleSubmit, setError, setFocus, formState: { errors, isSubmitting } } =
        useForm<FeedbackFormValues>({
            resolver: zodResolver(feedbackSchema),
            mode: 'onBlur',
            defaultValues: { action: 'keep', justification: '', comment: '' },
        });

    const onSubmit = async (values: FeedbackFormValues) => {
        setSubmitError(null);
        try {
            await feedback.mutateAsync({
                noteId,
                payload: {
                    action: values.action,
                    justification: values.justification,
                    comment: values.comment?.trim() ? values.comment : null,
                },
            });
            onSuccess?.();
            onClose();
        } catch (error) {
            const apiError = handleError(error, 'Could not record feedback.');
            // 409 (duplicate) and other API errors must be visible inside
            // the modal: a toast behind the overlay reads as silence.
            const raw = error instanceof ApiError ? error : apiError;
            if (raw?.isConflict) {
                setSubmitError('Feedback already recorded for this note. Only one feedback per note is accepted.');
                onSuccess?.();
            } else if (!apiError?.details) {
                setSubmitError(raw?.message ?? 'Could not record feedback. Try again.');
            }
            if (apiError instanceof ApiError && apiError.details) {
                for (const [field, messages] of Object.entries(apiError.details)) {
                    if (field === 'action' || field === 'justification' || field === 'comment') {
                        setError(field, { message: messages[0] });
                    }
                }
            }
        }
    };

    const onInvalid = (fieldErrors: typeof errors) => {
        setSubmitError('Please fix the highlighted fields before sending.');
        const first = (['action', 'justification', 'comment'] as const).find((f) => fieldErrors[f]);
        if (first) setFocus(first);
    };

    const pending = isSubmitting || feedback.isPending;

    return (
        <Modal
            label="Feedback on this note"
            labelledById="feedback-dialog-heading"
            onClose={onClose}
            dismissible={!pending}
        >
            <h2
                id="feedback-dialog-heading"
                className="text-left text-lg font-semibold text-[var(--text-h)]"
            >
                Feedback on this note
            </h2>
            <form
                onSubmit={(e) => void handleSubmit(onSubmit, onInvalid)(e)}
                noValidate
                aria-busy={pending}
                className="mt-4 flex w-full flex-col gap-4"
            >
                {submitError && (
                    <p role="alert" className="rounded-md border border-[var(--sell)] bg-[var(--sell-bg)] px-3 py-2 text-left text-sm font-medium text-[var(--sell)]">
                        {submitError}
                    </p>
                )}
                <div>
                    <label htmlFor="feedback-action" className={labelClassName}>Your call</label>
                    <select
                        id="feedback-action"
                        className={inputClassName}
                        disabled={pending}
                        required
                        {...register('action')}
                        aria-invalid={errors.action ? true : undefined}
                        aria-describedby={errors.action ? 'feedback-action-error' : undefined}
                    >
                        <option value="buy">Buy</option>
                        <option value="sell">Sell</option>
                        <option value="keep">Keep</option>
                    </select>
                    {errors.action && (
                        <p id="feedback-action-error" role="alert" className={errorClassName}>
                            {errors.action.message}
                        </p>
                    )}
                </div>
                <div>
                    <label htmlFor="feedback-justification" className={labelClassName}>Justification</label>
                    <p id="feedback-justification-hint" className="mt-1 text-left text-sm text-[var(--text)]">
                        10 characters minimum.
                    </p>
                    <textarea
                        id="feedback-justification"
                        rows={4}
                        className={inputClassName}
                        disabled={pending}
                        required
                        {...register('justification')}
                        aria-invalid={errors.justification ? true : undefined}
                        aria-describedby={
                            errors.justification
                                ? 'feedback-justification-hint feedback-justification-error'
                                : 'feedback-justification-hint'
                        }
                    />
                    {errors.justification && (
                        <p id="feedback-justification-error" role="alert" className={errorClassName}>
                            {errors.justification.message}
                        </p>
                    )}
                </div>
                <div>
                    <label htmlFor="feedback-comment" className={labelClassName}>Comment (optional)</label>
                    <textarea
                        id="feedback-comment"
                        rows={2}
                        className={inputClassName}
                        disabled={pending}
                        {...register('comment')}
                        aria-invalid={errors.comment ? true : undefined}
                        aria-describedby={errors.comment ? 'feedback-comment-error' : undefined}
                    />
                    {errors.comment && (
                        <p id="feedback-comment-error" role="alert" className={errorClassName}>
                            {errors.comment.message}
                        </p>
                    )}
                </div>
                <div className="flex gap-3">
                    <button type="button" onClick={onClose} disabled={pending}
                        className="min-h-11 flex-1 rounded-md border border-[var(--border)] px-4 py-2 text-base text-[var(--text-h)] disabled:opacity-60">
                        Cancel
                    </button>
                    <button type="submit" disabled={pending}
                        className="min-h-11 flex-1 rounded-md bg-[var(--accent)] px-4 py-2 text-base font-medium text-white disabled:opacity-60">
                        {pending ? 'Sending...' : 'Send feedback'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
