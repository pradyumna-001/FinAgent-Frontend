import { describe, expect, it } from 'vitest'
import config from '../vite.config'

describe('dev proxy', () => {
  it('forwards every API route prefix to the backend', () => {
    const proxy = (config as { server?: { proxy?: Record<string, string> } }).server?.proxy ?? {}
    for (const prefix of ['/auth', '/morning-notes', '/pipeline', '/me', '/admin', '/health']) {
      expect(proxy[prefix]).toBe('http://localhost:8000')
    }
  })
})
