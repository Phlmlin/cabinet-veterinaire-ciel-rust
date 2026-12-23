import { addDaysISO } from '@/lib/format';

export type AgendaAppointment = {
    id: string;
    scheduled_date: string;
    scheduled_time: string;
    status: string;
    is_emergency: boolean;
    animal_name: string | null;
    contact_name: string | null;
    contact_phone?: string | null;
    reason?: string | null;
    species?: string | null;
    client_id: string | null;
    animal_id: string | null;
    assigned_to?: string | null;
    animals?: { name: string | null; species?: string | null } | null;
    clients?: { full_name: string | null } | null;
};

export type OpeningDay = {
    weekday: number;
    is_open: boolean;
    opens_at: string | null;
    closes_at: string | null;
};

export type ScheduleException = {
    date: string;
    is_closed: boolean;
    opens_at: string | null;
    closes_at: string | null;
    reason: string | null;
};

export const DAY_NAMES = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const DAY_NAMES_FULL = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

export function mondayOf(iso: string): string {
    const d = new Date(`${iso}T12:00:00Z`);
    const offset = (d.getUTCDay() + 6) % 7;
    return addDaysISO(iso, -offset);
}

export function weekdayOf(iso: string): number {
    return new Date(`${iso}T12:00:00Z`).getUTCDay();
}

export function dayLongLabel(iso: string): string {
    const d = new Date(`${iso}T12:00:00Z`);
    const day = d.getUTCDate();
    const month = new Intl.DateTimeFormat('fr-FR', { month: 'long', timeZone: 'UTC' }).format(d);
    return `${DAY_NAMES_FULL[d.getUTCDay()]} ${day} ${month} ${d.getUTCFullYear()}`;
}

export function weekRangeLabel(startISO: string): string {
    const endISO = addDaysISO(startISO, 6);
    const s = new Date(`${startISO}T12:00:00Z`);
    const e = new Date(`${endISO}T12:00:00Z`);
    const month = (d: Date) => new Intl.DateTimeFormat('fr-FR', { month: 'long', timeZone: 'UTC' }).format(d);
    const first = s.getUTCDate() === 1 ? '1er' : String(s.getUTCDate());
    if (s.getUTCFullYear() !== e.getUTCFullYear()) {
        return `${first} ${month(s)} ${s.getUTCFullYear()} au ${e.getUTCDate()} ${month(e)} ${e.getUTCFullYear()}`;
    }
    if (s.getUTCMonth() !== e.getUTCMonth()) {
        return `${first} ${month(s)} au ${e.getUTCDate()} ${month(e)} ${e.getUTCFullYear()}`;
    }
    return `${first} au ${e.getUTCDate()} ${month(e)} ${e.getUTCFullYear()}`;
}

export function hourOf(time: string | null | undefined): number | null {
    if (!time) return null;
    const n = Number(time.slice(0, 2));
    return Number.isFinite(n) ? n : null;
}

export function dayStatus(
    iso: string,
    opening: OpeningDay[],
    exceptions: ScheduleException[],
): { closed: boolean; opensAt: string | null; closesAt: string | null; reason: string | null } {
    if (opening.length === 0) return { closed: false, opensAt: null, closesAt: null, reason: null };
    const ex = exceptions.find((e) => e.date === iso);
    if (ex) {
        if (ex.is_closed) return { closed: true, opensAt: null, closesAt: null, reason: ex.reason };
        return { closed: false, opensAt: ex.opens_at, closesAt: ex.closes_at, reason: ex.reason };
    }
    const weekday = weekdayOf(iso);
    const row = opening.find((o) => o.weekday === weekday);
    if (!row) return { closed: true, opensAt: null, closesAt: null, reason: null };
    return {
        closed: !row.is_open,
        opensAt: row.opens_at,
        closesAt: row.closes_at,
        reason: null,
    };
}
