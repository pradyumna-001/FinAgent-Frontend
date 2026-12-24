import type {
    ApiErrorEnvelope,
    FeedbackResponse,
    LoginResponse,
    Manager,
    MorningNoteDetail,
    MorningNoteListItem,
} from '@/types/api';

/**
 * Contract-faithful fixtures for integration tests (ADR-015).
 *
 * Shapes mirror the backend payloads on main (pradyumna-001/FinAgent —
 * app/schemas/, app/api/routes/), same source as src/api/contract.test.ts.
 * Every fixture is typed against src/types/api.ts, so a backend payload
 * change that updates the mirror breaks compilation here until the fixture
 * follows — that breakage is the drift alarm, not a nuisance.
 */

export const managerFixture: Manager = {
    id: 1,
    name: 'Gabriel',
    email: 'gabriel@example.com',
    is_admin: false,
};

export const loginFixture: LoginResponse = {
    access_token: 'jwt-token',
    token_type: 'bearer',
    manager: managerFixture,
};

/** GET /morning-notes — most recent first; portfolio note has null company. */
export const noteListFixture: MorningNoteListItem[] = [
    {
        id: 42,
        generated_at: '2026-12-21T09:00:00+00:00',
        note_text:
            'Petrobras held steady overnight. Brent is flat and the risk review ' +
            'kept the position unchanged.',
        status: 'completed',
        ticker: 'PETR4',
        company_name: 'Petrobras',
    },
    {
        id: 43,
        generated_at: '2026-12-21T09:00:00+00:00',
        note_text: 'Portfolio morning note across all positions.',
        status: 'completed',
        ticker: null,
        company_name: null,
    },
];

/** GET /morning-notes/42 — per-ticker recommendations (backend PR #212). */
export const noteDetailFixture: MorningNoteDetail = {
    id: 42,
    generated_at: '2026-12-21T09:00:00+00:00',
    note_text:
        'Petrobras held steady overnight. Brent is flat and the risk review ' +
        'kept the position unchanged.\n\nDividend policy remains the swing factor.',
    status: 'completed',
    confidence_scores: { quant: 0.8, risk: 0.6 },
    data_freshness: { prices: '2026-12-21T08:55:00+00:00' },
    flags: [],
    pipeline_run_id: 'run-123',
    recommendations: {
        PETR4: {
            action: 'keep',
            justification: 'Position unchanged after risk review.',
            confidence: 0.72,
        },
        VALE3: {
            action: 'buy',
            justification: 'Iron ore momentum with contained downside.',
            confidence: 0.64,
        },
    },
    recommendation: {
        action: 'keep',
        confidence: 0.72,
        justification: 'Position unchanged after risk review.',
        created_at: '2026-12-21T09:01:00+00:00',
    },
    manager_name: 'Gabriel',
    company_ticker: 'PETR4',
    company_name: 'Petrobras',
};

/** POST /morning-notes/{id}/feedback — 201. */
export const feedbackFixture: FeedbackResponse = {
    id: 7,
    created_at: '2026-12-21T10:00:00+00:00',
};

function errorEnvelope(
    code: ApiErrorEnvelope['code'],
    message: string,
    path: string,
    details: ApiErrorEnvelope['details'] = null,
): ApiErrorEnvelope {
    return {
        code,
        message,
        details,
        timestamp: '2026-12-21T10:00:00+00:00',
        path,
    };
}

/** POST /auth/login with wrong credentials — 401 envelope. */
export const invalidCredentialsFixture: ApiErrorEnvelope = errorEnvelope(
    'UNAUTHORIZED',
    'Invalid credentials',
    '/auth/login',
);

/** Any authenticated route with an expired token — 401 envelope. */
export const sessionExpiredFixture: ApiErrorEnvelope = errorEnvelope(
    'UNAUTHORIZED',
    'Invalid token',
    '/morning-notes/42',
);

/** POST feedback failing backend validation — 422 with per-field details. */
export const feedbackValidationFixture: ApiErrorEnvelope = errorEnvelope(
    'VALIDATION_ERROR',
    'Validation failed',
    '/morning-notes/42/feedback',
    { justification: ['String should have at least 10 characters'] },
);

/** POST feedback identical to one already recorded — 409 envelope. */
export const feedbackConflictFixture: ApiErrorEnvelope = errorEnvelope(
    'CONFLICT',
    'Feedback already recorded for this note',
    '/morning-notes/42/feedback',
);

/** GET /morning-notes failing server-side — 500 envelope. */
export const listServerErrorFixture: ApiErrorEnvelope = errorEnvelope(
    'INTERNAL_ERROR',
    'Internal server error',
    '/morning-notes',
);
