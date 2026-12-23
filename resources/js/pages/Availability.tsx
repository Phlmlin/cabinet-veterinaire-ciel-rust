import { useMemo, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { AppShell, EmptyState } from '@/components/app/AppShell';
import { MonthSchedule } from '@/components/app/MonthSchedule';
import { useI18n } from '@/lib/i18n';
import {
    WEEKDAYS,
    slotHHMM,
    slotCount,
    hasSlotRemainder,
    rangesOverlap,
    groupExceptions,
    type ExceptionLike,
} from '@/lib/availability';
import { formatDate, todayISO } from '@/lib/format';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { FormDrawer } from '@/components/app/FormDrawer';
import type { AgendaAppointment } from '@/lib/agenda-view';
import type { OpeningHour, SharedPageProps } from '@/types';

type Props = SharedPageProps & {
    openingHours: OpeningHour[];
    exceptions: ExceptionLike[];
    appointments?: AgendaAppointment[];
};

export default function AvailabilityPage() {
    const { t } = useI18n();
    const { props } = usePage<Props>();
    const today = todayISO();
    const hours = props.openingHours ?? [];
    const exceptions = props.exceptions ?? [];

    const [editing, setEditing] = useState<Partial<OpeningHour> | null>(null);
    const [copyFrom, setCopyFrom] = useState<number | null>(null);
    const [editingException, setEditingException] = useState<ExceptionLike | null>(null);
    const [showPast, setShowPast] = useState(false);
    const [saving, setSaving] = useState(false);

    const byWeekday = useMemo(() => {
        const map = new Map<number, OpeningHour[]>();
        for (const [wd] of WEEKDAYS) map.set(wd, []);
        for (const h of hours) map.get(h.weekday)?.push(h);
        return map;
    }, [hours]);

    const upcoming = useMemo(() => groupExceptions(exceptions.filter((e) => e.date >= today)), [exceptions, today]);
    const past = useMemo(
        () => groupExceptions(exceptions.filter((e) => e.date < today)).reverse(),
        [exceptions, today],
    );

    const saveSegment = (seg: Partial<OpeningHour>) => {
        const payload = {
            weekday: Number(seg.weekday),
            is_open: seg.is_open ?? true,
            opens_at: seg.opens_at ? slotHHMM(seg.opens_at) : '08:00',
            closes_at: seg.closes_at ? slotHHMM(seg.closes_at) : '12:00',
            slot_minutes: Number(seg.slot_minutes ?? 30),
            capacity: Number(seg.capacity ?? 1),
        };
        if (payload.closes_at <= payload.opens_at) {
            toast.error(t("L'heure de fermeture doit suivre l'ouverture.", 'Closing time must be after opening.'));
            return;
        }
        const siblings = (byWeekday.get(payload.weekday) ?? []).filter((s) => s.id !== seg.id);
        if (siblings.some((s) => rangesOverlap(payload, s))) {
            toast.error(
                t(
                    'Cette plage en chevauche une autre le même jour.',
                    'This range overlaps another one on the same day.',
                ),
            );
            return;
        }
        setSaving(true);
        const onSuccess = () => {
            setEditing(null);
            if (hasSlotRemainder(payload.opens_at, payload.closes_at, payload.slot_minutes)) {
                toast.warning(
                    t(
                        "La plage n'est pas un multiple exact de la durée d'un créneau : la fin est tronquée.",
                        'The range is not an exact multiple of the slot length: the end is truncated.',
                    ),
                );
            }
        };
        const opts = {
            preserveScroll: true,
            onSuccess,
            onError: (errs: Record<string, string>) =>
                toast.error(Object.values(errs)[0] || t('Erreur de validation.', 'Validation error.')),
            onFinish: () => setSaving(false),
        };
        if (seg.id) router.patch(`/disponibilites/hours/${seg.id}`, payload, opts);
        else router.post('/disponibilites/hours', payload, opts);
    };

    const toggleDay = (weekday: number, isOpen: boolean) => {
        router.post(
            `/disponibilites/days/${weekday}/toggle`,
            { is_open: isOpen },
            {
                preserveScroll: true,
                onError: (errs) =>
                    toast.error(Object.values(errs)[0] || t('Opération impossible.', 'Operation failed.')),
            },
        );
    };

    const removeHour = (id: string) => {
        router.delete(`/disponibilites/hours/${id}`, { preserveScroll: true });
    };

    const copyDay = (from: number, targets: number[]) => {
        if (targets.length === 0) {
            toast.error(t('Choisissez au moins un jour de destination.', 'Pick at least one target day.'));
            return;
        }
        setSaving(true);
        router.post(
            `/disponibilites/days/${from}/copy`,
            { targets },
            {
                preserveScroll: true,
                onSuccess: () => setCopyFrom(null),
                onError: (errs) => toast.error(Object.values(errs)[0] || t('Copie impossible.', 'Copy failed.')),
                onFinish: () => setSaving(false),
            },
        );
    };

    const saveException = (row: ExceptionLike) => {
        setSaving(true);
        router.patch(
            `/disponibilites/exceptions/${row.id}`,
            {
                is_closed: row.is_closed,
                opens_at: row.is_closed ? null : row.opens_at ? slotHHMM(row.opens_at) : null,
                closes_at: row.is_closed ? null : row.closes_at ? slotHHMM(row.closes_at) : null,
                reason: row.reason?.trim() || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => setEditingException(null),
                onError: (errs) => toast.error(Object.values(errs)[0] || t('Erreur de mise à jour.', 'Update failed.')),
                onFinish: () => setSaving(false),
            },
        );
    };

    const removeExceptions = (ids: string[]) => {
        router.delete('/disponibilites/exceptions', {
            data: { ids },
            preserveScroll: true,
        });
    };

    function renderExceptions(groups: ReturnType<typeof groupExceptions>) {
        return (
            <div className="overflow-x-auto rounded-[var(--panel-radius)] border border-border">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>{t('Période', 'Period')}</TableHead>
                            <TableHead>{t('État', 'State')}</TableHead>
                            <TableHead>{t('Horaires', 'Hours')}</TableHead>
                            <TableHead>{t('Motif', 'Reason')}</TableHead>
                            <TableHead className="w-24" />
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {groups.map((g) => (
                            <TableRow key={g.key}>
                                <TableCell>
                                    {g.from === g.to
                                        ? formatDate(g.from)
                                        : `${formatDate(g.from)} → ${formatDate(g.to)}`}
                                    {g.items.length > 1 ? (
                                        <span className="ml-2 text-xs text-muted-foreground">
                                            ({g.items.length} {t('jours', 'days')})
                                        </span>
                                    ) : null}
                                </TableCell>
                                <TableCell>
                                    {g.is_closed ? (
                                        <Badge variant="outline">{t('Fermé', 'Closed')}</Badge>
                                    ) : (
                                        <Badge variant="secondary">{t('Ouvert', 'Open')}</Badge>
                                    )}
                                </TableCell>
                                <TableCell>
                                    {g.opens_at && g.closes_at
                                        ? `${slotHHMM(g.opens_at)} – ${slotHHMM(g.closes_at)}`
                                        : '—'}
                                </TableCell>
                                <TableCell className="text-sm text-muted-foreground">{g.reason ?? '—'}</TableCell>
                                <TableCell className="flex gap-1">
                                    {g.items.length === 1 ? (
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => setEditingException(g.items[0]!)}
                                        >
                                            {t('Modifier', 'Edit')}
                                        </Button>
                                    ) : null}
                                    <Button
                                        size="icon"
                                        variant="ghost"
                                        onClick={() => removeExceptions(g.items.map((i) => i.id))}
                                        aria-label={t('Supprimer', 'Delete')}
                                    >
                                        <Trash2 className="size-4 text-destructive" />
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
        );
    }

    return (
        <AppShell
            eyebrow={t('Accueil / Agenda', 'Home / Schedule')}
            title={t('Disponibilités', 'Availability')}
            description={t(
                'Horaires ouverts aux rendez-vous, congés et jours fériés',
                'Hours open to appointments, leave and public holidays',
            )}
        >
            <Head title={t('Disponibilités — Cabinet Vétérinaire CIEL', 'Availability — Cabinet Vétérinaire CIEL')} />
            <div className="grid gap-6">
                <MonthSchedule appointments={props.appointments ?? []} exceptions={exceptions} />

                <Card>
                    <CardHeader className="flex flex-row items-center justify-between">
                        <CardTitle className="text-base">
                            {t('Horaires récurrents de la semaine', 'Recurring weekly hours')}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3">
                        {WEEKDAYS.map(([wd, fr, en]) => {
                            const segs = byWeekday.get(wd) ?? [];
                            const open = segs.some((s) => s.is_open);
                            const total = segs
                                .filter((s) => s.is_open)
                                .reduce(
                                    (n, s) => n + slotCount(s.opens_at, s.closes_at, s.slot_minutes) * s.capacity,
                                    0,
                                );
                            return (
                                <div key={wd} className="rounded-lg border border-border p-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-3">
                                            <p className="font-medium text-foreground">{t(fr, en)}</p>
                                            <div className="flex items-center gap-2">
                                                <Switch
                                                    checked={open}
                                                    disabled={segs.length === 0}
                                                    onCheckedChange={(v) => toggleDay(wd, v)}
                                                    aria-label={t('Ouvert', 'Open')}
                                                />
                                                <span className="text-xs text-muted-foreground">
                                                    {open ? t('Ouvert', 'Open') : t('Fermé', 'Closed')}
                                                </span>
                                            </div>
                                            <Badge variant="secondary" className="text-[11px]">
                                                {total} {t('créneaux/jour', 'slots/day')}
                                            </Badge>
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            {segs.length > 0 ? (
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="gap-1"
                                                    onClick={() => setCopyFrom(wd)}
                                                >
                                                    <Copy className="size-4" />{' '}
                                                    {t("Copier sur d'autres jours", 'Copy to other days')}
                                                </Button>
                                            ) : null}
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                className="gap-1"
                                                onClick={() => setEditing({ weekday: wd, is_open: true })}
                                            >
                                                <Plus className="size-4" /> {t('Ajouter une plage', 'Add a range')}
                                            </Button>
                                        </div>
                                    </div>
                                    {segs.length === 0 ? (
                                        <p className="mt-2 text-sm text-muted-foreground">
                                            {t('Aucune plage définie.', 'No range defined.')}
                                        </p>
                                    ) : (
                                        <div className="mt-2 flex flex-wrap gap-2">
                                            {segs.map((s) => (
                                                <span
                                                    key={s.id}
                                                    className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${
                                                        s.is_open
                                                            ? 'border-border bg-muted/40'
                                                            : 'border-dashed border-border opacity-60'
                                                    }`}
                                                >
                                                    <button
                                                        type="button"
                                                        className="font-medium text-primary underline-offset-2 hover:underline cursor-pointer"
                                                        onClick={() => setEditing(s)}
                                                    >
                                                        {slotHHMM(s.opens_at)} – {slotHHMM(s.closes_at)}
                                                    </button>
                                                    <span className="text-muted-foreground">
                                                        {s.slot_minutes} min · {s.capacity} {t('place(s)', 'seat(s)')} ·{' '}
                                                        {slotCount(s.opens_at, s.closes_at, s.slot_minutes)}{' '}
                                                        {t('créneaux', 'slots')}
                                                    </span>
                                                    {hasSlotRemainder(s.opens_at, s.closes_at, s.slot_minutes) ? (
                                                        <Badge variant="outline" className="text-[10px]">
                                                            {t('fin tronquée', 'truncated end')}
                                                        </Badge>
                                                    ) : null}
                                                    <button
                                                        type="button"
                                                        onClick={() => removeHour(s.id)}
                                                        aria-label={t('Supprimer', 'Delete')}
                                                        className="cursor-pointer"
                                                    >
                                                        <Trash2 className="size-3.5 text-destructive" />
                                                    </button>
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="flex flex-row items-center justify-between">
                        <CardTitle className="text-base">{t('Exceptions à venir', 'Upcoming exceptions')}</CardTitle>
                        {past.length > 0 ? (
                            <Button size="sm" variant="ghost" onClick={() => setShowPast((v) => !v)}>
                                {showPast
                                    ? t('Masquer les passées', 'Hide past ones')
                                    : `${t('Voir les passées', 'Show past ones')} (${past.length})`}
                            </Button>
                        ) : null}
                    </CardHeader>
                    <CardContent className="grid gap-4">
                        {upcoming.length === 0 ? (
                            <EmptyState title={t('Aucune exception à venir', 'No upcoming exception')} />
                        ) : (
                            renderExceptions(upcoming)
                        )}
                        {showPast && past.length > 0 ? (
                            <div className="grid gap-2">
                                <p className="text-sm font-medium text-muted-foreground">
                                    {t('Exceptions passées', 'Past exceptions')}
                                </p>
                                <div className="opacity-70">{renderExceptions(past)}</div>
                            </div>
                        ) : null}
                    </CardContent>
                </Card>
            </div>

            <FormDrawer
                open={editing !== null}
                onOpenChange={(o) => (o ? null : setEditing(null))}
                title={t('Plage horaire', 'Time range')}
                description={t(
                    'Définit les horaires d’ouverture, la durée d’un créneau et la capacité simultanée.',
                    'Configure opening hours, slot length and capacity.',
                )}
                sectionTitle={t('Paramètres de la plage', 'Schedule slot settings')}
            >
                {editing ? (
                    <div className="grid gap-3">
                        <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-1.5">
                                <Label htmlFor="oh-open">{t('Ouverture', 'Opens')}</Label>
                                <Input
                                    id="oh-open"
                                    type="time"
                                    value={editing.opens_at ? slotHHMM(editing.opens_at) : '08:00'}
                                    onChange={(e) => setEditing((s) => ({ ...s!, opens_at: e.target.value }))}
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="oh-close">{t('Fermeture', 'Closes')}</Label>
                                <Input
                                    id="oh-close"
                                    type="time"
                                    value={editing.closes_at ? slotHHMM(editing.closes_at) : '12:00'}
                                    onChange={(e) => setEditing((s) => ({ ...s!, closes_at: e.target.value }))}
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="oh-slot">{t("Durée d'un créneau (min)", 'Slot length (min)')}</Label>
                                <Input
                                    id="oh-slot"
                                    type="number"
                                    min={5}
                                    max={240}
                                    value={editing.slot_minutes ?? 30}
                                    onChange={(e) =>
                                        setEditing((s) => ({ ...s!, slot_minutes: Number(e.target.value) }))
                                    }
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="oh-cap">
                                    {t('Rendez-vous simultanés', 'Simultaneous appointments')}
                                </Label>
                                <Input
                                    id="oh-cap"
                                    type="number"
                                    min={1}
                                    max={20}
                                    value={editing.capacity ?? 1}
                                    onChange={(e) => setEditing((s) => ({ ...s!, capacity: Number(e.target.value) }))}
                                />
                            </div>
                        </div>
                        <p className="text-xs text-muted-foreground">
                            {t('Génère', 'Generates')}{' '}
                            {slotCount(
                                editing.opens_at ?? '08:00',
                                editing.closes_at ?? '12:00',
                                Number(editing.slot_minutes ?? 30),
                            )}{' '}
                            {t('créneaux.', 'slots.')}
                        </p>
                        <div className="flex items-center justify-between rounded-lg border border-border p-3">
                            <Label htmlFor="oh-active">{t('Plage active', 'Range active')}</Label>
                            <Switch
                                id="oh-active"
                                checked={editing.is_open ?? true}
                                onCheckedChange={(v) => setEditing((s) => ({ ...s!, is_open: v }))}
                            />
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <Button variant="outline" onClick={() => setEditing(null)}>
                                {t('Annuler', 'Cancel')}
                            </Button>
                            <Button onClick={() => editing && saveSegment(editing)} disabled={saving}>
                                {t('Enregistrer', 'Save')}
                            </Button>
                        </div>
                    </div>
                ) : null}
            </FormDrawer>

            <CopyDialog
                from={copyFrom}
                onClose={() => setCopyFrom(null)}
                pending={saving}
                onSubmit={(targets) => copyFrom !== null && copyDay(copyFrom, targets)}
            />

            <FormDrawer
                open={editingException !== null}
                onOpenChange={(o) => (o ? null : setEditingException(null))}
                title={editingException ? formatDate(editingException.date) : t('Exception', 'Exception')}
                description={t(
                    'Fermeture exceptionnelle ou horaires spéciaux pour cette date.',
                    'Override hours or mark date closed.',
                )}
                sectionTitle={t('Exception calendrier', 'Date exception')}
            >
                {editingException ? (
                    <div className="grid gap-3">
                        <div className="flex items-center justify-between rounded-lg border border-border p-3">
                            <Label htmlFor="ex-closed">{t('Journée fermée', 'Day closed')}</Label>
                            <Switch
                                id="ex-closed"
                                checked={editingException.is_closed}
                                onCheckedChange={(v) => setEditingException({ ...editingException, is_closed: v })}
                            />
                        </div>
                        {!editingException.is_closed ? (
                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="ex-open">{t('Ouverture', 'Opens')}</Label>
                                    <Input
                                        id="ex-open"
                                        type="time"
                                        value={
                                            editingException.opens_at ? slotHHMM(editingException.opens_at) : '08:00'
                                        }
                                        onChange={(e) =>
                                            setEditingException({ ...editingException, opens_at: e.target.value })
                                        }
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="ex-close">{t('Fermeture', 'Closes')}</Label>
                                    <Input
                                        id="ex-close"
                                        type="time"
                                        value={
                                            editingException.closes_at ? slotHHMM(editingException.closes_at) : '12:00'
                                        }
                                        onChange={(e) =>
                                            setEditingException({ ...editingException, closes_at: e.target.value })
                                        }
                                    />
                                </div>
                            </div>
                        ) : null}
                        <div className="grid gap-1.5">
                            <Label htmlFor="ex-reason">{t('Motif', 'Reason')}</Label>
                            <Input
                                id="ex-reason"
                                value={editingException.reason ?? ''}
                                onChange={(e) => setEditingException({ ...editingException, reason: e.target.value })}
                            />
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <Button variant="outline" onClick={() => setEditingException(null)}>
                                {t('Annuler', 'Cancel')}
                            </Button>
                            <Button
                                onClick={() => editingException && saveException(editingException)}
                                disabled={saving}
                            >
                                {t('Enregistrer', 'Save')}
                            </Button>
                        </div>
                    </div>
                ) : null}
            </FormDrawer>
        </AppShell>
    );
}

function CopyDialog({
    from,
    onClose,
    onSubmit,
    pending,
}: {
    from: number | null;
    onClose: () => void;
    onSubmit: (targets: number[]) => void;
    pending: boolean;
}) {
    const { t } = useI18n();
    const [targets, setTargets] = useState<number[]>([]);

    return (
        <FormDrawer
            open={from !== null}
            onOpenChange={(o) => {
                if (!o) {
                    setTargets([]);
                    onClose();
                }
            }}
            title={t('Copier les horaires', 'Copy hours')}
            description={t(
                'Les plages du jour choisi remplaceront celles des jours cochés.',
                "The selected day's ranges will replace those of the checked days.",
            )}
            sectionTitle={t('Jours cibles', 'Target days')}
            sectionIcon={<Copy className="size-4" />}
        >
            <div className="grid gap-2">
                {WEEKDAYS.filter(([wd]) => wd !== from).map(([wd, fr, en]) => (
                    <Label
                        key={wd}
                        className="flex cursor-pointer items-center justify-between rounded-[var(--control-radius)] border border-border p-2.5 text-sm font-normal"
                    >
                        {t(fr, en)}
                        <Switch
                            checked={targets.includes(wd)}
                            onCheckedChange={(v) =>
                                setTargets((prev) => (v ? [...prev, wd] : prev.filter((x) => x !== wd)))
                            }
                        />
                    </Label>
                ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
                <Button
                    variant="outline"
                    onClick={() => {
                        setTargets([]);
                        onClose();
                    }}
                >
                    {t('Annuler', 'Cancel')}
                </Button>
                <Button
                    disabled={pending}
                    onClick={() => {
                        onSubmit(targets);
                        setTargets([]);
                    }}
                >
                    {t('Copier', 'Copy')}
                </Button>
            </div>
        </FormDrawer>
    );
}
