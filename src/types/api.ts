/**
 * Hand-mirrored API types (ADR-015).
 *
 * These interfaces mirror the backend's Pydantic schemas and route payloads
 * by hand. The strategy, migration triggers, and the exceptions that stay
 * hand-written forever are documented in docs/api-types-strategy.md.
 *
 * Source of truth: pradyumna-001/FinAgent (app/schemas/, app/api/routes/).
 * When a backend payload changes, update the mirror in the same change window
 * and extend the fixtures in src/api/contract.test.ts.
 */

// ---------------------------------------------------------------------------
// Auth — POST /auth/login, GET /auth/me
// ---------------------------------------------------------------------------

export interface Manager {
    id: number
    name: string
    email: string
    /** Read-only, derived server-side. Exposed since backend PR #207. */
    is_admin: boolean
}

export interface LoginRequest {
    email: string
    password: string
}

export interface LoginResponse {
    access_token: string
    token_type: string
    manager: Manager
}

// ---------------------------------------------------------------------------
// Morning notes — GET /morning-notes, GET /morning-notes/{id}
// ---------------------------------------------------------------------------

export type MorningNoteStatus = 'pending' | 'generating' | 'completed' | 'failed'

/**
 * One item of GET /morning-notes (most recent first, limit 50).
 * `ticker`/`company_name` come from a LEFT JOIN on companies: null for
 * notes without a single company (e.g. multi-ticker portfolio notes).
 */
export interface MorningNoteListItem {
    id: number
    generated_at: string
    note_text: string
    status: MorningNoteStatus
    ticker: string | null
    company_name: string | null
}

export type RecommendationAction = 'buy' | 'sell' | 'keep'

/** Legacy single recommendation on the detail payload (pre per-ticker). */
export interface NoteRecommendation {
    action: RecommendationAction
    confidence: number
    justification: string
    created_at: string
}

/**
 * One entry of the per-ticker `recommendations` map on the detail payload
 * (backend PR #212): { PETR4: { action, justification, confidence } }.
 * The map is stored as JSONB, so consumers must render it defensively —
 * see normalizeRecommendations in src/utils/morningNote.ts.
 */
export interface TickerRecommendation {
    action: RecommendationAction
    justification: string
    /** 0–1. */
    confidence: number
}

/** GET /morning-notes/{id} */
export interface MorningNoteDetail {
    id: number
    generated_at: string
    note_text: string
    status: MorningNoteStatus
    /**
     * Confidence scores keyed by agent, e.g. { quant: 0.8, risk: 0.6 }.
     * JSONB in the backend: values may also arrive nested one level
     * (per ticker or per agent), e.g. { PETR4: { quant: 0.8 } }.
     * Consumers flatten defensively — see src/utils/morningNote.ts.
     */
    confidence_scores: Record<string, number | Record<string, number>>
    /** ISO timestamps keyed by data source. */
    data_freshness: Record<string, string>
    flags: Array<Record<string, string>>
    pipeline_run_id: string | null
    /** Per-ticker recommendations (backend PR #212); may be empty. */
    recommendations: Record<string, TickerRecommendation>
    /** Legacy single recommendation; null when absent. */
    recommendation: NoteRecommendation | null
    manager_name: string
    /** Null for notes without a single company (portfolio notes). */
    company_ticker: string | null
    company_name: string | null
}

// ---------------------------------------------------------------------------
// Portfolios — GET /portfolios (ASSUMED CONTRACT, endpoint does not exist yet)
// ---------------------------------------------------------------------------

/**
 * One portfolio of the authenticated manager. The backend has no portfolios
 * endpoint on main (verified 2026-12-24); the open backend issue
 * "Portfolios endpoint for the trigger flow" specifies an auth-scoped list
 * of { id, name, tickers }. This mirrors that expected shape — see
 * src/api/portfolios.ts. Update in the same window the endpoint lands.
 */
export interface Portfolio {
    id: number
    name: string
    tickers: string[]
}

// ---------------------------------------------------------------------------
// Pipeline trigger — POST /pipeline/trigger (202)
// ---------------------------------------------------------------------------

export interface TriggerRequest {
    manager_id: number
    portfolio_id: number
}

export interface TriggerResponse {
    /** UUID string. Also returned in the X-Pipeline-Run-Id header. */
    pipeline_run_id: string
    /**
     * UUID string on backend main — NOT the integer id used by
     * GET /morning-notes/{id} and the stream. The open backend fix for the
     * trigger id mismatch makes this the canonical integer note id, so
     * consumers accept both and only navigate on an integer
     * (see triggeredNoteId in src/hooks/useTriggerNote.ts). Narrow this to
     * number when that fix merges.
     */
    morning_note_id: string | number
    portfolio_id: number
    tickers_count: number
    status: 'pending'
}

