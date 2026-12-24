import { afterEach, describe, expect, it, vi } from 'vitest'
import { SseConnectionError, SseParser, subscribeSse, type SseEvent } from './sse'

function streamResponse(chunks: string[], status = 200): Response {
  const encoder = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  })
  return new Response(body, { status, headers: { 'Content-Type': 'text/event-stream' } })
}

const flush = () => vi.advanceTimersByTimeAsync(0)

describe('SseParser', () => {
  it('parses backend-shaped JSON events split across chunks', () => {
    const parser = new SseParser()
    const fixture =
      'data: {"event_type":"agent_started","agent_name":"macro","timestamp":"2026-12-21T09:00:00Z"}\n\n' +
      ': heartbeat\n\n' +
      'data: {"event_type":"note_ready","morning_note_id":42}\n\n'
    const events = [...parser.push(fixture.slice(0, 40)), ...parser.push(fixture.slice(40))]
    expect(events).toHaveLength(2)
    expect(events[0].data).toMatchObject({ event_type: 'agent_started', agent_name: 'macro' })
    expect(events[1].data).toMatchObject({ event_type: 'note_ready', morning_note_id: 42 })
  })

  it('handles CRLF, event/id fields, multi-line data and raw payloads', () => {
    const parser = new SseParser()
    const events = parser.push(
      'event: progress\r\nid: 7\r\ndata: {"a":\r\ndata: 1}\r\n\r\n' + 'data: plain text\n\n',
    )
    expect(events[0]).toEqual({ type: 'progress', id: '7', data: { a: 1 } })
    expect(events[1].data).toBe('plain text')
  })
})

describe('subscribeSse', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('sends the Authorization header and delivers events', async () => {
    const fetchImpl = vi.fn(async () =>
      streamResponse(['data: {"event_type":"agent_completed","agent_name":"risk"}\n\n']),
    )
    const events: SseEvent[] = []
    const client = subscribeSse('/morning-notes/42/stream', {
      token: 'test-token',
      onEvent: (e) => events.push(e),
      fetchImpl: fetchImpl as unknown as typeof fetch,
      maxRetries: 0,
    })
    await vi.waitFor(() => expect(events).toHaveLength(1))
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer test-token')
    expect(events[0].data).toMatchObject({ agent_name: 'risk' })
    client.close()
  })

  it('reconnects with backoff after a drop and resets on success', async () => {
    vi.useFakeTimers()
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValue(streamResponse(['data: {"event_type":"note_ready"}\n\n']))
    const events: SseEvent[] = []
    const client = subscribeSse('/morning-notes/42/stream', {
      token: 't',
      onEvent: (e) => events.push(e),
      fetchImpl: fetchImpl as unknown as typeof fetch,
      baseDelayMs: 1000,
    })
    await flush()
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(999)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(events).toHaveLength(1)
    client.close()
  })

  it('does not retry terminal statuses (404 NO_ACTIVE_RUN)', async () => {
    vi.useFakeTimers()
    const fetchImpl = vi.fn(async () => streamResponse([], 404))
    const onError = vi.fn()
    const client = subscribeSse('/morning-notes/999/stream', {
      token: 't',
      onEvent: () => {},
      onError,
      fetchImpl: fetchImpl as unknown as typeof fetch,
      baseDelayMs: 10,
    })
    await flush()
    await vi.advanceTimersByTimeAsync(10000)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(onError).toHaveBeenCalledOnce()
    client.close()
  })

  it('close() stops pending reconnection', async () => {
    vi.useFakeTimers()
    const fetchImpl = vi.fn().mockRejectedValue(new Error('network down'))
    const client = subscribeSse('/morning-notes/42/stream', {
      token: 't',
      onEvent: () => {},
      fetchImpl: fetchImpl as unknown as typeof fetch,
      baseDelayMs: 1000,
    })
    await flush()
    client.close()
    await vi.advanceTimersByTimeAsync(60000)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('reports onOpen and onReconnect(attempt, delay) for legible UI states', async () => {
    vi.useFakeTimers()
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValue(streamResponse(['data: {"event_type":"note_ready"}\n\n']))
    const onOpen = vi.fn()
    const onReconnect = vi.fn()
    const client = subscribeSse('/morning-notes/42/stream', {
      token: 'test-token',
      onEvent: () => {},
      onOpen,
      onReconnect,
      fetchImpl: fetchImpl as unknown as typeof fetch,
      baseDelayMs: 1000,
    })
    await flush()
    expect(onOpen).not.toHaveBeenCalled()
    expect(onReconnect).toHaveBeenCalledWith(1, 1000)
    await vi.advanceTimersByTimeAsync(1000)
    expect(onOpen).toHaveBeenCalledOnce()
    client.close()
  })

  it('terminal errors carry the HTTP status (404 = no active run)', async () => {
    const fetchImpl = vi.fn(async () => streamResponse([], 404))
    const onError = vi.fn()
    const client = subscribeSse('/morning-notes/999/stream', {
      token: 'test-token',
      onEvent: () => {},
      onError,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce())
    const error = onError.mock.calls[0][0] as SseConnectionError
    expect(error).toBeInstanceOf(SseConnectionError)
    expect(error.status).toBe(404)
    client.close()
  })
})
