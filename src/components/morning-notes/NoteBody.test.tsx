import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NoteBody } from './NoteBody';

describe('NoteBody', () => {
    it('renders paragraphs, headings, bullets and bold', () => {
        render(
            <NoteBody
                text={'# Morning brief\n\nFirst **paragraph** here.\nSecond line.\n\n- one\n- two'}
            />,
        );

        expect(screen.getByRole('heading', { name: 'Morning brief' })).toBeInTheDocument();
        expect(screen.getByText('paragraph', { selector: 'strong' })).toBeInTheDocument();
        expect(screen.getByText('one')).toBeInTheDocument();
        expect(screen.getByText('two')).toBeInTheDocument();
    });

    it('never injects markup from note text', () => {
        const { container } = render(<NoteBody text={'<script>alert(1)</script>'} />);
        expect(container.querySelector('script')).toBeNull();
        expect(screen.getByText('<script>alert(1)</script>')).toBeInTheDocument();
    });

    it('shows a placeholder for empty text', () => {
        render(<NoteBody text={'   \n\n  '} />);
        expect(screen.getByText('No note text yet.')).toBeInTheDocument();
    });
});
