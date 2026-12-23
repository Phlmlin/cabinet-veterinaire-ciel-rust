import { apiFetch } from '@/lib/http';

export type Slot = { slot_time: string; remaining: number };
export type DayAvailability = { day: string; is_open: boolean; total_slots: number; free_slots: number };

export async function fetchSlots(date: string, location?: string | null): Promise<Slot[]> {
    const res = await apiFetch(
        `/api/slots?date=${encodeURIComponent(date)}&representation_id=${encodeURIComponent(location ?? '')}`,
    );
    if (!res.ok) throw new Error('Impossible de charger les créneaux.');
    return (await res.json()) as Slot[];
}

export async function fetchAvailabilityRange(
    from: string,
    to: string,
    location?: string | null,
): Promise<DayAvailability[]> {
    const res = await apiFetch(
        `/api/availability?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&representation_id=${encodeURIComponent(location ?? '')}`,
    );
    if (!res.ok) throw new Error('Impossible de charger les disponibilités.');
    return (await res.json()) as DayAvailability[];
}

export function slotHHMM(t: string): string {
    return t.slice(0, 5);
}

export function toMinutes(t: string): number {
    const [h, m] = slotHHMM(t).split(':');
    return Number(h) * 60 + Number(m);
}

export function slotCount(opens: string, closes: string, slotMinutes: number): number {
    if (!slotMinutes || slotMinutes <= 0) return 0;
    const span = toMinutes(closes) - toMinutes(opens);
    return span > 0 ? Math.floor(span / slotMinutes) : 0;
}

export function hasSlotRemainder(opens: string, closes: string, slotMinutes: number): boolean {
    if (!slotMinutes || slotMinutes <= 0) return false;
    const span = toMinutes(closes) - toMinutes(opens);
    return span > 0 && span % slotMinutes !== 0;
}

export function rangesOverlap(
    a: { opens_at: string; closes_at: string },
    b: { opens_at: string; closes_at: string },
): boolean {
    return toMinutes(a.opens_at) < toMinutes(b.closes_at) && toMinutes(b.opens_at) < toMinutes(a.closes_at);
}

export type ExceptionLike = {
    id: string;
    date: string;
    is_closed: boolean;
    opens_at: string | null;
    closes_at: string | null;
    reason: string | null;
};

export type ExceptionGroup = {
    key: string;
    from: string;
    to: string;
    items: ExceptionLike[];
    is_closed: boolean;
    opens_at: string | null;
    closes_at: string | null;
    reason: string | null;
};

function nextDay(iso: string): string {
    const d = new Date(`${iso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
}

export function groupExceptions(rows: ExceptionLike[]): ExceptionGroup[] {
    const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
    const out: ExceptionGroup[] = [];
    for (const r of sorted) {
        const last = out[out.length - 1];
        const sameShape =
            last &&
            last.is_closed === r.is_closed &&
            (last.reason ?? '') === (r.reason ?? '') &&
            (last.opens_at ?? '') === (r.opens_at ?? '') &&
            (last.closes_at ?? '') === (r.closes_at ?? '') &&
            nextDay(last.to) === r.date;
        if (sameShape && last) {
            last.to = r.date;
            last.items.push(r);
        } else {
            out.push({
                key: r.id,
                from: r.date,
                to: r.date,
                items: [r],
                is_closed: r.is_closed,
                opens_at: r.opens_at,
                closes_at: r.closes_at,
                reason: r.reason,
            });
        }
    }
    return out;
}

export const WEEKDAYS: [number, string, string][] = [
    [1, 'Lundi', 'Monday'],
    [2, 'Mardi', 'Tuesday'],
    [3, 'Mercredi', 'Wednesday'],
    [4, 'Jeudi', 'Thursday'],
    [5, 'Vendredi', 'Friday'],
    [6, 'Samedi', 'Saturday'],
    [0, 'Dimanche', 'Sunday'],
];
