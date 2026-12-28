import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createFeedback } from '@/api/morningNotes';
import { useAddToast } from '@/stores/uiStore';
import type { FeedbackCreate, FeedbackResponse } from '@/types/api';

export interface SubmitFeedbackInput {
    noteId: number;
    payload: FeedbackCreate;
}

/** POST /morning-notes/{id}/feedback; invalidates notes and toasts on success. */
export function useFeedback() {
    const queryClient = useQueryClient();
    const addToast = useAddToast();
    return useMutation<FeedbackResponse, unknown, SubmitFeedbackInput>({
        mutationFn: ({ noteId, payload }) => createFeedback(noteId, payload),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['morning-notes'] });
            addToast({ type: 'success', message: 'Feedback recorded. Thank you.' });
        },
    });
}
