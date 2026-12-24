import { createBrowserRouter } from "react-router-dom";
import { RequireAuth } from './components/auth/RequireAuth';
import { AppLayout } from './components/layout/AppLayout';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { MorningNoteDetailPage } from './pages/MorningNoteDetailPage';

export const router = createBrowserRouter([
    {
        element: <AppLayout />,
        children: [
            {
                path: '/login',
                element: <LoginPage />,
            },
            {
                element: <RequireAuth />,
                children: [
                    {
                        path: '/',
                        element: <HomePage />,
                    },
                    {
                        path: '/notes/:id',
                        element: <MorningNoteDetailPage />,
                    },
                ],
            },
        ],
    },
]);
