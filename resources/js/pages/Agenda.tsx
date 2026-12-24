import { useEffect, useMemo, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import {
    Check,
    Siren,
    Plus,
    Inbox,
    PawPrint,
    Users,
    AlertTriangle,
    Calendar,
    CalendarDays,
    CalendarRange,
    ChevronLeft,
    ChevronRight,
    List as ListIcon,
} from 'lucide-react';
import { AppShell, EmptyState } from '@/components/app/AppShell';
import { MonthSchedule } from '@/components/app/MonthSchedule';
import { DaySchedule, WeekSchedule } from '@/components/app/AgendaViews';
import { dayLongLabel, mondayOf, weekRangeLabel, type AgendaAppointment } from '@/lib/agenda-view';
import { COMMON_VACCINES } from '@/lib/vaccines';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';
import { addDaysISO, defaultStaffSlot, isPastSlot, shortTime, todayISO, formatDate } from '@/lib/format';
import { statusLabel, APPOINTMENT_STATUSES } from '@/lib/status';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { FormDrawer, FormDrawerSection, FormSegmentedTabs } from '@/components/app/FormDrawer';
import type { OpeningHour, ScheduleException, SharedPageProps } from '@/types';

type RawAppointment = {
    id: string;
    client_id: string | null;
    animal_id: string | null;
    representation_name: string;
    contact_name: string | null;
    contact_phone: string | null;
    quartier: string | null;
    animal_name: string | null;
    species: string | null;
    reason: string | null;
    scheduled_date: string;
    scheduled_time: string;
    is_emergency: boolean;
    status: string;
    assigned_to: string | null;
    source: string;
    notes: string | null;
    cancellation_reason?: string | null;
    created_at: string;
    client_full_name: string | null;
    client_phone: string | null;
    client_created_at: string | null;
    linked_animal_name: string | null;
    linked_animal_species: string | null;
    assignee_name: string | null;
};

type AgendaClient = {
    id: string;
    full_name: string;
    phone: string;
    quartier?: string | null;
};

type AgendaAnimal = {
    id: string;
    client_id: string;
    name: string;
    species: string;
};

type AgendaProps = SharedPageProps & {
    appointments: RawAppointment[];
    staffProfiles: Array<{ id: string; full_name: string }>;
    openingHours: OpeningHour[];
    scheduleExceptions: ScheduleException[];
    clients: AgendaClient[];
    animals?: AgendaAnimal[];
    prefill?: {
        client_id?: string | null;
        animal_id?: string | null;
        reason?: string;
        nouveau?: string;
    };
};

type View = 'liste' | 'jour' | 'semaine' | 'mois';

function isFreshClient(a: RawAppointment): boolean {
    if (!a.client_created_at) return false;
    return Math.abs(new Date(a.client_created_at).getTime() - new Date(a.created_at).getTime()) < 60_000;
}

export default function AgendaPage() {
    const { t } = useI18n();
    const { props } = usePage<AgendaProps>();
    const today = todayISO();
    const [view, setView] = useState<View>('jour');
    const [day, setDay] = useState(today);
    const [status, setStatus] = useState<string>('tous');
    const [assignee, setAssignee] = useState<string>('tous');
    const [onlyEmergency, setOnlyEmergency] = useState(false);

    const appointments = props.appointments ?? [];
    const staff = props.staffProfiles ?? [];
    const opening = props.openingHours ?? [];
    const exceptions = props.scheduleExceptions ?? [];
    const weekStart = useMemo(() => mondayOf(day), [day]);

    const normalizedForGrid: AgendaAppointment[] = useMemo(
        () =>
            appointments.map((a) => ({
                id: a.id,
                scheduled_date: a.scheduled_date,
                scheduled_time: a.scheduled_time,
                status: a.status,
                is_emergency: a.is_emergency,
                animal_name: a.linked_animal_name ?? a.animal_name,
                contact_name: a.client_full_name ?? a.contact_name,
                contact_phone: a.client_phone ?? a.contact_phone,
                reason: a.reason,
                species: a.linked_animal_species ?? a.species,
                client_id: a.client_id,
                animal_id: a.animal_id,
                assigned_to: a.assigned_to,
                animals: a.linked_animal_name ? { name: a.linked_animal_name, species: a.linked_animal_species } : null,
                clients: a.client_full_name ? { full_name: a.client_full_name } : null,
            })),
        [appointments],
    );

    const base = useMemo(() => {
        let rows = appointments.filter((a) => !(a.source === 'site' && a.status === 'a_confirmer'));
        if (status !== 'tous') rows = rows.filter((a) => a.status === status);
        if (assignee !== 'tous') rows = rows.filter((a) => a.assigned_to === assignee);
        if (onlyEmergency) rows = rows.filter((a) => a.is_emergency);
        return [...rows].sort((a, b) => {
            if (a.is_emergency !== b.is_emergency) return a.is_emergency ? -1 : 1;
            return `${a.scheduled_date}${a.scheduled_time}`.localeCompare(`${b.scheduled_date}${b.scheduled_time}`);
        });
    }, [appointments, status, assignee, onlyEmergency]);

    const filtered = useMemo(() => {
        if (view === 'jour') return base.filter((a) => a.scheduled_date === day);
        if (view === 'semaine') {
            const end = addDaysISO(weekStart, 6);
            return base.filter((a) => a.scheduled_date >= weekStart && a.scheduled_date <= end);
        }
        return base;
    }, [base, view, day, weekStart]);

    const filteredGrid: AgendaAppointment[] = useMemo(() => {
        const ids = new Set(filtered.map((f) => f.id));
        return normalizedForGrid.filter((n) => ids.has(n.id));
    }, [filtered, normalizedForGrid]);

    const isCalendarView = view === 'jour' || view === 'semaine';
    const shiftPeriod = (delta: number) =>
        setDay((current) => addDaysISO(current, view === 'semaine' ? delta * 7 : delta));

    const siteRequests = appointments.filter((a) => a.source === 'site' && a.status === 'a_confirmer');

    const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
    const [cancelReason, setCancelReason] = useState('');
    const [cancelling, setCancelling] = useState(false);

    const updateStatus = (id: string, next: string) => {
        if (next === 'annule') {
            setCancelReason('');
            setCancelTargetId(id);
            return;
        }
        router.patch(
            `/agenda/${id}`,
            { status: next },
            {
                preserveScroll: true,
                onError: (errs) =>
                    toast.error(Object.values(errs)[0] || t('Mise à jour impossible.', 'Update failed.')),
            },
        );
    };

    const submitCancel = () => {
        if (!cancelTargetId) return;
        setCancelling(true);
        router.patch(
            `/agenda/${cancelTargetId}`,
            { status: 'annule', cancellation_reason: cancelReason.trim() || null },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setCancelTargetId(null);
                    setCancelReason('');
                },
                onError: (errs) =>
                    toast.error(Object.values(errs)[0] || t('Annulation impossible.', 'Cancellation failed.')),
                onFinish: () => setCancelling(false),
            },
        );
    };

    const assign = (id: string, to: string | null) => {
        router.patch(
            `/agenda/${id}`,
            {
                assigned_to: to,
                clear_assignee: to === null,
            },
            {
                preserveScroll: true,
                onError: (errs) =>
                    toast.error(Object.values(errs)[0] || t('Assignation impossible.', 'Assignment failed.')),
            },
        );
    };

    return (
        <AppShell
            eyebrow={t('Accueil / Agenda', 'Home / Schedule')}
            title={t('Agenda', 'Schedule')}
            description={t(
                'Rendez-vous, urgences et demandes reçues du site',
                'Appointments, emergencies and website requests',
            )}
            actions={
                <NewAppointmentDialog
                    clients={props.clients ?? []}
                    animals={props.animals ?? []}
                    prefill={props.prefill}
                />
            }
        >
            <Head title={t('Agenda — Cabinet Vétérinaire CIEL', 'Schedule — Cabinet Vétérinaire CIEL')} />
            <Card className="mb-6 border-warning/40">
                <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-base">
                        <Inbox className="size-4 text-warning" />
                        {t('Demandes reçues du site', 'Requests from the website')}
                        <Badge variant="outline">{siteRequests.length}</Badge>
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    {siteRequests.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            {t('Aucune demande en attente.', 'No pending request.')}
                        </p>
                    ) : (
                        <ul className="divide-y divide-border">
                            {siteRequests.map((a) => (
                                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                                    <div>
                                        <p className="flex items-center gap-2 font-medium text-foreground">
                                            {a.is_emergency ? (
                                                <Badge variant="destructive" className="gap-1">
                                                    <Siren className="size-3" /> {t('URGENCE', 'EMERGENCY')}
                                                </Badge>
                                            ) : null}
                                            {a.contact_name} — {a.animal_name} ({a.species})
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            <span className="font-mono tabular-nums">{a.contact_phone}</span> ·{' '}
                                            {a.quartier ?? '—'} ·{' '}
                                            <span className="font-mono tabular-nums">
                                                {formatDate(a.scheduled_date)} {shortTime(a.scheduled_time)}
                                            </span>{' '}
                                            · {a.reason}
                                        </p>
                                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                                            {a.client_id ? (
                                                <>
                                                    <Badge variant={isFreshClient(a) ? 'default' : 'secondary'}>
                                                        {isFreshClient(a)
                                                            ? t('Nouveau client', 'New client')
                                                            : t('Client connu', 'Existing client')}
                                                    </Badge>
                                                    <Link
                                                        href={`/clients/${a.client_id}`}
                                                        className="text-primary hover:underline"
                                                    >
                                                        {a.client_full_name ?? t('Fiche client', 'Client record')}
                                                    </Link>
                                                    {a.animal_id ? (
                                                        <>
                                                            <span className="text-muted-foreground">·</span>
                                                            <Link
                                                                href={`/animaux/${a.animal_id}`}
                                                                className="text-primary hover:underline"
                                                            >
                                                                {a.linked_animal_name ??
                                                                    t('Fiche animal', 'Animal record')}
                                                            </Link>
                                                        </>
                                                    ) : null}
                                                </>
                                            ) : (
                                                <Badge variant="outline">{t('Non rattaché', 'Not linked')}</Badge>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button size="sm" onClick={() => updateStatus(a.id, 'confirme')}>
                                            {t('Confirmer', 'Confirm')}
                                        </Button>
                                        <AttachRequestDialog appointment={a} clients={props.clients ?? []} />
                                        <Button variant="ghost" size="sm" onClick={() => updateStatus(a.id, 'annule')}>
                                            {t('Refuser', 'Decline')}
                                        </Button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </CardContent>
            </Card>

            <Card className="mb-6">
                <CardContent className="grid gap-3 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div
                            role="tablist"
                            aria-label={t("Affichage de l'agenda", 'Schedule view')}
                            className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-muted/40 p-1"
                        >
                            {(
                                [
                                    { value: 'jour', label: t('Jour', 'Day'), icon: CalendarDays },
                                    { value: 'semaine', label: t('Semaine', 'Week'), icon: CalendarRange },
                                    { value: 'mois', label: t('Mois', 'Month'), icon: Calendar },
                                    { value: 'liste', label: t('Liste', 'List'), icon: ListIcon },
                                ] as const
                            ).map((item) => (
                                <button
                                    key={item.value}
                                    type="button"
                                    role="tab"
                                    aria-selected={view === item.value}
                                    onClick={() => setView(item.value)}
                                    className={cn(
                                        'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer',
                                        view === item.value
                                            ? 'bg-card text-foreground shadow-sm'
                                            : 'text-muted-foreground hover:text-foreground',
                                    )}
                                >
                                    <item.icon className="size-4" />
                                    {item.label}
                                </button>
                            ))}
                        </div>

                        {isCalendarView ? (
                            <div className="flex flex-wrap items-center gap-2">
                                <Button
                                    size="icon"
                                    variant="ghost"
                                    onClick={() => shiftPeriod(-1)}
                                    aria-label={t('Période précédente', 'Previous period')}
                                >
                                    <ChevronLeft className="size-4" />
                                </Button>
                                <span className="min-w-56 text-center text-sm font-semibold capitalize text-foreground">
                                    {view === 'jour'
                                        ? dayLongLabel(day)
                                        : `${t('Semaine du', 'Week of')} ${weekRangeLabel(weekStart)}`}
                                </span>
                                <Button
                                    size="icon"
                                    variant="ghost"
                                    onClick={() => shiftPeriod(1)}
                                    aria-label={t('Période suivante', 'Next period')}
                                >
                                    <ChevronRight className="size-4" />
                                </Button>
                                <Button size="sm" variant="outline" onClick={() => setDay(today)}>
                                    {t("Aujourd'hui", 'Today')}
                                </Button>
                                <Input
                                    type="date"
                                    className="w-40"
                                    value={day}
                                    onChange={(e) => setDay(e.target.value)}
                                    aria-label={t('Aller à une date', 'Go to a date')}
                                />
                            </div>
                        ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Select value={status} onValueChange={setStatus}>
                            <SelectTrigger className="w-40">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="tous">{t('Tous les statuts', 'All statuses')}</SelectItem>
                                {APPOINTMENT_STATUSES.map((s) => (
                                    <SelectItem key={s} value={s}>
                                        {statusLabel(s, t)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Select value={assignee} onValueChange={setAssignee}>
                            <SelectTrigger className="w-44">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="tous">{t("Toute l'équipe", 'Whole team')}</SelectItem>
                                {staff.map((s) => (
                                    <SelectItem key={s.id} value={s.id}>
                                        {s.full_name || t('Sans nom', 'Unnamed')}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Label className="flex cursor-pointer items-center gap-2 rounded-[var(--control-radius)] border border-border px-3 py-2 text-sm font-normal">
                            <Checkbox checked={onlyEmergency} onCheckedChange={(v) => setOnlyEmergency(v === true)} />
                            {t('Urgences uniquement', 'Emergencies only')}
                        </Label>
                        <span className="ml-auto text-xs text-muted-foreground">
                            {filtered.length} {t('rendez-vous affichés', 'appointments shown')}
                        </span>
                    </div>
                </CardContent>
            </Card>

            {view === 'mois' ? (
                <MonthSchedule
                    appointments={normalizedForGrid}
                    exceptions={exceptions}
                    status={status}
                    assignee={assignee}
                    onlyEmergency={onlyEmergency}
                />
            ) : view === 'jour' ? (
                <DaySchedule date={day} appointments={filteredGrid} opening={opening} exceptions={exceptions} />
            ) : view === 'semaine' ? (
                <WeekSchedule
                    start={weekStart}
                    appointments={filteredGrid}
                    opening={opening}
                    exceptions={exceptions}
                    today={today}
                />
            ) : (
                <Card>
                    <CardContent className="pt-6">
                        {filtered.length === 0 ? (
                            <EmptyState
                                title={t('Aucun rendez-vous', 'No appointment')}
                                description={t(
                                    'Ajustez les filtres ou créez un rendez-vous.',
                                    'Adjust the filters or create an appointment.',
                                )}
                            />
                        ) : (
                            <ul className="divide-y divide-border">
                                {filtered.map((a) => (
                                    <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                                        <div className="min-w-0">
                                            <p className="flex flex-wrap items-center gap-2 font-medium text-foreground">
                                                {a.is_emergency ? (
                                                    <Badge variant="destructive" className="gap-1">
                                                        <Siren className="size-3" /> {t('URGENCE', 'EMERGENCY')}
                                                    </Badge>
                                                ) : null}
                                                <span className="font-mono text-sm tabular-nums">
                                                    {formatDate(a.scheduled_date)} · {shortTime(a.scheduled_time)}
                                                </span>{' '}
                                                — {a.linked_animal_name ?? a.animal_name ?? '—'}
                                            </p>
                                            <p className="text-xs text-muted-foreground">
                                                {a.representation_name} · {a.client_full_name ?? a.contact_name ?? '—'}{' '}
                                                · {a.client_phone ?? a.contact_phone ?? '—'} · {a.reason ?? ''}
                                            </p>
                                            {a.status === 'annule' && a.cancellation_reason ? (
                                                <p className="mt-0.5 text-xs text-destructive/90">
                                                    {t('Motif :', 'Reason:')} {a.cancellation_reason}
                                                </p>
                                            ) : null}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <Select
                                                value={a.assigned_to ?? 'none'}
                                                onValueChange={(v) => assign(a.id, v === 'none' ? null : v)}
                                            >
                                                <SelectTrigger className="h-8 w-40 text-xs">
                                                    <SelectValue placeholder={t('Assigner', 'Assign')} />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="none">
                                                        {t('Non assigné', 'Unassigned')}
                                                    </SelectItem>
                                                    {staff.map((s) => (
                                                        <SelectItem key={s.id} value={s.id}>
                                                            {s.full_name || t('Sans nom', 'Unnamed')}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                            <Select value={a.status} onValueChange={(v) => updateStatus(a.id, v)}>
                                                <SelectTrigger className="h-8 w-36 text-xs">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {APPOINTMENT_STATUSES.map((s) => (
                                                        <SelectItem key={s} value={s}>
                                                            {statusLabel(s, t)}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </CardContent>
                </Card>
            )}

            <Dialog open={cancelTargetId !== null} onOpenChange={(o) => !o && setCancelTargetId(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{t('Annuler le rendez-vous', 'Cancel appointment')}</DialogTitle>
                        <DialogDescription>
                            {t(
                                "Indiquez un motif facultatif : il sera visible dans l'espace client et inclus dans l'e-mail envoyé.",
                                'Optional reason: it will appear in the client portal and confirmation email.',
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-1.5 py-2">
                        <Label htmlFor="agenda-cancel-reason">{t("Motif d'annulation", 'Cancellation reason')}</Label>
                        <Textarea
                            id="agenda-cancel-reason"
                            rows={3}
                            maxLength={500}
                            value={cancelReason}
                            onChange={(e) => setCancelReason(e.target.value)}
                            placeholder={t(
                                'Ex. Vétérinaire absent, merci de reprendre rendez-vous demain.',
                                'e.g. Veterinarian unavailable, please rebook tomorrow.',
                            )}
                        />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setCancelTargetId(null)}>
                            {t('Retour', 'Back')}
                        </Button>
                        <Button type="button" variant="destructive" disabled={cancelling} onClick={submitCancel}>
                            {cancelling ? t('Annulation...', 'Cancelling...') : t("Confirmer l'annulation", 'Confirm')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </AppShell>
    );
}

function AttachRequestDialog({ appointment, clients }: { appointment: RawAppointment; clients: AgendaClient[] }) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState(appointment.contact_phone ?? '');
    const [busy, setBusy] = useState(false);

    const matches = useMemo(() => {
        const needle = search.trim().toLowerCase();
        if (needle.length < 2) return clients.slice(0, 8);
        return clients
            .filter((c) => c.full_name.toLowerCase().includes(needle) || c.phone.toLowerCase().includes(needle))
            .slice(0, 10);
    }, [clients, search]);

    const attach = (clientId: string | null) => {
        setBusy(true);
        router.post(
            `/agenda/${appointment.id}/relink`,
            { client_id: clientId },
            {
                preserveScroll: true,
                onSuccess: () => setOpen(false),
                onError: (errs) =>
                    toast.error(Object.values(errs)[0] || t('Rattachement impossible.', 'Relink failed.')),
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <FormDrawer
            open={open}
            onOpenChange={setOpen}
            trigger={
                <Button size="sm" variant="outline">
                    {t('Changer de client', 'Change client')}
                </Button>
            }
            title={t('Changer le client rattaché', 'Change the linked client')}
            description={t(
                'Associe ce rendez-vous à une fiche client existante ou crée un client.',
                'Link this appointment to an existing client or create one.',
            )}
            sectionTitle={t('Sélection client', 'Client selection')}
        >
            <div className="grid gap-3">
                <Input
                    placeholder={t('Rechercher par nom ou téléphone', 'Search by name or phone')}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                />
                <div className="max-h-60 overflow-y-auto rounded-md border border-border">
                    {matches.length === 0 ? (
                        <p className="p-3 text-sm text-muted-foreground">
                            {t('Aucun client trouvé.', 'No client found.')}
                        </p>
                    ) : (
                        matches.map((c) => (
                            <button
                                key={c.id}
                                type="button"
                                onClick={() => attach(c.id)}
                                disabled={busy}
                                className="flex w-full items-center justify-between border-b border-border px-3 py-2 text-left text-sm last:border-0 hover:bg-secondary cursor-pointer"
                            >
                                <span>{c.full_name}</span>
                                <span className="text-xs text-muted-foreground">{c.phone}</span>
                            </button>
                        ))
                    )}
                </div>
                <div className="flex justify-end pt-2">
                    <Button onClick={() => attach(null)} disabled={busy}>
                        {t('Créer une nouvelle fiche client', 'Create a new client record')}
                    </Button>
                </div>
            </div>
        </FormDrawer>
    );
}

function NewAppointmentDialog({
    clients,
    animals,
    prefill,
}: {
    clients: AgendaClient[];
    animals: AgendaAnimal[];
    prefill?: AgendaProps['prefill'];
}) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [clientMode, setClientMode] = useState<'existing' | 'new'>('existing');
    const [animalMode, setAnimalMode] = useState<'existing' | 'new'>('existing');
    const [search, setSearch] = useState('');
    const [clientId, setClientId] = useState<string | null>(null);
    const [newClient, setNewClient] = useState({ full_name: '', phone: '', quartier: '' });
    const [animalId, setAnimalId] = useState<string | null>(null);
    const [newAnimal, setNewAnimal] = useState({ name: '', species: '' });
    const [form, setForm] = useState(() => {
        const next = defaultStaffSlot();
        return {
            date: next.date,
            time: next.time,
            reason: '',
            is_emergency: false,
        };
    });
    const isSelectedPast = isPastSlot(form.date, form.time);
    const [reasonKind, setReasonKind] = useState<'consultation' | 'vaccin' | 'autre'>('consultation');
    const [vaccineName, setVaccineName] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (prefill?.nouveau === '1') setOpen(true);
    }, [prefill?.nouveau]);

    useEffect(() => {
        const onOpenNewRdv = () => setOpen(true);
        window.addEventListener('clinic:open-new-rdv', onOpenNewRdv);
        return () => window.removeEventListener('clinic:open-new-rdv', onOpenNewRdv);
    }, []);

    useEffect(() => {
        if (!prefill?.client_id && !prefill?.animal_id && !prefill?.reason) return;
        if (prefill.client_id) {
            setClientMode('existing');
            setClientId(prefill.client_id);
            const c = clients.find((item) => item.id === prefill.client_id);
            if (c) setSearch(c.full_name);
        }
        if (prefill.animal_id) {
            setAnimalMode('existing');
            setAnimalId(prefill.animal_id);
        }
        if (prefill.reason) {
            setForm((f) => ({ ...f, reason: prefill.reason! }));
            setReasonKind('vaccin');
            const m = /—\s*(.+)$/.exec(prefill.reason);
            if (m) setVaccineName(m[1]!.trim());
        }
        setOpen(true);
    }, [prefill?.client_id, prefill?.animal_id, prefill?.reason, clients]);

    const matchedClients = useMemo(() => {
        const needle = search.trim().toLowerCase();
        if (needle.length < 2) return [];
        return clients
            .filter((c) => c.full_name.toLowerCase().includes(needle) || c.phone.toLowerCase().includes(needle))
            .slice(0, 8);
    }, [clients, search]);

    const clientAnimals = useMemo(
        () => (clientId ? animals.filter((a) => a.client_id === clientId) : []),
        [animals, clientId],
    );

    const create = () => {
        const effectiveClientId = clientMode === 'existing' ? clientId : null;
        if (!effectiveClientId && (!newClient.full_name.trim() || !newClient.phone.trim())) {
            toast.error(t('Nom et téléphone requis.', 'Name and phone required.'));
            return;
        }
        const effectiveAnimalId = clientMode === 'existing' && animalMode === 'existing' ? animalId : null;
        const reasonText =
            reasonKind === 'consultation'
                ? t('Consultation', 'Consultation')
                : reasonKind === 'vaccin'
                  ? `${t('Vaccin', 'Vaccine')}${vaccineName.trim() ? ` — ${vaccineName.trim()}` : ''}`
                  : form.reason.trim();
        if (reasonText.length < 2) {
            toast.error(t('Précisez le motif du rendez-vous.', 'Specify the reason for appointment.'));
            return;
        }
        setSaving(true);
        router.post(
            '/agenda',
            {
                client_id: effectiveClientId,
                client: effectiveClientId ? null : newClient,
                animal_id: effectiveAnimalId,
                animal: effectiveAnimalId || !newAnimal.name.trim() ? null : newAnimal,
                scheduled_date: form.date,
                scheduled_time: form.time,
                reason: reasonText,
                is_emergency: form.is_emergency,
                vaccination: null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setOpen(false);
                    setClientMode('existing');
                    setAnimalMode('existing');
                    setSearch('');
                    setClientId(null);
                    setAnimalId(null);
                    setNewClient({ full_name: '', phone: '', quartier: '' });
                    setNewAnimal({ name: '', species: '' });
                    const next = defaultStaffSlot();
                    setForm({ date: next.date, time: next.time, reason: '', is_emergency: false });
                    setReasonKind('consultation');
                    setVaccineName('');
                },
                onError: (errs) => toast.error(Object.values(errs)[0] || t('Création impossible.', 'Creation failed.')),
                onFinish: () => setSaving(false),
            },
        );
    };

    const selectedClient = clients.find((c) => c.id === clientId) ?? null;

    return (
        <FormDrawer
            open={open}
            onOpenChange={setOpen}
            trigger={
                <Button size="sm" className="gap-1">
                    <Plus className="size-4" />
                    {t('Nouveau rendez-vous', 'New appointment')}
                </Button>
            }
            title={t('Créer un rendez-vous', 'Create an appointment')}
            description={t(
                'Planifie un créneau avec rattachement client et animal.',
                'Schedule an appointment and link client & patient.',
            )}
            size="lg"
        >
            <FormDrawerSection title={t('Client / Propriétaire', 'Client / Owner')} icon={<Users className="size-4" />}>
                <FormSegmentedTabs
                    value={clientMode}
                    onChange={(mode) => {
                        setClientMode(mode);
                        if (mode === 'new') {
                            setClientId(null);
                            setAnimalId(null);
                            setAnimalMode('new');
                        }
                    }}
                    options={[
                        { value: 'existing', label: t('Client existant', 'Existing client') },
                        { value: 'new', label: t('Nouveau client', 'New client') },
                    ]}
                />

                {clientMode === 'existing' ? (
                    <div className="grid gap-2.5">
                        <Label className="text-xs font-medium">{t('Client *', 'Client *')}</Label>
                        {selectedClient ? (
                            <div className="flex items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50/70 px-3.5 py-2.5">
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold text-foreground">
                                        {selectedClient.full_name}
                                    </p>
                                    <p className="text-xs text-muted-foreground">{selectedClient.phone}</p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Check className="size-4 shrink-0 text-primary" />
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-7 px-2.5 text-xs"
                                        onClick={() => {
                                            setClientId(null);
                                            setAnimalId(null);
                                            setSearch('');
                                        }}
                                    >
                                        {t('Changer', 'Change')}
                                    </Button>
                                </div>
                            </div>
                        ) : (
                            <>
                                <Input
                                    placeholder={t('Rechercher par nom ou téléphone…', 'Search by name or phone…')}
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                                {matchedClients.length > 0 ? (
                                    <div className="max-h-44 overflow-y-auto rounded-lg border border-border divide-y divide-border/70">
                                        {matchedClients.map((c) => (
                                            <button
                                                key={c.id}
                                                type="button"
                                                onClick={() => {
                                                    setClientId(c.id);
                                                    setAnimalId(null);
                                                    setAnimalMode('existing');
                                                    setSearch(c.full_name);
                                                }}
                                                className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-accent cursor-pointer"
                                            >
                                                <div>
                                                    <p className="font-medium text-foreground">{c.full_name}</p>
                                                    <p className="text-xs text-muted-foreground">{c.phone}</p>
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                ) : null}
                            </>
                        )}
                    </div>
                ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div className="grid gap-1.5">
                            <Label className="text-xs">{t('Nom complet *', 'Full name *')}</Label>
                            <Input
                                placeholder={t('Ex. Jean Mbadinga', 'e.g. Jean Mbadinga')}
                                value={newClient.full_name}
                                onChange={(e) => setNewClient({ ...newClient, full_name: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <Label className="text-xs">{t('Téléphone *', 'Phone *')}</Label>
                            <Input
                                placeholder="+241..."
                                value={newClient.phone}
                                onChange={(e) => setNewClient({ ...newClient, phone: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-1.5 sm:col-span-2">
                            <Label className="text-xs">{t('Quartier', 'Neighbourhood')}</Label>
                            <Input
                                placeholder={t('Quartier', 'Neighbourhood')}
                                value={newClient.quartier}
                                onChange={(e) => setNewClient({ ...newClient, quartier: e.target.value })}
                            />
                        </div>
                    </div>
                )}
            </FormDrawerSection>

            <FormDrawerSection title={t('Animal concerné', 'Patient animal')} icon={<PawPrint className="size-4" />}>
                {clientMode === 'existing' ? (
                    <FormSegmentedTabs
                        value={animalMode}
                        onChange={(mode) => {
                            setAnimalMode(mode);
                            if (mode === 'new') setAnimalId(null);
                        }}
                        options={[
                            { value: 'existing', label: t('Animal existant', 'Existing animal') },
                            { value: 'new', label: t('Nouvel animal', 'New animal') },
                        ]}
                    />
                ) : null}

                {clientMode === 'existing' && animalMode === 'existing' ? (
                    <div className="grid gap-1.5">
                        <Label className="text-xs">
                            {t('Animal du client', 'Client animal')} ({clientAnimals.length})
                        </Label>
                        {!clientId ? (
                            <p className="text-xs text-muted-foreground">
                                {t(
                                    'Sélectionnez d’abord un client pour voir ses animaux.',
                                    'Select a client first to see their animals.',
                                )}
                            </p>
                        ) : clientAnimals.length === 0 ? (
                            <p className="text-xs text-muted-foreground">
                                {t(
                                    'Aucun animal enregistré pour ce client — basculez sur Nouvel animal.',
                                    'No animals on file — switch to New animal.',
                                )}
                            </p>
                        ) : (
                            <div className="grid gap-2 sm:grid-cols-2">
                                {clientAnimals.map((a) => {
                                    const picked = animalId === a.id;
                                    return (
                                        <button
                                            key={a.id}
                                            type="button"
                                            onClick={() => setAnimalId(picked ? null : a.id)}
                                            className={cn(
                                                'flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors cursor-pointer',
                                                picked
                                                    ? 'border-sky-200 bg-sky-50/70 font-semibold'
                                                    : 'border-border bg-card hover:bg-accent',
                                            )}
                                        >
                                            <div>
                                                <p className="text-foreground">{a.name}</p>
                                                <p className="text-xs font-normal text-muted-foreground">{a.species}</p>
                                            </div>
                                            {picked ? <Check className="size-4 text-primary" /> : null}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div className="grid gap-1.5">
                            <Label className="text-xs">{t("Nom de l'animal", 'Animal name')}</Label>
                            <Input
                                placeholder={t('Ex. Rocky', 'e.g. Rocky')}
                                value={newAnimal.name}
                                onChange={(e) => setNewAnimal({ ...newAnimal, name: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <Label className="text-xs">{t('Espèce', 'Species')}</Label>
                            <Input
                                placeholder={t('Ex. Chien, Chat…', 'e.g. Dog, Cat…')}
                                value={newAnimal.species}
                                onChange={(e) => setNewAnimal({ ...newAnimal, species: e.target.value })}
                            />
                        </div>
                    </div>
                )}
            </FormDrawerSection>

            <FormDrawerSection
                title={t('Détails du rendez-vous', 'Appointment details')}
                icon={<Calendar className="size-4" />}
            >
                <div className="grid grid-cols-2 gap-3">
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Date', 'Date')}</Label>
                        <Input
                            type="date"
                            value={form.date}
                            onChange={(e) => setForm({ ...form, date: e.target.value })}
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Heure', 'Time')}</Label>
                        <Input
                            type="time"
                            value={form.time}
                            onChange={(e) => setForm({ ...form, time: e.target.value })}
                        />
                    </div>
                </div>
                {isSelectedPast ? (
                    <div
                        role="alert"
                        className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground"
                    >
                        <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span>
                            {t(
                                "Ce créneau est déjà passé (heure de Libreville). Vous pouvez tout de même l'enregistrer pour régulariser un passage sans rendez-vous.",
                                'This slot has already passed (Libreville time). You can still save it to log a walk-in visit.',
                            )}
                        </span>
                    </div>
                ) : null}

                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Motif', 'Reason')}</Label>
                    <Select value={reasonKind} onValueChange={(v) => setReasonKind(v as typeof reasonKind)}>
                        <SelectTrigger>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="consultation">{t('Consultation', 'Consultation')}</SelectItem>
                            <SelectItem value="vaccin">{t('Vaccin', 'Vaccine')}</SelectItem>
                            <SelectItem value="autre">{t('Autre (préciser)', 'Other (specify)')}</SelectItem>
                        </SelectContent>
                    </Select>
                    {reasonKind === 'autre' ? (
                        <Textarea
                            rows={2}
                            placeholder={t('Préciser le motif', 'Specify the reason')}
                            value={form.reason}
                            onChange={(e) => setForm({ ...form, reason: e.target.value })}
                        />
                    ) : null}
                </div>

                {reasonKind === 'vaccin' ? (
                    <div className="grid gap-2">
                        <Label className="text-xs">{t('Vaccin prévu', 'Planned vaccine')}</Label>
                        <Input
                            placeholder={t('Ex. Rage', 'e.g. Rabies')}
                            value={vaccineName}
                            onChange={(e) => setVaccineName(e.target.value)}
                        />
                        <div className="flex flex-wrap gap-1.5">
                            {COMMON_VACCINES.map((v) => (
                                <button
                                    key={v}
                                    type="button"
                                    onClick={() => setVaccineName(v)}
                                    className={cn(
                                        'rounded-full border px-2.5 py-1 text-xs cursor-pointer',
                                        vaccineName === v
                                            ? 'border-primary bg-primary text-primary-foreground'
                                            : 'border-border text-muted-foreground hover:bg-secondary',
                                    )}
                                >
                                    {v}
                                </button>
                            ))}
                        </div>
                    </div>
                ) : null}

                <Label className="flex cursor-pointer items-center gap-2 text-sm font-normal">
                    <Checkbox
                        checked={form.is_emergency}
                        onCheckedChange={(v) => setForm({ ...form, is_emergency: v === true })}
                    />
                    {t('Urgence', 'Emergency')}
                </Label>

                <div className="flex justify-end gap-2 pt-2">
                    <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                        {t('Annuler', 'Cancel')}
                    </Button>
                    <Button onClick={create} disabled={saving}>
                        {t('Enregistrer le rendez-vous', 'Save appointment')}
                    </Button>
                </div>
            </FormDrawerSection>
        </FormDrawer>
    );
}
