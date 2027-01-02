import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ThemeProvider } from '@/providers/ThemeProvider';
import { ThemeToggle } from './ThemeToggle';

function matchMediaMock(matches: boolean) {
    const mql = {
        matches,
        media: '(prefers-color-scheme: dark)',
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
    } as unknown as MediaQueryList;
    vi.mocked(window.matchMedia).mockReturnValue(mql);
}

const renderToggle = () =>
    render(
        <ThemeProvider>
            <ThemeToggle />
        </ThemeProvider>,
    );

beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.style.colorScheme = '';
    matchMediaMock(false);
});

describe('ThemeToggle', () => {
    it('starts unpressed in light and toggles dark on, persisting the choice', async () => {
        renderToggle();
        const toggle = screen.getByRole('button', { name: 'Dark theme' });

        expect(toggle).toHaveAttribute('aria-pressed', 'false');
        expect(document.documentElement.classList.contains('dark')).toBe(false);

        await userEvent.click(toggle);

        expect(toggle).toHaveAttribute('aria-pressed', 'true');
        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(document.documentElement.style.colorScheme).toBe('dark');
        expect(localStorage.getItem('finagent-theme')).toBe('dark');

        await userEvent.click(toggle);

        expect(toggle).toHaveAttribute('aria-pressed', 'false');
        expect(document.documentElement.classList.contains('dark')).toBe(false);
        expect(localStorage.getItem('finagent-theme')).toBe('light');
    });

    it('follows the system preference on first visit', () => {
        matchMediaMock(true);

        renderToggle();

        expect(screen.getByRole('button', { name: 'Dark theme' })).toHaveAttribute(
            'aria-pressed',
            'true',
        );
        expect(document.documentElement.classList.contains('dark')).toBe(true);
    });

    it('lets a stored light choice override a dark system preference', async () => {
        localStorage.setItem('finagent-theme', 'light');
        matchMediaMock(true);

        renderToggle();
        const toggle = screen.getByRole('button', { name: 'Dark theme' });

        expect(toggle).toHaveAttribute('aria-pressed', 'false');
        expect(document.documentElement.classList.contains('dark')).toBe(false);

        await userEvent.click(toggle);

        expect(toggle).toHaveAttribute('aria-pressed', 'true');
        expect(localStorage.getItem('finagent-theme')).toBe('dark');
    });

    it('restores a stored dark choice on a light system', () => {
        localStorage.setItem('finagent-theme', 'dark');
        matchMediaMock(false);

        renderToggle();

        expect(screen.getByRole('button', { name: 'Dark theme' })).toHaveAttribute(
            'aria-pressed',
            'true',
        );
        expect(document.documentElement.classList.contains('dark')).toBe(true);
    });

    it('has a touch target of at least 44px', () => {
        renderToggle();

        const toggle = screen.getByRole('button', { name: 'Dark theme' });
        expect(toggle.className).toContain('min-h-11');
        expect(toggle.className).toContain('min-w-11');
    });
});
