import { useEffect, useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import { AlertTriangle, CalendarOff, ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { fetchAvailabilityRange, fetchSlots, slotHHMM, type DayAvailability, type Slot } from '@/lib/availability';
import { formatDate, shortTime, todayISO } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { SharedPageProps } from '@/types';
import type { AgendaAppointment } from '@/lib/agenda-view';

type ExceptionRow = {
    id: string;
    date: string;
    is_closed: boolean;
    opens_at: string | null;
    closes_at: string | null;
    reason: string | null;
};

function monthDays(year: number, month: number): string[] {
    const out: string[] = [];
    const d = new Date(Date.UTC(year, month, 1));
    while (d.getUTCMonth() === month) {
        out.push(d.toISOString().slice(0, 10));
        d.setUTCDate(d.getUTCDate() + 1);
    }
    return out;
}

export function MonthSchedule({
    appointments,
    exceptions,
    status = 'tous',
    assignee = 'tous',
    onlyEmergency = false,
}: {
    appointments: AgendaAppointment[];
    exceptions: ExceptionRow[];
    status?: string;
    assignee?: string;
    onlyEmergency?: boolean;
}) {
    const { t } = useI18n();
    const branch = usePage<SharedPageProps>().props.auth.location;
    const today = todayISO();
    const [cursor, setCursor] = useState(() => ({
        y: Number(today.slice(0, 4)),
        m: Number(today.slice(5, 7)) - 1,
    }));
    const [dayOpen, setDayOpen] = useState<string | null>(null);
    const [blockOpen, setBlockOpen] = useState(false);
    const [availability, setAvailability] = useState<DayAvailability[]>([]);
    const [reloadTick, setReloadTick] = useState(0);

    const days = useMemo(() => monthDays(cursor.y, cursor.m), [cursor]);
    const first = days[0]!;
    const last = days[days.length - 1]!;

    useEffect(() => {
        let cancelled = false;
        fetchAvailabilityRange(first, last, branch)
            .then((rows) => {
                if (!cancelled) setAvailability(rows);
            })
            .catch(() => {
                if (!cancelled) setAvailability([]);
            });
        return () => {
            cancelled = true;
        };
    }, [first, last, reloadTick, branch]);

    const visible = useMemo(
        () =>
            appointments.filter(
                (a) =>
                    a.scheduled_date >= first &&
                    a.scheduled_date <= last &&
                    (status === 'tous' || a.status === status) &&
                    (assignee === 'tous' || a.assigned_to === assignee) &&
                    (!onlyEmergency || a.is_emergency),
            ),
        [appointments, first, last, status, assignee, onlyEmergency],
    );

    const byDay = useMemo(() => {
        const map = new Map<string, { total: number; free: number; open: boolean; booked: number }>();
        for (const d of days) map.set(d, { total: 0, free: 0, open: false, booked: 0 });
        for (const a of availability) {
            const cur = map.get(a.day);
            if (cur) {
                cur.total = a.total_slots;
                cur.free = a.free_slots;
                cur.open = a.is_open;
            }
        }
        for (const a of visible) {
            if (a.status === 'annule') continue;
            const cur = map.get(a.scheduled_date);
            if (cur) cur.booked += 1;
        }
        return map;
    }, [days, availability, visible]);

    const summary = useMemo(() => {
        let openDays = 0;
        let totalSlots = 0;
        let booked = 0;
        let fullDays = 0;
        let closedDays = 0;
        for (const d of days) {
            const info = byDay.get(d)!;
            if (info.open) {
                openDays += 1;
                totalSlots += info.total;
                booked += info.booked;
                if (info.free === 0 && info.total > 0) fullDays += 1;
            } else {
                closedDays += 1;
            }
        }
        return {
            openDays,
            totalSlots,
            booked,
            fullDays,
            closedDays,
            rate: totalSlots > 0 ? Math.round((booked / totalSlots) * 100) : 0,
        };
    }, [days, byDay]);

    const apptsByDay = useMemo(() => {
        const map = new Map<string, AgendaAppointment[]>();
        for (const a of visible) {
            if (a.status === 'annule') continue;
            const arr = map.get(a.scheduled_date) ?? [];
            arr.push(a);
            map.set(a.scheduled_date, arr);
        }
        return map;
    }, [visible]);

    const exceptionByDay = useMemo(() => new Map(exceptions.map((e) => [e.date, e])), [exceptions]);

    const leadingBlanks = (() => {
        const wd = new Date(`${first}T12:00:00Z`).getUTCDay();
        return (wd + 6) % 7;
    })();

    const saveException = (payload: {
        date: string;
        is_closed: boolean;
        opens_at: string | null;
        closes_at: string | null;
        reason: string | null;
    }) => {
        router.post(
            '/disponibilites/exceptions',
            {
                from: payload.date,
                to: payload.date,
                is_closed: payload.is_closed,
                opens_at: payload.opens_at ?? '',
                closes_at: payload.closes_at ?? '',
                reason: payload.reason ?? '',
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(t('Journée mise à jour.', 'Day updated.'));
                    setDayOpen(null);
                    setReloadTick((v) => v + 1);
                },
                onError: () => toast.error(t('Impossible de mettre à jour la journée.', 'Could not update day.')),
            },
        );
    };

    const removeException = (id: string) => {
        router.delete('/disponibilites/exceptions', {
            data: { ids: [id] },
            preserveScroll: true,
            onSuccess: () => {
                toast.success(
                    t(
                        'Exception supprimée — horaires habituels rétablis.',
                        'Exception removed — usual hours restored.',
                    ),
                );
                setDayOpen(null);
                setReloadTick((v) => v + 1);
            },
        });
    };

    const blockPeriod = ({ from, to, reason }: { from: string; to: string; reason: string }) => {
        if (!from || !to || to < from) {
            toast.error(t('Période invalide.', 'Invalid period.'));
            return;
        }
        router.post(
            '/disponibilites/exceptions',
            {
                from,
                to,
                is_closed: true,
                opens_at: '',
                closes_at: '',
                reason: reason || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(t('Période bloquée.', 'Period blocked.'));
                    setBlockOpen(false);
                    setReloadTick((v) => v + 1);
                },
                onError: () => toast.error(t('Période invalide (max 60 jours).', 'Invalid period (max 60 days).')),
            },
        );
    };

    const monthLabel = new Intl.DateTimeFormat('fr-FR', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
    }).format(new Date(Date.UTC(cursor.y, cursor.m, 1)));

    function shift(delta: number) {
        setCursor((c) => {
            const d = new Date(Date.UTC(c.y, c.m + delta, 1));
            return { y: d.getUTCFullYear(), m: d.getUTCMonth() };
        });
    }

    return (
        <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-3">
                <CardTitle className="flex items-center gap-2 text-base capitalize">
                    <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => shift(-1)}
                        aria-label={t('Mois précédent', 'Previous month')}
                    >
                        <ChevronLeft className="size-4" />
                    </Button>
                    {monthLabel}
                    <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => shift(1)}
                        aria-label={t('Mois suivant', 'Next month')}
                    >
                        <ChevronRight className="size-4" />
                    </Button>
                </CardTitle>
                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setCursor({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 })}
                    >
                        {t('Ce mois', 'This month')}
                    </Button>
                    <Button size="sm" variant="outline" className="gap-1" onClick={() => setBlockOpen(true)}>
                        <CalendarOff className="size-4" /> {t('Bloquer une période', 'Block a period')}
                    </Button>
                </div>
            </CardHeader>
            <CardContent>
                <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {[
                        [t('Jours ouverts', 'Open days'), String(summary.openDays)],
                        [t('Créneaux', 'Slots'), String(summary.totalSlots)],
                        [t('Occupation', 'Occupancy'), `${summary.rate} %`],
                        [t('Jours complets', 'Full days'), String(summary.fullDays)],
                        [t('Jours fermés', 'Closed days'), String(summary.closedDays)],
                    ].map(([label, value]) => (
                        <div key={label} className="rounded-lg border border-border bg-muted/40 p-2">
                            <p className="text-[11px] text-muted-foreground">{label}</p>
                            <p className="text-lg font-semibold text-foreground">{value}</p>
                        </div>
                    ))}
                </div>

                <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
                    {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((d) => (
                        <div key={d} className="py-1 font-medium">
                            {d}
                        </div>
                    ))}
                    {Array.from({ length: leadingBlanks }).map((_, i) => (
                        <div key={`b${i}`} />
                    ))}
                    {days.map((d) => {
                        const info = byDay.get(d)!;
                        const full = info.open && info.total > 0 && info.free === 0;
                        const nearlyFull = info.open && info.total > 0 && !full && info.free / info.total <= 0.25;
                        const inconsistent = !info.open && info.booked > 0;
                        const past = d < today;
                        const ex = exceptionByDay.get(d);
                        const ratio = info.total > 0 ? Math.min(100, Math.round((info.booked / info.total) * 100)) : 0;
                        return (
                            <button
                                key={d}
                                type="button"
                                onClick={() => setDayOpen(d)}
                                className={`min-h-16 rounded-lg border p-1.5 text-left transition-colors hover:border-primary sm:min-h-20 cursor-pointer ${
                                    past ? 'opacity-60 ' : ''
                                }${
                                    !info.open
                                        ? 'border-border bg-muted/50'
                                        : full
                                          ? 'border-destructive/40 bg-destructive/10'
                                          : nearlyFull
                                            ? 'border-warning/50 bg-warning/10'
                                            : 'border-border bg-card'
                                } ${d === today ? 'ring-2 ring-primary' : ''}`}
                            >
                                <div className="flex items-center justify-between">
                                    <span
                                        className={
                                            d === today ? 'font-bold text-primary' : 'font-medium text-foreground'
                                        }
                                    >
                                        {Number(d.slice(8, 10))}
                                    </span>
                                    {inconsistent ? <AlertTriangle className="size-3.5 text-destructive" /> : null}
                                </div>
                                {info.open ? (
                                    <>
                                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                            <div
                                                className={`h-full rounded-full ${full ? 'bg-destructive' : nearlyFull ? 'bg-warning' : 'bg-primary'}`}
                                                style={{ width: `${ratio}%` }}
                                            />
                                        </div>
                                        <p className="mt-1 hidden text-[11px] text-muted-foreground sm:block">
                                            {info.booked}/{info.total} {t('rdv', 'appt')}
                                        </p>
                                    </>
                                ) : (
                                    <p className="mt-1 text-[11px] text-muted-foreground">{t('Fermé', 'Closed')}</p>
                                )}
                                {full ? (
                                    <Badge variant="outline" className="mt-1 hidden text-[10px] sm:inline-flex">
                                        {t('Complet', 'Full')}
                                    </Badge>
                                ) : null}
                                {ex?.reason ? (
                                    <p className="truncate text-[10px] text-muted-foreground">{ex.reason}</p>
                                ) : null}
                            </button>
                        );
                    })}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
                    <LegendDot className="border-border bg-card" label={t('Ouvert', 'Open')} />
                    <LegendDot
                        className="border-warning/50 bg-warning/30"
                        label={t('Presque complet', 'Nearly full')}
                    />
                    <LegendDot className="border-destructive/40 bg-destructive/30" label={t('Complet', 'Full')} />
                    <LegendDot className="border-border bg-muted" label={t('Fermé', 'Closed')} />
                    <span className="flex items-center gap-1">
                        <AlertTriangle className="size-3.5 text-destructive" />
                        {t('Jour fermé avec des rendez-vous', 'Closed day holding appointments')}
                    </span>
                </div>
            </CardContent>

            {dayOpen ? (
                <DayDialog
                    date={dayOpen}
                    exception={exceptionByDay.get(dayOpen) ?? null}
                    appointments={(apptsByDay.get(dayOpen) ?? []).map((a) => ({
                        id: a.id,
                        time: a.scheduled_time,
                        label: a.animal_name ?? a.contact_name ?? '—',
                    }))}
                    onClose={() => setDayOpen(null)}
                    onSave={saveException}
                    onReset={() => {
                        const ex = exceptionByDay.get(dayOpen);
                        if (ex) removeException(ex.id);
                    }}
                />
            ) : null}

            <BlockDialog open={blockOpen} onOpenChange={setBlockOpen} onSubmit={blockPeriod} />
        </Card>
    );
}

