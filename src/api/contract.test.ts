import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { InternalAxiosRequestConfig } from 'axios';
import { client } from './client';
import { getMe, login } from './auth';
import { listPortfolios } from './portfolios';
import {
    createFeedback,
    getMorningNote,
    listMorningNotes,
    triggerPipeline,
} from './morningNotes';
import type {
    ApiErrorEnvelope,
    FeedbackResponse,
    LoginResponse,
    Manager,
    MorningNoteDetail,
    MorningNoteListItem,
    PipelineEvent,
    Portfolio,
    TriggerResponse,
} from '@/types/api';

vi.mock('@/router', () => ({
    router: { navigate: vi.fn() },
}));

/**
 * Contract tests (ADR-015): fixtures mirror the backend payloads on main
 * (pradyumna-001/FinAgent — app/schemas/, app/api/routes/). If a backend
 * payload changes, update the fixture and the type in src/types/api.ts in
 * the same change window; a fixture that no longer type-checks is the drift
 * alarm this file exists to raise.
 */

const managerFixture: Manager = {
    id: 1,
    name: 'Gabriel',
    email: 'gabriel@example.com',
    is_admin: false,
};

const loginFixture: LoginResponse = {
    access_token: 'jwt-token',
    token_type: 'bearer',
    manager: managerFixture,
};

const noteListFixture: MorningNoteListItem[] = [
    {
        id: 42,
        generated_at: '2026-12-21T09:00:00+00:00',
        note_text: 'PETR4 morning note...',
        status: 'completed',
        ticker: 'PETR4',
        company_name: 'Petrobras',
    },
    {
        id: 43,
        generated_at: '2026-12-21T09:00:00+00:00',
        note_text: 'Portfolio morning note...',
        status: 'completed',
        ticker: null,
        company_name: null,
    },
];

