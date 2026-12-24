import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { client } from '@/api/client';
import {
    feedbackFixture,
    loginFixture,
    noteDetailFixture,
    noteListFixture,
} from './fixtures';

/**
 * In-process fake of the FinAgent backend for integration tests.
 *
 * It sits at the axios adapter seam, below every real layer: the API
 * services, the request/response interceptors (Bearer header, 401 logout,
 * toasts), the auth store, React Query and the pages all run for real.
 * Only the network is replaced, answering with the contract fixtures in
 * ./fixtures.ts. No MSW or other dependency is needed for this seam.
 *
 * A route with no handler throws a plain (non-Axios) error, so a test that
 * drives the UI into an unmocked request fails loudly instead of silently
 * rendering an error state.
 */

export interface CapturedRequest {
    method: string;
    url: string;
    /** Parsed JSON body, or undefined for bodyless requests. */
    data: unknown;
    authorization: string | undefined;
}

export interface FakeResponse {
    status: number;
    data: unknown;
}

/**
 * Route handler. `callCount` is 1-based per route, so a handler can fail
 * first and succeed on retry: `(_, n) => n === 1 ? error : ok`.
 */
export type FakeHandler = (request: CapturedRequest, callCount: number) => FakeResponse;

const defaultRoutes: Record<string, FakeHandler> = {
    'POST /auth/login': () => ({ status: 200, data: loginFixture }),
    'GET /morning-notes': () => ({ status: 200, data: noteListFixture }),
    'GET /morning-notes/42': () => ({ status: 200, data: noteDetailFixture }),
    'POST /morning-notes/42/feedback': () => ({ status: 201, data: feedbackFixture }),
};

/**
 * Install the fake backend on the shared API client and return the live
 * list of captured requests, in arrival order. Pass overrides keyed by
 * `"METHOD /path"` to change a route's behavior for one test.
 */
export function installFakeBackend(
    overrides: Record<string, FakeHandler> = {},
): CapturedRequest[] {
    const captured: CapturedRequest[] = [];
    const callCounts = new Map<string, number>();
    const routes = { ...defaultRoutes, ...overrides };

    client.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
        const method = (config.method ?? 'get').toUpperCase();
        const url = config.url ?? '';
        const request: CapturedRequest = {
            method,
            url,
            data:
                typeof config.data === 'string' && config.data !== ''
                    ? (JSON.parse(config.data) as unknown)
                    : undefined,
            authorization:
                typeof config.headers.Authorization === 'string'
                    ? config.headers.Authorization
                    : undefined,
        };
        captured.push(request);

        const key = `${method} ${url}`;
        const handler = routes[key];
        if (!handler) {
            throw new Error(`Fake backend: no route for ${key}`);
        }
        const callCount = (callCounts.get(key) ?? 0) + 1;
        callCounts.set(key, callCount);

        const { status, data } = handler(request, callCount);
        if (status >= 400) {
            const response = {
                data,
                status,
                statusText: 'error',
                headers: {},
                config,
            } as unknown as AxiosResponse;
            throw new AxiosError(
                `Request failed with status code ${status}`,
                undefined,
                config,
                undefined,
                response,
            );
        }
        return { data, status, statusText: 'OK', headers: {}, config };
    };

    return captured;
}

/** Captured requests for one route, e.g. requestsTo(captured, 'GET', '/morning-notes'). */
export function requestsTo(
    captured: CapturedRequest[],
    method: string,
    url: string,
): CapturedRequest[] {
    return captured.filter((request) => request.method === method && request.url === url);
}
