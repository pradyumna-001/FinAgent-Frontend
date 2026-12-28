import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { RequireAuth } from './components/auth/RequireAuth';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { MorningNoteDetailPage } from './pages/MorningNoteDetailPage';
import { useAuthStore } from './stores/authStore';

vi.mock('@/api/auth', () => ({
    login: vi.fn(),
    getMe: vi.fn(),
}));

vi.mock('@/api/morningNotes', () => ({
    listMorningNotes: vi.fn(),
    getMorningNote: vi.fn(),
}));

import { login as apiLogin } from '@/api/auth';
import { getMorningNote, listMorningNotes } from '@/api/morningNotes';

function renderAt(path: string) {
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
        { initialEntries: [path] },
    );
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    render(
        <QueryClientProvider client={queryClient}>
            <RouterProvider router={router} />
        </QueryClientProvider>,
    );
    return router;
}

beforeEach(() => {
    sessionStorage.clear();
    useAuthStore.setState({ accessToken: null, manager: null, isLoading: false });
    vi.clearAllMocks();
    vi.mocked(listMorningNotes).mockResolvedValue([]);
});

describe('navigable login', () => {
    it('redirects unauthenticated users from / to /login with return path', async () => {
        const router = renderAt('/');
        expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/login');
        expect(router.state.location.search).toContain('path=%2F');
    });

    it('logs in and lands on the protected home', async () => {
        (apiLogin as ReturnType<typeof vi.fn>).mockResolvedValue({
            access_token: 'tok',
            manager: { id: 1, name: 'Ana', email: 'ana@example.com', is_admin: false },
        });
        const router = renderAt('/login');
        await userEvent.type(screen.getByLabelText('Email'), 'ana@example.com');
        await userEvent.type(screen.getByLabelText('Password'), 'secret123');
        await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
        expect(await screen.findByText(/Signed in as Ana/)).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/');
    });

    it('shows the expired-session notice', async () => {
        renderAt('/login?expired=1&path=%2F');
        expect(await screen.findByText(/session expired/i)).toBeInTheDocument();
    });

    it('redirects unauthenticated users from a note detail to /login', async () => {
        const router = renderAt('/notes/42');
        expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/login');
        expect(router.state.location.search).toContain('path=%2Fnotes%2F42');
        expect(getMorningNote).not.toHaveBeenCalled();
    });

    it('opens a note detail for an authenticated user', async () => {
        useAuthStore.setState({
            accessToken: 'tok',
            manager: { id: 1, name: 'Ana', email: 'ana@example.com', is_admin: false },
        });
        vi.mocked(getMorningNote).mockResolvedValue({
            id: 42,
            generated_at: '2026-12-24T09:30:00+00:00',
            note_text: 'PETR4 morning note.',
            status: 'completed',
            confidence_scores: {},
            data_freshness: {},
            flags: [],
            pipeline_run_id: null,
            recommendations: {},
            recommendation: null,
            manager_name: 'Ana',
            company_ticker: 'PETR4',
            company_name: 'Petrobras',
        });
        const router = renderAt('/notes/42');
        expect(
            await screen.findByRole('heading', { name: 'Petrobras' }),
        ).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/notes/42');
    });

    it('signs out back to /login', async () => {
        useAuthStore.setState({
            accessToken: 'tok',
            manager: { id: 1, name: 'Ana', email: 'ana@example.com', is_admin: false },
        });
        const router = renderAt('/');
        await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
        await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
        expect(useAuthStore.getState().accessToken).toBeNull();
    });
});
