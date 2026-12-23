import { Link } from '@inertiajs/react';
import { Siren } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { TIMEZONE, addDaysISO, shortTime, todayISO } from '@/lib/format';
import { statusLabel } from '@/lib/status';
import { cn } from '@/lib/utils';
import {
    DAY_NAMES,
    dayLongLabel,
    dayStatus,
    hourOf,
    weekdayOf,
    type AgendaAppointment,
    type OpeningDay,
    type ScheduleException,
} from '@/lib/agenda-view';

export type { AgendaAppointment, OpeningDay, ScheduleException };

function statusTone(status: string): string {
    switch (status) {
        case 'confirme':
            return 'border-primary/30 bg-primary/10 text-foreground';
        case 'a_confirmer':
            return 'border-warning/50 bg-warning/10 text-foreground';
        case 'termine':
            return 'border-border bg-muted/70 text-muted-foreground';
        case 'absent':
            return 'border-destructive/40 bg-destructive/10 text-destructive';
        case 'annule':
            return 'border-border bg-muted/40 text-muted-foreground line-through';
        default:
            return 'border-border bg-card text-foreground';
    }
}

function AppointmentChip({ appointment: a, compact = false }: { appointment: AgendaAppointment; compact?: boolean }) {
    const { t } = useI18n();
    const animal = a.animals?.name ?? a.animal_name ?? t('Animal', 'Animal');
    const client = a.clients?.full_name ?? a.contact_name ?? '';
    const body = (
        <div
            className={cn(
                'flex min-w-0 flex-col gap-0.5 rounded-md border px-2 py-1 text-left text-xs',
                statusTone(a.status),
                a.is_emergency && 'ring-1 ring-destructive/60',
            )}
        >
            <span className="flex items-center gap-1 truncate font-medium">
                {a.is_emergency ? <Siren className="size-3 shrink-0 text-destructive" /> : null}
                <span className="font-mono tabular-nums opacity-70">{shortTime(a.scheduled_time)}</span>
                <span className="truncate">{animal}</span>
            </span>
            {compact ? null : (
                <span className="truncate text-[11px] opacity-75">
                    {[client, statusLabel(a.status, t)].filter(Boolean).join(' · ')}
                </span>
            )}
        </div>
    );
    if (!a.client_id) return body;
    return (
        <Link
            href={`/clients/${a.client_id}`}
            className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
            {body}
        </Link>
    );
}

function EmptyDay({ label }: { label: string }) {
    return (
        <div className="flex h-full items-center justify-center px-2 py-3 text-center text-[11px] text-muted-foreground">
            {label}
        </div>
    );
}

