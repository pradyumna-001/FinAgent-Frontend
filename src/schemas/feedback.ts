import { z } from 'zod';

export const feedbackSchema = z.object({
    action: z.enum(['buy', 'sell', 'keep']),
    justification: z.string().min(10, 'Justification needs at least 10 characters'),
    comment: z.string().optional(),
});

export type FeedbackFormValues = z.infer<typeof feedbackSchema>;
