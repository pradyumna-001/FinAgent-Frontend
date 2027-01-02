import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequireAuth } from './components/auth/RequireAuth';
import { Toaster } from './components/ui/toaster/Toaster';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { MorningNoteDetailPage } from './pages/MorningNoteDetailPage';
import { useAuthStore } from './stores/authStore';
import { useUIStore } from './stores/uiStore';
import {
    feedbackConflictFixture,
    feedbackValidationFixture,
    invalidCredentialsFixture,
    listServerErrorFixture,
    sessionExpiredFixture,
} from './test/fixtures';
import {
    installFakeBackend,
    requestsTo,
    type CapturedRequest,
} from './test/fakeBackend';

// The response interceptor navigates through the app router singleton on a
// 401; capture that call instead of driving the browser history in jsdom.
// Everything else — services, interceptors, stores, query cache, pages —
// is the real code, against the contract-faithful fake backend.
vi.mock('@/router', () => ({
    router: { navigate: vi.fn() },
}));

import { router as appRouter } from '@/router';

/**
 * Critical-path integration tests (Lote B): login -> morning-note list ->
 * note detail -> feedback, end to end through the real UI.
 *
 * The route table mirrors src/router.tsx; keep the two in sync when a
 * route is added. Unit behavior of each screen stays in its own test file —
 * this file only proves the seams between them hold together.
 */

let captured: CapturedRequest[] = [];

function renderApp(initialPath = '/') {
    const router = createMemoryRouter(
        [
            { path: '/login', element: <LoginPage /> },
            {
                element: <RequireAuth />,
                children: [
                    { path: '/', element: <HomePage /> },
                    { path: '/notes/:id', element: <MorningNoteDetailPage /> },
                ],
            },
        ],
        { initialEntries: [initialPath] },
    );
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    render(
        <QueryClientProvider client={queryClient}>
            <RouterProvider router={router} />
            <Toaster />
        </QueryClientProvider>,
    );
    return router;
}

type User = ReturnType<typeof userEvent.setup>;

async function signIn(user: User) {
    await user.type(await screen.findByLabelText('Email'), 'gabriel@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText(/Signed in as Gabriel/)).toBeInTheDocument();
}

async function openPetrobrasNote(user: User) {
    await user.click(await screen.findByRole('link', { name: /Petrobras/ }));
    expect(
        await screen.findByRole('heading', { name: 'Petrobras' }),
    ).toBeInTheDocument();
}

async function submitFeedback(user: User, justification: string) {
    await user.click(screen.getByRole('button', { name: 'Give feedback' }));
    expect(
        await screen.findByRole('dialog', { name: 'Feedback on this note' }),
    ).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Your call'), 'buy');
    await user.type(screen.getByLabelText('Justification'), justification);
    await user.click(screen.getByRole('button', { name: 'Send feedback' }));
}

beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    useAuthStore.setState({ accessToken: null, manager: null, isLoading: false });
    useUIStore.setState({ toasts: [] });
    vi.clearAllMocks();
    captured = installFakeBackend();
});

