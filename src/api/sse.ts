import { useAuthStore } from '@/stores/authStore'

/**
 * Fetch-based Server-Sent Events client.
 *
 * The backend pipeline stream (`GET /morning-notes/{id}/stream`) requires
 * an `Authorization` header, which the native `EventSource` cannot send.
 * This client uses `fetch` + `ReadableStream` instead, with exponential
 * backoff reconnection and a clean `close()` for unmount/logout.
 */

export interface SseEvent<T = unknown> {
  /** SSE `event:` field, or "message" when absent. */
  type: string
  /** Parsed JSON payload when possible, otherwise the raw string. */
  data: T
  /** SSE `id:` field when present. */
  id?: string
}

export interface SseClientOptions<T = unknown> {
  onEvent: (event: SseEvent<T>) => void
  /** Called on every successful (re)connection, before events arrive. */
  onOpen?: () => void
  /** Called when a reconnect is scheduled; attempt starts at 1. */
  onReconnect?: (attempt: number, delayMs: number) => void
  /** Called once when reconnection is exhausted or the error is terminal. */
  onError?: (error: SseConnectionError) => void
  /** Bearer token; defaults to the auth store's current token per attempt. */
  token?: string | null
  /** Maximum reconnection attempts after a drop (default 5). */
  maxRetries?: number
  /** First backoff delay in ms; doubles per attempt (default 1000). */
  baseDelayMs?: number
  /** Backoff ceiling in ms (default 30000). */
  maxDelayMs?: number
  /** Injectable for tests. */
  fetchImpl?: typeof fetch
}

export interface SseClient {
  close: () => void
}

/** Terminal/exhausted SSE failure; `status` set when the server answered. */
export class SseConnectionError extends Error {
  readonly status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'SseConnectionError'
    this.status = status
  }
}

/** Incremental SSE parser: feed text chunks, get complete events. */
export class SseParser {
  private buffer = ''

  push(chunk: string): SseEvent[] {
    this.buffer += chunk
    const events: SseEvent[] = []
    let boundary = this.nextBoundary()
    while (boundary) {
      const raw = this.buffer.slice(0, boundary.index)
      this.buffer = this.buffer.slice(boundary.index + boundary.length)
      const event = this.parseBlock(raw)
      if (event) events.push(event)
      boundary = this.nextBoundary()
    }
    return events
  }

  private nextBoundary(): { index: number; length: number } | null {
    const lf = this.buffer.indexOf('\n\n')
    const crlf = this.buffer.indexOf('\r\n\r\n')
    if (lf === -1 && crlf === -1) return null
    if (crlf !== -1 && (lf === -1 || crlf < lf)) return { index: crlf, length: 4 }
    return { index: lf, length: 2 }
  }

  private parseBlock(raw: string): SseEvent | null {
    let type = 'message'
    let id: string | undefined
    const dataLines: string[] = []
    for (const line of raw.split(/\r?\n/)) {
      if (!line || line.startsWith(':')) continue // comment / heartbeat
      const colon = line.indexOf(':')
      const field = colon === -1 ? line : line.slice(0, colon)
      let value = colon === -1 ? '' : line.slice(colon + 1)
      if (value.startsWith(' ')) value = value.slice(1)
      if (field === 'event') type = value
      else if (field === 'data') dataLines.push(value)
      else if (field === 'id') id = value
    }
    if (dataLines.length === 0) return null
    const text = dataLines.join('\n')
    let data: unknown = text
    try {
      data = JSON.parse(text)
    } catch {
      // Non-JSON payloads are delivered as raw strings.
    }
    return { type, data, id }
  }
}

const TERMINAL_STATUSES = new Set([400, 401, 403, 404])

export function subscribeSse<T = unknown>(url: string, options: SseClientOptions<T>): SseClient {
  const {
    onEvent,
    onOpen,
    onReconnect,
    onError,
    maxRetries = 5,
    baseDelayMs = 1000,
    maxDelayMs = 30000,
    fetchImpl = fetch,
  } = options

  let closed = false
  let attempts = 0
  let controller: AbortController | null = null
  let retryTimer: ReturnType<typeof setTimeout> | null = null

  const scheduleRetry = (error: SseConnectionError) => {
    if (closed) return
    if (attempts >= maxRetries) {
      onError?.(error)
      return
    }
    const delay = Math.min(baseDelayMs * 2 ** attempts, maxDelayMs)
    attempts += 1
    onReconnect?.(attempts, delay)
    retryTimer = setTimeout(() => {
      retryTimer = null
      void connect()
    }, delay)
  }

  const connect = async () => {
    if (closed) return
    controller = new AbortController()
    const token = options.token !== undefined ? options.token : useAuthStore.getState().accessToken
    try {
      const response = await fetchImpl(url, {
        headers: {
          Accept: 'text/event-stream',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        signal: controller.signal,
      })
      if (!response.ok || !response.body) {
        const error = new SseConnectionError(
          `SSE connect failed with status ${response.status}`,
          response.status,
        )
        if (TERMINAL_STATUSES.has(response.status)) {
          if (!closed) onError?.(error)
          return
        }
        scheduleRetry(error)
        return
      }
      attempts = 0
      onOpen?.()
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      const parser = new SseParser()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        for (const event of parser.push(decoder.decode(value, { stream: true }))) {
          onEvent(event as SseEvent<T>)
        }
      }
      // Stream ended without an explicit close: treat as a drop.
      scheduleRetry(new SseConnectionError('SSE stream ended'))
    } catch (error) {
      if (closed || (error instanceof DOMException && error.name === 'AbortError')) return
      scheduleRetry(
        error instanceof SseConnectionError
          ? error
          : new SseConnectionError(error instanceof Error ? error.message : String(error)),
      )
    }
  }

  void connect()

  return {
    close: () => {
      closed = true
      if (retryTimer) clearTimeout(retryTimer)
      retryTimer = null
      controller?.abort()
    },
  }
}
