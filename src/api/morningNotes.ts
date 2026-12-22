import type {
    FeedbackCreate,
    FeedbackResponse,
    MorningNoteDetail,
    MorningNoteListItem,
    TriggerRequest,
    TriggerResponse,
} from '@/types/api';
import { client } from './client';

/** GET /morning-notes — most recent first, backend limit 50. */
export async function listMorningNotes(): Promise<MorningNoteListItem[]> {
    const { data } = await client.get<MorningNoteListItem[]>('/morning-notes');
    return data;
}

/** GET /morning-notes/{id} */
export async function getMorningNote(noteId: number): Promise<MorningNoteDetail> {
    const { data } = await client.get<MorningNoteDetail>(`/morning-notes/${noteId}`);
    return data;
}

/**
 * POST /pipeline/trigger (202).
 * Connect to the note stream immediately after triggering: the backend does
 * not replay events emitted without a subscriber.
 */
export async function triggerPipeline(payload: TriggerRequest): Promise<TriggerResponse> {
    const { data } = await client.post<TriggerResponse>('/pipeline/trigger', payload);
    return data;
}

/** POST /morning-notes/{id}/feedback (201; an identical feedback returns 409). */
export async function createFeedback(
    noteId: number,
    payload: FeedbackCreate,
): Promise<FeedbackResponse> {
    const { data } = await client.post<FeedbackResponse>(
        `/morning-notes/${noteId}/feedback`,
        payload,
    );
    return data;
}
