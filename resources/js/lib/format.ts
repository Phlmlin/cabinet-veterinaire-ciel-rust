export const TIMEZONE = 'Africa/Libreville';

export function formatXAF(value: number | null | undefined): string {
    const n = Math.round(Number(value ?? 0));
    return `${n.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ')} FCFA`;
}

export function formatDate(value: string | Date | null | undefined): string {
    if (!value) return '—';
    const d = typeof value === 'string' ? new Date(value.length === 10 ? `${value}T12:00:00Z` : value) : value;
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('fr-FR', {
        timeZone: TIMEZONE,
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    }).format(d);
}

export function formatDateTime(value: string | Date | null | undefined): string {
    if (!value) return '—';
    const d = typeof value === 'string' ? new Date(value) : value;
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('fr-FR', {
        timeZone: TIMEZONE,
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(d);
}

export function todayISO(): string {
    return new Intl.DateTimeFormat('fr-CA', {
        timeZone: TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());
}

export function nowHHMM(): string {
    const parts = new Intl.DateTimeFormat('fr-GB', {
        timeZone: TIMEZONE,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    }).formatToParts(new Date());
    const h = parts.find((p) => p.type === 'hour')?.value ?? '00';
    const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
    return `${h === '24' ? '00' : h}:${m}`;
}

export function isPastSlot(dateISO: string, timeHHMM: string): boolean {
    if (!dateISO || !/^\d{2}:\d{2}$/.test(timeHHMM)) return false;
    const today = todayISO();
    if (dateISO < today) return true;
    if (dateISO > today) return false;
    return timeHHMM < nowHHMM();
}

export function defaultStaffSlot(): { date: string; time: string } {
    const today = todayISO();
    const [hStr, mStr] = nowHHMM().split(':');
    const totalMinutes = Number(hStr ?? 0) * 60 + Number(mStr ?? 0) + 30;
    const rounded = Math.ceil(totalMinutes / 30) * 30;
    if (rounded < 8 * 60) {
        return { date: today, time: '08:00' };
    }
    if (rounded <= 17 * 60) {
        const hh = String(Math.floor(rounded / 60)).padStart(2, '0');
        const mm = String(rounded % 60).padStart(2, '0');
        return { date: today, time: `${hh}:${mm}` };
    }
    let next = addDaysISO(today, 1);
    while (new Date(`${next}T12:00:00Z`).getUTCDay() === 0) {
        next = addDaysISO(next, 1);
    }
    return { date: next, time: '08:00' };
}

export function addDaysISO(iso: string, days: number): string {
    const d = new Date(`${iso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

export function shortTime(t: string | null | undefined): string {
    if (!t) return '—';
    return t.slice(0, 5);
}

export function toCSV(rows: Record<string, unknown>[]): string {
    if (rows.length === 0) return '';
    const headers = Object.keys(rows[0]!);
    const escape = (v: unknown) => {
        const s =
            v === null || v === undefined
                ? ''
                : typeof v === 'object'
                  ? JSON.stringify(v)
                  : String(v as string | number | boolean | bigint | symbol);
        return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return [headers.join(';'), ...rows.map((r) => headers.map((h) => escape(r[h])).join(';'))].join('\n');
}

export function downloadCSV(filename: string, rows: Record<string, unknown>[]) {
    const blob = new Blob([`\uFEFF${toCSV(rows)}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

export function formatXAFAxis(value: number | null | undefined): string {
    const n = Number(value ?? 0);
    const abs = Math.abs(n);
    const fmt = (v: number, suffix: string) => {
        const s = v.toLocaleString('fr-FR', { maximumFractionDigits: v < 10 ? 1 : 0 });
        return `${s} ${suffix}`;
    };
    if (abs >= 1_000_000_000) return fmt(n / 1_000_000_000, 'Md');
    if (abs >= 1_000_000) return fmt(n / 1_000_000, 'M');
    if (abs >= 1_000) return fmt(n / 1_000, 'k');
    return n.toLocaleString('fr-FR', { maximumFractionDigits: 0 });
}

export function monthLabel(key: string, locale = 'fr-FR'): string {
    const [y, m] = key.split('-');
    if (!y || !m) return key;
    const d = new Date(Date.UTC(Number(y), Number(m) - 1, 1));
    const label = new Intl.DateTimeFormat(locale, { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(d);
    return label.replace(/\./g, '');
}

export function lastMonthsKeys(count: number, fromISO?: string): string[] {
    const base = fromISO ?? todayISO();
    const [y, m] = base.split('-').map(Number);
    const keys: string[] = [];
    for (let i = count - 1; i >= 0; i--) {
        const d = new Date(Date.UTC(y!, m! - 1 - i, 1));
        keys.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
    }
    return keys;
}
