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
        <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-4">
            <h1>FinAgent</h1>
            {expired && <p role="status">Your session expired. Sign in again.</p>}
            <LoginForm onSuccess={() => navigate(returnPath, { replace: true })} />
        </main>
    );
}