export function DaySchedule({
    date,
    appointments,
    opening,
    exceptions,
}: {
    date: string;
    appointments: AgendaAppointment[];
    opening: OpeningDay[];
    exceptions: ScheduleException[];
}) {
    const { t } = useI18n();
    const info = dayStatus(date, opening, exceptions);
    const today = todayISO();
    const currentHour = Number(
        new Intl.DateTimeFormat('fr-FR', {
            hour: '2-digit',
            hour12: false,
            timeZone: TIMEZONE,
        }).format(new Date()),
    );
    const byHour = new Map<number, AgendaAppointment[]>();
    for (const a of appointments) {
        const h = hourOf(a.scheduled_time);
        if (h === null) continue;
        byHour.set(h, [...(byHour.get(h) ?? []), a]);
    }

    const firstHour = Math.min(7, ...appointments.map((a) => hourOf(a.scheduled_time) ?? 7).filter((h) => h >= 0));
    const openHour = hourOf(info.opensAt) ?? 7;
    const closeHour = hourOf(info.closesAt) ?? 18;
    const start = Math.max(0, Math.min(firstHour, openHour));
    const end = Math.max(closeHour, ...appointments.map((a) => hourOf(a.scheduled_time) ?? 0), start + 1);
    const hours = Array.from({ length: end - start + 1 }, (_, i) => start + i);

    return (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-2.5">
                <p className="text-sm font-semibold capitalize text-foreground">{dayLongLabel(date)}</p>
                <p className="text-xs text-muted-foreground">
                    {info.closed
                        ? t('Cabinet fermé', 'Clinic closed')
                        : `${shortTime(info.opensAt) ?? '—'} – ${shortTime(info.closesAt) ?? '—'}`}
                    {info.reason ? ` · ${info.reason}` : ''}
                    {' · '}
                    {appointments.length} {t('rendez-vous', 'appointments')}
                </p>
            </div>
            <div className="divide-y divide-border">
                {hours.map((h) => {
                    const rows = (byHour.get(h) ?? []).sort((a, b) => a.scheduled_time.localeCompare(b.scheduled_time));
                    const outside = info.closed || h < openHour || h >= Math.max(closeHour, openHour + 1);
                    return (
                        <div
                            key={h}
                            className={cn(
                                'grid grid-cols-[64px_1fr] items-stretch',
                                outside && 'bg-muted/30',
                                h === currentHour && date === today ? 'bg-primary/5' : '',
                            )}
                        >
                            <div className="border-r border-border px-2 py-2 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
                                {String(h).padStart(2, '0')}:00
                            </div>
                            <div className={cn('flex flex-col gap-1 px-2 py-1.5', rows.length === 0 && 'min-h-10')}>
                                {rows.length === 0 ? (
                                    outside ? (
                                        <span className="px-1 py-1 text-[11px] text-muted-foreground/70">
                                            {info.closed ? t('Fermé', 'Closed') : ''}
                                        </span>
                                    ) : null
                                ) : (
                                    rows.map((a) => <AppointmentChip key={a.id} appointment={a} />)
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export function WeekSchedule({
    start,
    appointments,
    opening,
    exceptions,
    today,
}: {
    start: string;
    appointments: AgendaAppointment[];
    opening: OpeningDay[];
    exceptions: ScheduleException[];
    today: string;
}) {
    const { t } = useI18n();
    const days = Array.from({ length: 7 }, (_, i) => addDaysISO(start, i));
    const byDayHour = new Map<string, Map<number, AgendaAppointment[]>>();
    for (const a of appointments) {
        const h = hourOf(a.scheduled_time);
        if (h === null) continue;
        const hours = byDayHour.get(a.scheduled_date) ?? new Map<number, AgendaAppointment[]>();
        hours.set(h, [...(hours.get(h) ?? []), a]);
        byDayHour.set(a.scheduled_date, hours);
    }

    const infos = new Map(days.map((d) => [d, dayStatus(d, opening, exceptions)]));
    const openHours = days.map((d) => hourOf(infos.get(d)!.opensAt) ?? 7).filter((h) => Number.isFinite(h));
    const closeHours = days.map((d) => hourOf(infos.get(d)!.closesAt) ?? 18);
    const appointmentHours = appointments.map((a) => hourOf(a.scheduled_time) ?? 0);
    const startHour = Math.max(0, Math.min(7, ...openHours, ...appointmentHours));
    const endHour = Math.max(17, ...closeHours, ...appointmentHours);
    const hours = Array.from({ length: endHour - startHour + 1 }, (_, i) => startHour + i);

    return (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <div className="min-w-[820px]">
                <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-border bg-muted/40">
                    <div />
                    {days.map((d) => {
                        const info = infos.get(d)!;
                        const count = appointments.filter((a) => a.scheduled_date === d).length;
                        return (
                            <div
                                key={d}
                                className={cn('border-l border-border px-2 py-2', d === today && 'bg-primary/5')}
                            >
                                <p className="flex items-baseline gap-1.5 text-xs">
                                    <span className="font-semibold text-foreground">{DAY_NAMES[weekdayOf(d)]}</span>
                                    <span className="font-mono tabular-nums text-muted-foreground">
                                        {Number(d.slice(8, 10))}
                                    </span>
                                    {count > 0 ? (
                                        <span className="ml-auto rounded-full bg-primary/10 px-1.5 text-[10px] font-semibold text-primary tabular-nums">
                                            {count}
                                        </span>
                                    ) : null}
                                </p>
                                <p className="truncate text-[10px] text-muted-foreground">
                                    {info.closed
                                        ? t('Fermé', 'Closed')
                                        : `${shortTime(info.opensAt)}–${shortTime(info.closesAt)}`}
                                </p>
                            </div>
                        );
                    })}
                </div>
                <div className="divide-y divide-border">
                    {hours.map((h) => (
                        <div key={h} className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))]">
                            <div className="border-r border-border px-1.5 py-1.5 text-right font-mono text-[10px] tabular-nums text-muted-foreground">
                                {String(h).padStart(2, '0')}:00
                            </div>
                            {days.map((d) => {
                                const info = infos.get(d)!;
                                const rows = (byDayHour.get(d)?.get(h) ?? []).sort((a, b) =>
                                    a.scheduled_time.localeCompare(b.scheduled_time),
                                );
                                const closed = info.closed;
                                return (
                                    <div
                                        key={`${d}-${h}`}
                                        className={cn(
                                            'min-h-11 border-l border-border px-1 py-1',
                                            closed && 'bg-muted/40',
                                            d === today && !closed && 'bg-primary/[0.03]',
                                        )}
                                    >
                                        {rows.length > 0 ? (
                                            <div className="flex flex-col gap-1">
                                                {rows.map((a) => (
                                                    <AppointmentChip key={a.id} appointment={a} compact />
                                                ))}
                                            </div>
                                        ) : closed && h === startHour ? (
                                            <EmptyDay label={t('Fermé', 'Closed')} />
                                        ) : null}
                                    </div>
                                );
                            })}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
