import type { ReactNode } from 'react';

/**
 * Renders the note text with comfortable reading typography.
 *
 * The backend note is plain text / light markdown from the pipeline.
 * This intentionally supports only what notes actually use — blank-line
 * paragraphs, `#` headings, `-` bullet lists and `**bold**` — instead
 * of pulling in a markdown dependency. Everything renders through
 * React, so note text can never inject markup.
 */

function renderInline(text: string, keyPrefix: string): ReactNode[] {
    return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            return (
                <strong key={`${keyPrefix}-${index}`} className="font-semibold text-[var(--text-h)]">
                    {part.slice(2, -2)}
                </strong>
            );
        }
        return part;
    });
}

function renderBlock(block: string, index: number): ReactNode {
    const lines = block.split('\n').map((line) => line.trimEnd());
    const key = `block-${index}`;

    if (lines.length === 1) {
        const heading = lines[0].match(/^(#{1,6})\s+(.+)$/);
        if (heading) {
            return (
                <h3
                    key={key}
                    className="mt-8 text-lg font-semibold leading-snug text-[var(--text-h)] first:mt-0"
                >
                    {renderInline(heading[2], key)}
                </h3>
            );
        }
    }

    if (lines.every((line) => /^\s*[-*]\s+/.test(line))) {
        return (
            <ul key={key} className="list-disc space-y-1.5 pl-6">
                {lines.map((line, lineIndex) => (
                    <li key={`${key}-${lineIndex}`}>
                        {renderInline(line.replace(/^\s*[-*]\s+/, ''), `${key}-${lineIndex}`)}
                    </li>
                ))}
            </ul>
        );
    }

    return (
        <p key={key} className="whitespace-pre-wrap">
            {lines.map((line, lineIndex) => (
                <span key={`${key}-${lineIndex}`}>
                    {lineIndex > 0 && '\n'}
                    {renderInline(line, `${key}-${lineIndex}`)}
                </span>
            ))}
        </p>
    );
}

export function NoteBody({ text }: { text: string }) {
    // Runtime guard: a pending/failed note may carry note_text: null.
    const blocks = (typeof text === 'string' ? text : '')
        .split(/\n{2,}/)
        .map((block) => block.trim())
        .filter((block) => block !== '');

    if (blocks.length === 0) {
        return <p className="text-[var(--text)]">No note text yet.</p>;
    }

    return (
        <div className="space-y-4 break-words text-base leading-[1.75] text-[var(--text)] sm:text-[1.0625rem]">
            {blocks.map(renderBlock)}
        </div>
    );
}