const noteDetailFixture: MorningNoteDetail = {
    id: 42,
    generated_at: '2026-12-21T09:00:00+00:00',
    note_text: 'PETR4 morning note...',
    status: 'completed',
    confidence_scores: { quant: 0.8, risk: 0.6 },
    data_freshness: { prices: '2026-12-21T08:55:00+00:00' },
    flags: [],
    pipeline_run_id: 'run-123',
    // Per-ticker recommendations (backend PR #212).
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

// Portfolio note: no single company, nested confidence scores, no legacy
// recommendation — the null-safe shape the detail screen must render.
const portfolioNoteDetailFixture: MorningNoteDetail = {
    id: 43,
    generated_at: '2026-12-21T09:00:00+00:00',
    note_text: 'Portfolio morning note...',
    status: 'completed',
    confidence_scores: { PETR4: { quant: 0.8, risk: 0.6 }, VALE3: { quant: 0.7 } },
    data_freshness: { prices: '2026-12-21T08:55:00+00:00' },
    flags: [{ type: 'stale_data', detail: 'VALE3 prices from previous close' }],
    pipeline_run_id: null,
    recommendations: {},
    recommendation: null,
    manager_name: 'Gabriel',
    company_ticker: null,
    company_name: null,
};

const triggerFixture: TriggerResponse = {
    pipeline_run_id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    // UUID on backend main; becomes the integer note id when backend PR #209 merges.
    morning_note_id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
    portfolio_id: 1,
    tickers_count: 3,
    status: 'pending',
};

// ASSUMED contract: GET /portfolios does not exist on backend main yet
// (open backend issue "Portfolios endpoint for the trigger flow" specifies
// an auth-scoped list of { id, name, tickers }). This fixture pins the
// expected shape so drift is caught when the endpoint lands.
const portfoliosFixture: Portfolio[] = [
    { id: 10, name: 'Main portfolio', tickers: ['PETR4', 'VALE3'] },
];

const feedbackFixture: FeedbackResponse = {
    id: 7,
    created_at: '2026-12-21T10:00:00+00:00',
};

const errorFixture: ApiErrorEnvelope = {
    code: 'VALIDATION_ERROR',
    message: 'Validation failed',
    details: { justification: ['String should have at least 10 characters'] },
    timestamp: '2026-12-21T10:00:00+00:00',
    path: '/morning-notes/42/feedback',
};

const sseFixtures: PipelineEvent[] = [
    { event_type: 'agent_started', agent_name: 'quant', timestamp: '2026-12-21T09:00:01+00:00' },
    {
        event_type: 'agent_completed',
        agent_name: 'quant',
        timestamp: '2026-12-21T09:00:20+00:00',
        tickers: ['PETR4'],
    },
    { event_type: 'note_ready', morning_note_id: 42, tickers: ['PETR4'], timestamp: '2026-12-21T09:01:00+00:00' },
];

interface CapturedRequest {
    method?: string;
    url?: string;
    data?: unknown;
}

function stubAdapter(routes: Record<string, unknown>): CapturedRequest[] {
    const captured: CapturedRequest[] = [];
    client.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
        captured.push({
            method: config.method,
            url: config.url,
            data: config.data ? JSON.parse(config.data as string) : undefined,
        });
        const key = `${config.method?.toUpperCase()} ${config.url}`;
        if (!(key in routes)) {
            throw new Error(`No contract fixture for ${key}`);
        }
        return { data: routes[key], status: 200, statusText: 'OK', headers: {}, config };
    };
    return captured;
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe('API contract fixtures', () => {
    it('error envelope and SSE events match the backend shapes', () => {
        expect(errorFixture.code).toBe('VALIDATION_ERROR');
        expect(errorFixture.details?.justification).toHaveLength(1);
        expect(sseFixtures.map((event) => event.event_type)).toEqual([
            'agent_started',
            'agent_completed',
            'note_ready',
        ]);
    });
});

describe('auth services', () => {
    it('login posts credentials and returns token + manager with is_admin', async () => {
        const captured = stubAdapter({ 'POST /auth/login': loginFixture });

        const result = await login('gabriel@example.com', 'secret');

        expect(captured).toEqual([
            {
                method: 'post',
                url: '/auth/login',
                data: { email: 'gabriel@example.com', password: 'secret' },
            },
        ]);
        expect(result.manager.is_admin).toBe(false);
    });

    it('getMe returns the manager payload', async () => {
        stubAdapter({ 'GET /auth/me': managerFixture });

        await expect(getMe()).resolves.toEqual(managerFixture);
    });
});

describe('morning note services', () => {
    it('listMorningNotes returns the list payload', async () => {
        const captured = stubAdapter({ 'GET /morning-notes': noteListFixture });

        await expect(listMorningNotes()).resolves.toEqual(noteListFixture);
        expect(captured[0].url).toBe('/morning-notes');
    });

    it('getMorningNote returns the detail payload', async () => {
        stubAdapter({ 'GET /morning-notes/42': noteDetailFixture });

        const result = await getMorningNote(42);

        expect(result.company_ticker).toBe('PETR4');
        expect(result.recommendation?.action).toBe('keep');
        expect(result.recommendations.PETR4).toEqual({
            action: 'keep',
            justification: 'Position unchanged after risk review.',
            confidence: 0.72,
        });
        expect(result.recommendations.VALE3.action).toBe('buy');
    });

    it('getMorningNote returns a portfolio detail with null company fields', async () => {
        stubAdapter({ 'GET /morning-notes/43': portfolioNoteDetailFixture });

        const result = await getMorningNote(43);

        expect(result.company_ticker).toBeNull();
        expect(result.company_name).toBeNull();
        expect(result.recommendations).toEqual({});
        expect(result.recommendation).toBeNull();
        expect(result.confidence_scores.PETR4).toEqual({ quant: 0.8, risk: 0.6 });
    });

    it('triggerPipeline posts the trigger payload', async () => {
        const captured = stubAdapter({ 'POST /pipeline/trigger': triggerFixture });

        const result = await triggerPipeline({ manager_id: 1, portfolio_id: 1 });

        expect(captured[0].data).toEqual({ manager_id: 1, portfolio_id: 1 });
        expect(result.status).toBe('pending');
    });

    it('listPortfolios reads the assumed portfolios contract', async () => {
        const captured = stubAdapter({ 'GET /portfolios': portfoliosFixture });

        const result = await listPortfolios();

        expect(captured[0].url).toBe('/portfolios');
        expect(result).toEqual(portfoliosFixture);
    });

    it('createFeedback posts to the note feedback route', async () => {
        const captured = stubAdapter({ 'POST /morning-notes/42/feedback': feedbackFixture });

        const result = await createFeedback(42, {
            action: 'keep',
            justification: 'Agrees with the risk review.',
        });

        expect(captured[0].url).toBe('/morning-notes/42/feedback');
        expect(result.id).toBe(7);
    });
});
