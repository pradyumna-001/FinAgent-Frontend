import { Outlet } from 'react-router-dom';
import { ThemeToggle } from '@/components/ui/theme-toggle/ThemeToggle';

/**
 * Shared chrome for every route: a slim header carrying the theme
 * toggle, aligned with the pages' content column, above the routed
 * screen. Pages keep their own headings below it.
 */
export function AppLayout() {
    return (
        <div className="flex w-full flex-1 flex-col">
            <header className="mx-auto flex w-full max-w-3xl items-center justify-end px-4 pt-4 sm:px-6">
                <ThemeToggle />
            </header>
            <Outlet />
        </div>
    );
}
