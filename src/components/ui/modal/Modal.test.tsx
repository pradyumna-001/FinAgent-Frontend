import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Modal } from './Modal';

function renderModal({
    onClose = vi.fn(),
    dismissible,
}: { onClose?: () => void; dismissible?: boolean } = {}) {
    const utils = render(
        <Modal label="Example dialog" onClose={onClose} dismissible={dismissible}>
            <h2>Example dialog</h2>
            <button type="button">First</button>
            <button type="button">Last</button>
        </Modal>,
    );
    return { ...utils, onClose };
}

describe('Modal', () => {
    it('renders a labelled modal dialog with its children', () => {
        renderModal();
        const dialog = screen.getByRole('dialog', { name: 'Example dialog' });
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(screen.getByRole('button', { name: 'First' })).toBeInTheDocument();
    });

    it('moves focus into the dialog on open and locks body scroll', () => {
        renderModal();
        expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
        expect(document.body.style.overflow).toBe('hidden');
    });

    it('closes on Escape', async () => {
        const { onClose } = renderModal();
        await userEvent.keyboard('{Escape}');
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('closes on backdrop click but not on panel click', async () => {
        const { onClose } = renderModal();
        await userEvent.click(screen.getByRole('heading', { name: 'Example dialog' }));
        expect(onClose).not.toHaveBeenCalled();
        await userEvent.click(screen.getByRole('dialog'));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('does not close on Escape or backdrop click when not dismissible', async () => {
        const { onClose } = renderModal({ dismissible: false });
        await userEvent.keyboard('{Escape}');
        await userEvent.click(screen.getByRole('dialog'));
        expect(onClose).not.toHaveBeenCalled();
    });

    it('keeps Tab focus inside the dialog', async () => {
        renderModal();
        const first = screen.getByRole('button', { name: 'First' });
        const last = screen.getByRole('button', { name: 'Last' });
        expect(first).toHaveFocus();
        await userEvent.tab();
        expect(last).toHaveFocus();
        await userEvent.tab();
        expect(first).toHaveFocus();
        await userEvent.tab({ shift: true });
        expect(last).toHaveFocus();
    });

    it('restores focus and body scroll on unmount', () => {
        const opener = document.createElement('button');
        opener.textContent = 'Open';
        document.body.appendChild(opener);
        opener.focus();
        const { unmount } = renderModal();
        expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
        unmount();
        expect(opener).toHaveFocus();
        expect(document.body.style.overflow).toBe('');
        opener.remove();
    });
});
