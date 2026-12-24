import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { LoginForm } from '@/components/auth/LoginForm';
import { useAuthStore } from '@/stores/authStore';

function safeReturnPath(raw: string | null): string {
    if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/';
    return raw;
}

export function LoginPage() {
    const accessToken = useAuthStore((state) => state.accessToken);
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const returnPath = safeReturnPath(searchParams.get('path'));
    const expired = searchParams.get('expired') === '1';

    if (accessToken !== null) {
        return <Navigate to={returnPath} replace />;
    }

    return (
        <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-10 text-left sm:px-6">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-5 py-7 shadow-[var(--shadow)] sm:px-8 sm:py-9">
                <header className="mb-7">
                    <p className="text-sm font-semibold uppercase tracking-wide text-[var(--accent)]">
                        Morning notes
                    </p>
                    <h1 className="mt-1 text-3xl font-semibold leading-tight tracking-tight text-[var(--text-h)]">
                        FinAgent
                    </h1>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--text)]">
                        Sign in to read your morning note.
                    </p>
                </header>
                {expired && (
                    <p
                        role="status"
                        className="mb-5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-bg)] px-4 py-3 text-sm leading-relaxed text-[var(--text-h)]"
                    >
                        Your session expired. Sign in again.
                    </p>
                )}
                <LoginForm onSuccess={() => navigate(returnPath, { replace: true })} />
            </div>
        </main>
    );
}
