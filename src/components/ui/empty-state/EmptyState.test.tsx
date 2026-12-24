import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
    it('renders the title and description in the shared panel', () => {
        render(
            <EmptyState
                title="No morning notes yet."
                description="When a note is generated, it will appear here."
                className="mt-8"
            />,
        );
        expect(screen.getByText('No morning notes yet.')).toBeInTheDocument();
        expect(
            screen.getByText('When a note is generated, it will appear here.'),
        ).toBeInTheDocument();
        expect(screen.getByText('No morning notes yet.').parentElement).toHaveClass(
            'rounded-xl',
            'mt-8',
        );
    });
});
