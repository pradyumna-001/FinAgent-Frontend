import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Skeleton } from './Skeleton';

describe('Skeleton', () => {
    it('renders a decorative pulsing bar sized by the caller', () => {
        render(<Skeleton className="h-4 w-1/3" />);
        const bar = screen.getByTestId('skeleton');
        expect(bar).toHaveAttribute('aria-hidden', 'true');
        expect(bar).toHaveClass('h-4', 'w-1/3', 'motion-safe:animate-pulse');
        expect(bar).toHaveClass('bg-[var(--border)]');
    });

    it('renders without a className', () => {
        render(<Skeleton />);
        expect(screen.getByTestId('skeleton')).toBeInTheDocument();
    });
});