function LegendDot({ className, label }: { className: string; label: string }) {
    return (
        <span className="flex items-center gap-1">
            <span className={`inline-block size-3 rounded border ${className}`} />
            {label}
        </span>
    );
}

function DayDialog({
    date,
    exception,
    appointments,
    onClose,
    onSave,
    onReset,
}: {
    date: string;
    exception: ExceptionRow | null;
    appointments: { id: string; time: string; label: string }[];
    onClose: () => void;
    onSave: (p: {
        date: string;
        is_closed: boolean;
        opens_at: string | null;
        closes_at: string | null;
        reason: string | null;
    }) => void;
    onReset: () => void;
}) {
    const { t } = useI18n();
    const branch = usePage<SharedPageProps>().props.auth.location;
    const [closed, setClosed] = useState(exception?.is_closed ?? false);
    const [opens, setOpens] = useState(exception?.opens_at ? slotHHMM(exception.opens_at) : '08:00');
    const [closes, setCloses] = useState(exception?.closes_at ? slotHHMM(exception.closes_at) : '12:00');
    const [custom, setCustom] = useState(Boolean(exception && !exception.is_closed && exception.opens_at));
    const [reason, setReason] = useState(exception?.reason ?? '');
    const booked = appointments.length;

    const [slots, setSlots] = useState<Slot[]>([]);
    const [slotsLoading, setSlotsLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        setSlotsLoading(true);
        fetchSlots(date, branch)
            .then((s) => {
                if (!cancelled) setSlots(s);
            })
            .catch(() => {
                if (!cancelled) setSlots([]);
            })
            .finally(() => {
                if (!cancelled) setSlotsLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [date, branch]);

    function applyShortcut(kind: 'morning' | 'afternoon' | 'holiday' | 'leave') {
        if (kind === 'morning') {
            setClosed(false);
            setCustom(true);
            setOpens('13:00');
            setCloses('17:00');
            if (!reason) setReason(t('Matinée fermée', 'Morning closed'));
        } else if (kind === 'afternoon') {
            setClosed(false);
            setCustom(true);
            setOpens('08:00');
            setCloses('12:00');
            if (!reason) setReason(t('Après-midi fermé', 'Afternoon closed'));
        } else {
            setClosed(true);
            setReason(kind === 'holiday' ? t('Jour férié', 'Public holiday') : t('Congé', 'Leave'));
        }
    }

    return (
        <Dialog open onOpenChange={(o) => (o ? null : onClose())}>
            <DialogContent className="max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{formatDate(date)}</DialogTitle>
                </DialogHeader>
                <div className="grid gap-4">
                    <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" onClick={() => applyShortcut('morning')}>
                            {t('Fermer la matinée', 'Close the morning')}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => applyShortcut('afternoon')}>
                            {t("Fermer l'après-midi", 'Close the afternoon')}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => applyShortcut('holiday')}>
                            {t('Jour férié', 'Public holiday')}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => applyShortcut('leave')}>
                            {t('Congé', 'Leave')}
                        </Button>
                    </div>

                    <div className="flex items-center justify-between rounded-lg border border-border p-3">
                        <Label htmlFor="day-closed">{t('Fermer cette journée', 'Close this day')}</Label>
                        <Switch id="day-closed" checked={closed} onCheckedChange={setClosed} />
                    </div>
                    {!closed ? (
                        <div className="grid gap-3 rounded-lg border border-border p-3">
                            <div className="flex items-center justify-between">
                                <Label htmlFor="day-custom">{t('Horaires exceptionnels', 'Exceptional hours')}</Label>
                                <Switch id="day-custom" checked={custom} onCheckedChange={setCustom} />
                            </div>
                            {custom ? (
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="day-open">{t('Ouverture', 'Opens')}</Label>
                                        <Input
                                            id="day-open"
                                            type="time"
                                            value={opens}
                                            onChange={(e) => setOpens(e.target.value)}
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="day-close">{t('Fermeture', 'Closes')}</Label>
                                        <Input
                                            id="day-close"
                                            type="time"
                                            value={closes}
                                            onChange={(e) => setCloses(e.target.value)}
                                        />
                                    </div>
                                </div>
                            ) : (
                                <p className="text-xs text-muted-foreground">
                                    {t(
                                        "Les horaires habituels de la semaine s'appliquent.",
                                        'The usual weekly hours apply.',
                                    )}
                                </p>
                            )}
                        </div>
                    ) : null}

                    <div className="grid gap-2 rounded-lg border border-border p-3">
                        <p className="text-sm font-medium text-foreground">
                            {t('Créneaux de la journée', 'Slots for the day')}
                        </p>
                        {slotsLoading ? (
                            <p className="text-xs text-muted-foreground">{t('Chargement...', 'Loading...')}</p>
                        ) : slots.length === 0 ? (
                            <p className="text-xs text-muted-foreground">
                                {t('Aucun créneau — journée fermée.', 'No slot — day closed.')}
                            </p>
                        ) : (
                            <div className="flex flex-wrap gap-1.5">
                                {slots.map((s) => (
                                    <span
                                        key={s.slot_time}
                                        className={`rounded-md border px-2 py-1 text-xs ${
                                            s.remaining > 0
                                                ? 'border-border bg-card text-foreground'
                                                : 'border-destructive/40 bg-destructive/10 text-muted-foreground'
                                        }`}
                                    >
                                        {slotHHMM(s.slot_time)} ·{' '}
                                        {s.remaining > 0
                                            ? `${s.remaining} ${t('libre(s)', 'free')}`
                                            : t('complet', 'full')}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    {booked > 0 ? (
                        <div className="grid gap-1.5 rounded-lg border border-border p-3">
                            <p className="text-sm font-medium text-foreground">
                                {booked} {t('rendez-vous prévus', 'appointments booked')}
                            </p>
                            <ul className="grid gap-1 text-xs text-muted-foreground">
                                {appointments.slice(0, 6).map((a) => (
                                    <li key={a.id}>
                                        {shortTime(a.time)} — {a.label}
                                    </li>
                                ))}
                            </ul>
                            {booked > 6 ? <p className="text-xs text-muted-foreground">+{booked - 6}…</p> : null}
                        </div>
                    ) : null}

                    <div className="grid gap-1.5">
                        <Label htmlFor="day-reason">{t('Motif', 'Reason')}</Label>
                        <Input
                            id="day-reason"
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder={t('Congés, jour férié...', 'Holiday, day off...')}
                        />
                    </div>
                    {closed && booked > 0 ? (
                        <div className="grid gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-2 text-xs text-foreground">
                            <p>
                                {t('Attention :', 'Warning:')} {booked}{' '}
                                {t('rendez-vous déjà prévus ce jour-là.', 'appointments already booked that day.')}
                            </p>
                            <Button asChild size="sm" variant="outline" className="w-fit">
                                <Link href="/agenda" onClick={onClose}>
                                    {t("Ouvrir l'agenda pour les replanifier", 'Open the agenda to reschedule')}
                                </Link>
                            </Button>
                        </div>
                    ) : null}
                </div>
                <DialogFooter className="gap-2">
                    {exception ? (
                        <Button variant="ghost" onClick={onReset}>
                            {t('Rétablir les horaires habituels', 'Restore usual hours')}
                        </Button>
                    ) : null}
                    <Button variant="outline" onClick={onClose}>
                        {t('Annuler', 'Cancel')}
                    </Button>
                    <Button
                        onClick={() =>
                            onSave({
                                date,
                                is_closed: closed,
                                opens_at: !closed && custom ? opens : null,
                                closes_at: !closed && custom ? closes : null,
                                reason: reason.trim() || null,
                            })
                        }
                    >
                        {t('Enregistrer', 'Save')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function BlockDialog({
    open,
    onOpenChange,
    onSubmit,
}: {
    open: boolean;
    onOpenChange: (o: boolean) => void;
    onSubmit: (v: { from: string; to: string; reason: string }) => void;
}) {
    const { t } = useI18n();
    const [from, setFrom] = useState(todayISO());
    const [to, setTo] = useState(todayISO());
    const [reason, setReason] = useState('');

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('Bloquer une période', 'Block a period')}</DialogTitle>
                </DialogHeader>
                <div className="grid gap-3">
                    <div className="grid grid-cols-2 gap-3">
                        <div className="grid gap-1.5">
                            <Label htmlFor="blk-from">{t('Du', 'From')}</Label>
                            <Input id="blk-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="blk-to">{t('Au', 'To')}</Label>
                            <Input id="blk-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                        </div>
                    </div>
                    <div className="grid gap-1.5">
                        <Label htmlFor="blk-reason">{t('Motif', 'Reason')}</Label>
                        <Input
                            id="blk-reason"
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder={t('Congés annuels', 'Annual leave')}
                        />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>
                        {t('Annuler', 'Cancel')}
                    </Button>
                    <Button onClick={() => onSubmit({ from, to, reason })}>{t('Bloquer', 'Block')}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
