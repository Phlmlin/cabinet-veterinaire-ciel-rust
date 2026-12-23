import { addDaysISO, todayISO } from '@/lib/format';

export const COMMON_VACCINES = [
    'Rage',
    'Carré',
    'Parvovirose',
    'Leptospirose',
    'Hépatite de Rubarth',
    'Toux du chenil',
    'Typhus',
    'Coryza',
    'Leucose',
] as const;

export function diffDaysISO(a: string, b: string): number {
    const da = Date.parse(`${a}T12:00:00Z`);
    const db = Date.parse(`${b}T12:00:00Z`);
    if (Number.isNaN(da) || Number.isNaN(db)) return 0;
    return Math.round((db - da) / 86_400_000);
}

export type VaccineUrgency = 'retard' | 'aujourdhui' | 'demain' | 'proche' | 'semaine' | 'plus_tard';

export function vaccineUrgency(nextDue: string, today = todayISO()): VaccineUrgency {
    const d = diffDaysISO(today, nextDue);
    if (d < 0) return 'retard';
    if (d === 0) return 'aujourdhui';
    if (d === 1) return 'demain';
    if (d <= 3) return 'proche';
    if (d <= 7) return 'semaine';
    return 'plus_tard';
}

export const URGENCY_DOT: Record<VaccineUrgency, string> = {
    retard: 'bg-destructive ring-2 ring-destructive/30',
    aujourdhui: 'bg-destructive',
    demain: 'bg-chart-4',
    proche: 'bg-warning',
    semaine: 'bg-success',
    plus_tard: 'bg-muted-foreground/50',
};

export const URGENCY_TEXT: Record<VaccineUrgency, string> = {
    retard: 'text-destructive font-semibold',
    aujourdhui: 'text-destructive',
    demain: 'text-chart-4',
    proche: 'text-warning',
    semaine: 'text-success',
    plus_tard: 'text-muted-foreground',
};

export function urgencyLabel(nextDue: string, t: (fr: string, en: string) => string, today = todayISO()): string {
    const d = diffDaysISO(today, nextDue);
    if (d < 0) {
        const n = Math.abs(d);
        return t(`en retard de ${n} jour${n > 1 ? 's' : ''}`, `${n} day${n > 1 ? 's' : ''} overdue`);
    }
    if (d === 0) return t("aujourd'hui", 'today');
    if (d === 1) return t('demain', 'tomorrow');
    return t(`dans ${d} jours`, `in ${d} days`);
}

export function reminderShortcuts(fromISO: string) {
    return [
        { key: '3w', fr: '3 semaines', en: '3 weeks', value: addDaysISO(fromISO, 21) },
        { key: '1m', fr: '1 mois', en: '1 month', value: addDaysISO(fromISO, 30) },
        { key: '6m', fr: '6 mois', en: '6 months', value: addDaysISO(fromISO, 182) },
        { key: '1y', fr: '1 an', en: '1 year', value: addDaysISO(fromISO, 365) },
    ];
}

export type VaccinationRow = {
    id: string;
    vaccine: string;
    given_on: string;
    next_due: string | null;
    animal_id: string;
    animal_name?: string;
    species?: string;
    client_id?: string;
    client_name?: string;
    client_phone?: string;
    animals?: {
        id: string;
        name: string;
        species: string;
        client_id: string;
        clients: { id: string; full_name: string; phone: string } | null;
    } | null;
};

export function pendingReminders(rows: VaccinationRow[]): VaccinationRow[] {
    const latest = new Map<string, string>();
    for (const r of rows) {
        const key = `${r.animal_id}|${r.vaccine.trim().toLowerCase()}`;
        const prev = latest.get(key);
        if (!prev || r.given_on > prev) latest.set(key, r.given_on);
    }
    return rows.filter((r) => {
        if (!r.next_due) return false;
        const key = `${r.animal_id}|${r.vaccine.trim().toLowerCase()}`;
        return latest.get(key) === r.given_on;
    });
}
