/**
 * Date formatting for the morning-note screens.
 *
 * Backend timestamps are ISO 8601 UTC. The manager reads the note in
 * Brazil, so every rendered date/time is converted to
 * America/Sao_Paulo (BRT) regardless of the device timezone.
 */

const BRT_TIME_ZONE = 'America/Sao_Paulo';

const dateTimeFormat = new Intl.DateTimeFormat('en-US', {
    timeZone: BRT_TIME_ZONE,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
});

const dateFormat = new Intl.DateTimeFormat('en-US', {
    timeZone: BRT_TIME_ZONE,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
});

const timeFormat = new Intl.DateTimeFormat('en-US', {
    timeZone: BRT_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
});

function parse(iso: string): Date | null {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * "Dec 24, 2026 · 06:30 BRT". Falls back to the raw value when the
 * backend sends something unparseable, so the screen never hides data.
 */
export function formatBrtDateTime(iso: string): string {
    const date = parse(iso);
    if (!date) return iso;
    const parts = dateTimeFormat.formatToParts(date);
    const get = (type: Intl.DateTimeFormatPartTypes) =>
        parts.find((part) => part.type === type)?.value ?? '';
    return `${get('month')} ${get('day')}, ${get('year')} · ${get('hour')}:${get('minute')} BRT`;
}

/** "Thu, Dec 24, 2026" in BRT. Falls back to the raw value. */
export function formatBrtDate(iso: string): string {
    const date = parse(iso);
    if (!date) return iso;
    return dateFormat.format(date);
}

/** "06:30 BRT". Falls back to the raw value. */
export function formatBrtTime(iso: string): string {
    const date = parse(iso);
    if (!date) return iso;
    return `${timeFormat.format(date)} BRT`;
}
