import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { RequireAuth } from './components/auth/RequireAuth';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { useAuthStore } from './stores/authStore';

vi.mock('@/api/auth', () => ({
    login: vi.fn(),
    getMe: vi.fn(),
}));

import { login as apiLogin } from '@/api/auth';

function renderAt(path: string) {
    const router = createMemoryRouter(
        [
            { path: '/login', element: <LoginPage /> },
            { element: <RequireAuth />, children: [{ path: '/', element: <HomePage /> }] },
        ],
        { initialEntries: [path] },
    );
    render(<RouterProvider router={router} />);
    return router;
}

beforeEach(() => {
    sessionStorage.clear();
    useAuthStore.setState({ accessToken: null, manager: null, isLoading: false });
    vi.clearAllMocks();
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