describe('critical path: login -> list -> detail -> feedback', () => {
    it('walks the whole path and records feedback against the contract', async () => {
        const user = userEvent.setup();
        const router = renderApp('/');

        // Unauthenticated: bounced to login, no API call made yet.
        expect(
            await screen.findByRole('button', { name: 'Sign in' }),
        ).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/login');
        expect(captured).toHaveLength(0);

        // Login lands on the note list.
        await signIn(user);
        expect(router.state.location.pathname).toBe('/');
        expect(
            await screen.findByRole('heading', { name: 'Morning notes' }),
        ).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Petrobras/ })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Portfolio note/ })).toBeInTheDocument();

        // The login request carried no token; the list request carries it.
        expect(requestsTo(captured, 'POST', '/auth/login')).toEqual([
            {
                method: 'POST',
                url: '/auth/login',
                data: { email: 'gabriel@example.com', password: 'secret123' },
                authorization: undefined,
            },
        ]);
        expect(requestsTo(captured, 'GET', '/morning-notes')[0]?.authorization).toBe(
            'Bearer jwt-token',
        );

        // Detail: verdict first, then the note body.
        await openPetrobrasNote(user);
        expect(router.state.location.pathname).toBe('/notes/42');
        expect(screen.getByText('PETR4')).toBeInTheDocument();
        expect(screen.getByText('keep')).toBeInTheDocument();
        expect(screen.getByText('72%')).toBeInTheDocument();
        expect(
            screen.getByText(/Dividend policy remains the swing factor/),
        ).toBeInTheDocument();
        expect(requestsTo(captured, 'GET', '/morning-notes/42')).toHaveLength(1);

        // Feedback: modal closes, confirmation stays on the screen.
        await user.click(screen.getByRole('button', { name: 'Give feedback' }));
        await user.selectOptions(
            await screen.findByLabelText('Your call'),
            'buy',
        );
        await user.type(
            screen.getByLabelText('Justification'),
            'Brent flat and dividend policy intact, so I would add here.',
        );
        await user.type(screen.getByLabelText('Comment (optional)'), 'Agree with quant.');
        await user.click(screen.getByRole('button', { name: 'Send feedback' }));

        await waitFor(() =>
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
        );
        expect(
            (await screen.findAllByText('Feedback recorded. Thank you.')).length,
        ).toBeGreaterThanOrEqual(1);

        // Exact contract payload, authenticated, on the note's own route.
        expect(requestsTo(captured, 'POST', '/morning-notes/42/feedback')).toEqual([
            {
                method: 'POST',
                url: '/morning-notes/42/feedback',
                data: {
                    action: 'buy',
                    justification:
                        'Brent flat and dividend policy intact, so I would add here.',
                    comment: 'Agree with quant.',
                },
                authorization: 'Bearer jwt-token',
            },
        ]);

        // Success invalidates the notes cache: the open detail refetches.
        await waitFor(() =>
            expect(requestsTo(captured, 'GET', '/morning-notes/42')).toHaveLength(2),
        );
    });

    it('keeps the user on login with a legible error when credentials fail', async () => {
        captured = installFakeBackend({
            'POST /auth/login': () => ({ status: 401, data: invalidCredentialsFixture }),
        });
        const user = userEvent.setup();
        const router = renderApp('/');

        await user.type(await screen.findByLabelText('Email'), 'gabriel@example.com');
        await user.type(screen.getByLabelText('Password'), 'wrong-password');
        await user.click(screen.getByRole('button', { name: 'Sign in' }));

        expect(
            await screen.findByText('Could not sign in. Check your credentials.'),
        ).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/login');
        expect(useAuthStore.getState().accessToken).toBeNull();
        // A failed login must not cascade into authenticated requests or
        // trigger the expired-session redirect.
        expect(requestsTo(captured, 'GET', '/morning-notes')).toHaveLength(0);
        expect(appRouter.navigate).not.toHaveBeenCalled();
    });

    it('recovers the list through the retry button after a server error', async () => {
        captured = installFakeBackend({
            'GET /morning-notes': (_request, callCount) =>
                callCount === 1
                    ? { status: 500, data: listServerErrorFixture }
                    : {
                          status: 200,
                          data: [
                              {
                                  id: 42,
                                  generated_at: '2026-12-21T09:00:00+00:00',
                                  note_text: 'Petrobras held steady overnight.',
                                  status: 'completed',
                                  ticker: 'PETR4',
                                  company_name: 'Petrobras',
                              },
                          ],
                      },
        });
        const user = userEvent.setup();
        renderApp('/');

        await signIn(user);
        expect(
            await screen.findByText('Could not load your morning notes.'),
        ).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Try again' }));

        expect(
            await screen.findByRole('link', { name: /Petrobras/ }),
        ).toBeInTheDocument();
        expect(requestsTo(captured, 'GET', '/morning-notes')).toHaveLength(2);
    });

    it('maps a 422 onto the feedback field and lets the user retry in place', async () => {
        captured = installFakeBackend({
            'POST /morning-notes/42/feedback': (_request, callCount) =>
                callCount === 1
                    ? { status: 422, data: feedbackValidationFixture }
                    : { status: 201, data: { id: 7, created_at: '2026-12-21T10:00:00+00:00' } },
        });
        const user = userEvent.setup();
        renderApp('/');

        await signIn(user);
        await openPetrobrasNote(user);
        await submitFeedback(user, 'Dividend policy intact, adding on weakness.');

        // Backend field error lands on the field; the modal stays open.
        expect(
            await screen.findByText('String should have at least 10 characters'),
        ).toBeInTheDocument();
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(screen.queryByText('Feedback recorded. Thank you.')).not.toBeInTheDocument();

        // Retry without retyping: same form, second attempt succeeds.
        await user.click(screen.getByRole('button', { name: 'Send feedback' }));
        await waitFor(() =>
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
        );
        expect(
            (await screen.findAllByText('Feedback recorded. Thank you.')).length,
        ).toBeGreaterThanOrEqual(1);
        expect(requestsTo(captured, 'POST', '/morning-notes/42/feedback')).toHaveLength(2);
    });

    it('surfaces a 409 duplicate feedback without closing the modal', async () => {
        captured = installFakeBackend({
            'POST /morning-notes/42/feedback': () => ({
                status: 409,
                data: feedbackConflictFixture,
            }),
        });
        const user = userEvent.setup();
        renderApp('/');

        await signIn(user);
        await openPetrobrasNote(user);
        await submitFeedback(user, 'Same call as the one already recorded.');

        expect(
            await screen.findByText('Feedback already recorded for this note'),
        ).toBeInTheDocument();
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(screen.queryByText('Feedback recorded. Thank you.')).not.toBeInTheDocument();
    });

    it('logs out to login when the session expires mid-flow', async () => {
        captured = installFakeBackend({
            'GET /morning-notes/42': () => ({
                status: 401,
                data: sessionExpiredFixture,
            }),
        });
        const user = userEvent.setup();
        const router = renderApp('/');

        await signIn(user);
        await user.click(await screen.findByRole('link', { name: /Petrobras/ }));

        // The interceptor clears the session and asks the app router for the
        // expired-session login; the route guard puts the login form back.
        expect(
            await screen.findByRole('button', { name: 'Sign in' }),
        ).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/login');
        expect(useAuthStore.getState().accessToken).toBeNull();
        expect(appRouter.navigate).toHaveBeenCalledWith(
            expect.stringContaining('/login?expired=1'),
        );
    });
});
