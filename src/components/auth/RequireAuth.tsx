import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/stores/authStore';

export function RequireAuth() {
    const accessToken = useAuthStore((state) => state.accessToken);
    const location = useLocation();

    if (accessToken === null) {
        const path = encodeURIComponent(location.pathname + location.search);
        return <Navigate to={`/login?path=${path}`} replace />;
    }
    return <Outlet />;
}
