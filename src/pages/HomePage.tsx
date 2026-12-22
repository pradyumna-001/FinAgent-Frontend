import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/authStore';

export function HomePage() {
    const manager = useAuthStore((state) => state.manager);
    const logout = useAuthStore((state) => state.logout);
    const navigate = useNavigate();

    const onLogout = () => {
        logout();
        navigate('/login', { replace: true });
    };

    return (
        <main className="mx-auto w-full max-w-3xl px-4 py-8">
            <h1>FinAgent</h1>
            {manager && <p>Signed in as {manager.name} ({manager.email})</p>}
            <p>Morning notes will appear here.</p>
            <button type="button" onClick={onLogout}>Sign out</button>
        </main>
    );
}