// ---------------------------------------------------------------------------
// Feedback — POST /morning-notes/{id}/feedback (201; duplicate -> 409)
// ---------------------------------------------------------------------------

export type FeedbackAction = 'buy' | 'sell' | 'keep'

export interface FeedbackCreate {
    action: FeedbackAction
    /** Minimum 10 characters (backend validation). */
    justification: string
    comment?: string | null
}

export interface FeedbackResponse {
    id: number
    created_at: string
}

// ---------------------------------------------------------------------------
// Pipeline SSE events — GET /morning-notes/{id}/stream
//
// Always hand-written (ADR-015 exception): SSE payloads are not part of the
// OpenAPI document, so a future generator will never produce this union.
// ---------------------------------------------------------------------------

export type PipelineAgentName =
    | 'macro'
    | 'company'
    | 'quant'
    | 'risk'
    | 'editor'
    | 'approval_gate'
    | 'finalize'
    | 'persist'
    | 'send'
    | 'send_full_note'
    | (string & {})

interface PipelineEventBase {
    /** ISO 8601 UTC timestamp. */
    timestamp: string
    /** Agents attach extra fields; consumers must tolerate unknown keys. */
    [key: string]: unknown
}

export interface AgentStartedEvent extends PipelineEventBase {
    event_type: 'agent_started'
    agent_name: PipelineAgentName
}

export interface AgentCompletedEvent extends PipelineEventBase {
    event_type: 'agent_completed'
    agent_name: PipelineAgentName
    confidence_score?: number
}

/**
 * Emitted by the editor node. Unlike the agent events it carries no
 * `agent_name` (verified against app/agents/editor.py on backend main).
 * The backend does not close the stream afterwards, so the client must.
 */
export interface NoteReadyEvent extends PipelineEventBase {
    event_type: 'note_ready'
    morning_note_id?: number
    tickers?: string[]
}

/**
 * Defensive: the current backend architecture always ends in
 * `note_ready` and does not emit this (see tests/integration/test_sse.py
 * on backend main). Handled anyway so a future emitter settles the UI.
 */
export interface PipelineFailedEvent extends PipelineEventBase {
    event_type: 'pipeline_failed'
    agent_name?: PipelineAgentName
    error?: string
}

export type PipelineEvent =
    | AgentStartedEvent
    | AgentCompletedEvent
    | NoteReadyEvent
    | PipelineFailedEvent

// ---------------------------------------------------------------------------
// Admin — POST /admin/managers (201, admin only)
// ---------------------------------------------------------------------------

export interface AdminCreateManagerRequest {
    name: string
    email: string
    password_hash: string
}

export interface AdminCreateManagerResponse {
    id: number
    name: string
    email: string
    is_admin: boolean
    telegram_chat_id: number | null
}

// ---------------------------------------------------------------------------
// Telegram — GET /me/telegram-capture
// ---------------------------------------------------------------------------

export interface TelegramCaptureResponse {
    telegram_chat_id: number
}

// ---------------------------------------------------------------------------
// Health — GET /health
// ---------------------------------------------------------------------------

export interface HealthResponse {
    status: string
    db: string
}

// ---------------------------------------------------------------------------
// Error envelope — every non-2xx response (app/api/errors.py)
// ---------------------------------------------------------------------------

export type ApiErrorCode =
    | 'MISSING_HEADER'
    | 'INVALID_HEADER'
    | 'VALIDATION_ERROR'
    | 'NOT_FOUND'
    | 'RLS_VIOLATION'
    | 'CONFLICT'
    | 'IDEMPOTENCY_KEY_EXISTS'
    | 'UNAUTHORIZED'
    | 'FORBIDDEN'
    | 'NO_ACTIVE_RUN'
    | 'INVALID_TRIGGER_PAYLOAD'
    | 'INTERNAL_ERROR'
    | 'SERVICE_UNAVAILABLE'
    | 'EXTERNAL_API_ERROR'
    | 'DATABASE_ERROR'
    | (string & {})

export interface ApiErrorEnvelope {
    code: ApiErrorCode
    message: string
    /** Per-field messages on 422; null otherwise. */
    details: Record<string, string[]> | null
    timestamp: string
    path: string | null
}
