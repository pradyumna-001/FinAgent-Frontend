import { createBrowserRouter } from "react-router-dom";
import { RequireAuth } from './components/auth/RequireAuth';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { MorningNoteDetailPage } from './pages/MorningNoteDetailPage';

export const router = createBrowserRouter([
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
]);
