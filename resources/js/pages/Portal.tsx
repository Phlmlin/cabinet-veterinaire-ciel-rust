import { useEffect, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import {
    ArrowUpRight,
    CalendarCheck,
    CalendarDays,
    CalendarPlus,
    FileSignature,
    FileText,
    MapPin,
    PawPrint,
    Pencil,
    Phone,
    Plus,
    ReceiptText,
    RefreshCw,
    Siren,
    Stethoscope,
    Syringe,
    Wallet,
    X,
} from 'lucide-react';
import { AppShell, EmptyState } from '@/components/app/AppShell';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { AppointmentForm } from '@/components/site/AppointmentForm';
import { useClinic } from '@/lib/clinic';
import { useI18n } from '@/lib/i18n';
import { fetchSlots, slotHHMM, type Slot } from '@/lib/availability';
import { formatDate, formatXAF, shortTime, todayISO } from '@/lib/format';
import { statusLabel } from '@/lib/status';
import { diffDaysISO } from '@/lib/vaccines';
import { consumePendingClientLink, savePendingClientLink } from '@/lib/pending-link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import type { SharedPageProps } from '@/types';

export type PortalView = 'apercu' | 'nouveau-rdv' | 'rdv' | 'animaux' | 'factures';

type PortalProps = SharedPageProps & {
    vue: PortalView;
    hasClient: boolean;
    primaryClient: {
        id: string;
        full_name: string;
        phone: string;
        email: string | null;
        quartier: string | null;
    } | null;
    animals: Array<{
        id: string;
        record_no: string | null;
        name: string;
        species: string;
    }>;
    appointments: Array<{
        id: string;
        representation_id: string;
        scheduled_date: string;
        scheduled_time: string;
        representation_name: string;
        status: string;
        is_emergency: boolean;
        reason: string | null;
        cancellation_reason?: string | null;
        animal_name: string | null;
        linked_animal_name: string | null;
    }>;
    contractRequests?: Array<{
        id: string;
        request_no: string | null;
        contract_type: string;
        status: string;
        quartier: string | null;
        message: string | null;
        created_at: string;
    }>;
    invoices: Array<{
        id: string;
        number: string | null;
        kind: string;
        status: string;
        issue_date: string;
        total_xaf: number;
    }>;
    payments: Array<{ invoice_id: string; amount_xaf: number }>;
    consultations: Array<{
        id: string;
        consult_date: string;
        client_summary: string | null;
        animal_name: string;
    }>;
    vaccinations: Array<{
        id: string;
        vaccine: string;
        given_on: string;
        next_due: string | null;
        animal_name: string;
    }>;
    prescriptions: Array<{
        id: string;
        prescribed_on: string;
        content: string | null;
        animal_name: string;
        items: Array<{
            id: string;
            medication: string;
            dosage: string | null;
            duration: string | null;
            quantity: string | null;
        }>;
    }>;
};

export default function ClientPortal() {
    const { t } = useI18n();
    const clinic = useClinic();
    const { props } = usePage<PortalProps>();
    const activeView: PortalView = props.vue ?? 'apercu';
    const user = props.auth?.user;
    const profile = props.auth?.profile;
    const today = todayISO();
    const [refreshing, setRefreshing] = useState(false);
    const [cancellingId, setCancellingId] = useState<string | null>(null);
    const [profileOpen, setProfileOpen] = useState(false);
    const [profileForm, setProfileForm] = useState({
        full_name: props.primaryClient?.full_name ?? '',
        phone: props.primaryClient?.phone ?? '',
        quartier: props.primaryClient?.quartier ?? '',
        email: props.primaryClient?.email ?? user?.email ?? '',
    });
    const [savingProfile, setSavingProfile] = useState(false);

    const [animalOpen, setAnimalOpen] = useState(false);
    const [animalForm, setAnimalForm] = useState({ name: '', species: '', breed: '', sex: '' });
    const [savingAnimal, setSavingAnimal] = useState(false);

    const [reschedTarget, setReschedTarget] = useState<PortalProps['appointments'][number] | null>(null);
    const [reschedDate, setReschedDate] = useState('');
    const [reschedTime, setReschedTime] = useState('');
    const [reschedSlots, setReschedSlots] = useState<Slot[]>([]);
    const [loadingReschedSlots, setLoadingReschedSlots] = useState(false);
    const [savingResched, setSavingResched] = useState(false);

    useEffect(() => {
        if (!reschedTarget || !reschedDate) {
            setReschedSlots([]);
            return;
        }
        let cancelled = false;
        setLoadingReschedSlots(true);
        fetchSlots(reschedDate, reschedTarget.representation_id)
            .then((rows) => {
                if (!cancelled) setReschedSlots(rows);
            })
            .catch(() => {
                if (!cancelled) setReschedSlots([]);
            })
            .finally(() => {
                if (!cancelled) setLoadingReschedSlots(false);
            });
        return () => {
            cancelled = true;
        };
    }, [reschedTarget, reschedDate]);

    const openProfileDialog = () => {
        setProfileForm({
            full_name: props.primaryClient?.full_name ?? '',
            phone: props.primaryClient?.phone ?? '',
            quartier: props.primaryClient?.quartier ?? '',
            email: props.primaryClient?.email ?? user?.email ?? '',
        });
        setProfileOpen(true);
    };

    const submitProfile = () => {
        setSavingProfile(true);
        router.patch('/portail/profile', profileForm, {
            preserveScroll: true,
            onSuccess: () => setProfileOpen(false),
            onError: (errs) => toast.error(Object.values(errs)[0] || t('Mise à jour impossible.', 'Update failed.')),
            onFinish: () => setSavingProfile(false),
        });
    };

    const submitAnimal = () => {
        setSavingAnimal(true);
        router.post('/portail/animals', animalForm, {
            preserveScroll: true,
            onSuccess: () => {
                setAnimalOpen(false);
                setAnimalForm({ name: '', species: '', breed: '', sex: '' });
            },
            onError: (errs) => toast.error(Object.values(errs)[0] || t('Ajout impossible.', 'Could not add animal.')),
            onFinish: () => setSavingAnimal(false),
        });
    };

    const openReschedDialog = (appt: PortalProps['appointments'][number]) => {
        setReschedTarget(appt);
        setReschedDate(appt.scheduled_date >= today ? appt.scheduled_date : today);
        setReschedTime('');
    };

    const submitReschedule = () => {
        if (!reschedTarget || !reschedDate || !reschedTime) {
            toast.error(t('Choisissez une date et un créneau.', 'Pick a date and time slot.'));
            return;
        }
        setSavingResched(true);
        router.patch(
            `/portail/appointments/${reschedTarget.id}`,
            { date: reschedDate, time: reschedTime },
            {
                preserveScroll: true,
                onSuccess: () => setReschedTarget(null),
                onError: (errs) =>
                    toast.error(Object.values(errs)[0] || t('Reprogrammation impossible.', 'Reschedule failed.')),
                onFinish: () => setSavingResched(false),
            },
        );
    };

    useEffect(() => {
        void consumePendingClientLink().then((claimed) => {
            if (claimed) router.reload();
        });
    }, []);

    const paidByInvoice = (() => {
        const map = new Map<string, number>();
        for (const p of props.payments ?? []) {
            map.set(p.invoice_id, (map.get(p.invoice_id) ?? 0) + Number(p.amount_xaf));
        }
        return map;
    })();

    const vaccineStatusBadge = (nextDue: string | null) => {
        if (!nextDue) return <Badge variant="outline">{t('À jour', 'Up to date')}</Badge>;
        const diff = diffDaysISO(today, nextDue);
        if (diff < 0) return <Badge variant="destructive">{t('En retard', 'Overdue')}</Badge>;
        if (diff <= 30) {
            return (
                <Badge className="bg-amber-500/15 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300">
                    {t('À renouveler', 'Due soon')}
                </Badge>
            );
        }
        return <Badge variant="outline">{t('À jour', 'Up to date')}</Badge>;
    };

    const upcomingAppointments = (props.appointments ?? [])
        .filter(
            (a) =>
                a.scheduled_date >= today && a.status !== 'annule' && a.status !== 'absent' && a.status !== 'termine',
        )
        .sort((a, b) =>
            `${a.scheduled_date} ${a.scheduled_time}`.localeCompare(`${b.scheduled_date} ${b.scheduled_time}`),
        );
    const nextAppointment = upcomingAppointments[0] ?? null;

    const vaccineReminders = (props.vaccinations ?? []).filter(
        (v) => v.next_due && diffDaysISO(today, v.next_due) <= 30,
    );

    const unpaidTotal = (props.invoices ?? []).reduce((sum, inv) => {
        if (inv.status === 'annulee' || inv.status === 'convertie') return sum;
        const paid = paidByInvoice.get(inv.id) ?? 0;
        return sum + Math.max(Number(inv.total_xaf) - paid, 0);
    }, 0);

    const displayName =
        props.primaryClient?.full_name?.trim() || profile?.full_name?.trim() || user?.email || t('Client', 'Client');

    const initialClient = {
        fullName: props.primaryClient?.full_name?.trim() || profile?.full_name?.trim() || '',
        phone: props.primaryClient?.phone?.trim() || profile?.phone?.trim() || '',
        email: props.primaryClient?.email?.trim() || user?.email || '',
        quartier: props.primaryClient?.quartier?.trim() || '',
    };

    const unlinked = !props.hasClient;

    const handleRefresh = () => {
        setRefreshing(true);
        router.reload({ onFinish: () => setRefreshing(false) });
    };

    const cancelAppt = (id: string) => {
        setCancellingId(id);
        router.post(
            `/portail/appointments/${id}/cancel`,
            {},
            {
                preserveScroll: true,
                onError: () => toast.error(t("Impossible d'annuler cette demande.", 'Could not cancel this request.')),
                onFinish: () => setCancellingId(null),
            },
        );
    };

    const iconTone = (level: 'none' | 'warn' | 'critical') =>
        level === 'critical'
            ? 'bg-destructive/10 text-destructive border-destructive/20'
            : level === 'warn'
              ? 'bg-warning/15 text-amber-700 dark:text-amber-400 border-warning/30'
              : 'bg-accent text-primary border-primary/15';

    const pillTone = (level: 'none' | 'warn' | 'critical') =>
        level === 'critical'
            ? 'bg-destructive/10 text-destructive'
            : level === 'warn'
              ? 'bg-warning/15 text-amber-700 dark:text-amber-400'
              : 'bg-secondary text-muted-foreground';

    const kpis: Array<{
        icon: typeof PawPrint;
        label: string;
        value: string | number;
        vue: PortalView;
        level: 'none' | 'warn' | 'critical';
        note: string;
    }> = [
        {
            icon: PawPrint,
            label: t('Mes animaux', 'My animals'),
            value: props.animals.length,
            vue: 'animaux',
            level: 'none',
            note: t('Dossiers suivis', 'Tracked records'),
        },
        {
            icon: CalendarCheck,
            label: t('Rendez-vous à venir', 'Upcoming appointments'),
            value: upcomingAppointments.length,
            vue: 'rdv',
            level: 'none',
            note: nextAppointment ? formatDate(nextAppointment.scheduled_date) : t('Aucun prévu', 'None scheduled'),
        },
        {
            icon: Syringe,
            label: t('Rappels vaccins', 'Vaccine reminders'),
            value: vaccineReminders.length,
            vue: 'animaux',
            level: vaccineReminders.length > 0 ? 'warn' : 'none',
            note: vaccineReminders.length > 0 ? t('À planifier', 'Due soon') : t('Tout est à jour', 'All up to date'),
        },
        {
            icon: Wallet,
            label: t('Reste à payer (FCFA)', 'Balance due (FCFA)'),
            value: formatXAF(unpaidTotal),
            vue: 'factures',
            level: unpaidTotal > 0 ? 'warn' : 'none',
            note:
                unpaidTotal > 0 ? t('Facture(s) en attente', 'Pending invoice(s)') : t('Compte à jour', 'All settled'),
        },
    ];

    const appointmentsCard = (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                    <CalendarPlus className="size-4 text-primary" />
                    {t('Mes rendez-vous', 'My appointments')}
                </CardTitle>
                <Button asChild size="sm" variant="outline" className="h-8 gap-1 text-xs">
                    <Link href="/portail?vue=nouveau-rdv">
                        <CalendarPlus className="size-3.5" />
                        {t('Nouveau RDV', 'New appt')}
                    </Link>
                </Button>
            </CardHeader>
            <CardContent>
                {props.appointments.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t('Aucun rendez-vous.', 'No appointments.')}</p>
                ) : (
                    <ul className="divide-y divide-border text-sm">
                        {props.appointments.map((a) => {
                            const animalLabel = a.linked_animal_name ?? a.animal_name ?? '—';
                            return (
                                <li key={a.id} className="space-y-1.5 py-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                                                {formatDate(a.scheduled_date)} {shortTime(a.scheduled_time)} ·{' '}
                                                {a.representation_name}
                                            </span>
                                            {a.is_emergency ? (
                                                <Badge variant="destructive" className="gap-1 text-[10px]">
                                                    <Siren className="size-3" />
                                                    {t('Urgence', 'Emergency')}
                                                </Badge>
                                            ) : null}
                                        </div>
                                        <Badge variant="outline">{statusLabel(a.status, t)}</Badge>
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                        <span className="font-medium text-foreground">{animalLabel}</span>
                                        {a.reason ? ` · ${a.reason}` : ''}
                                    </p>
                                    {a.status === 'annule' && a.cancellation_reason ? (
                                        <p className="rounded-md bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">
                                            {t('Motif du cabinet :', 'Clinic note:')} {a.cancellation_reason}
                                        </p>
                                    ) : null}
                                    {a.status === 'a_confirmer' ? (
                                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => openReschedDialog(a)}
                                                className="h-7 gap-1 px-2.5 text-xs"
                                            >
                                                <CalendarDays className="size-3.5" />
                                                {t('Reprogrammer', 'Reschedule')}
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                disabled={cancellingId === a.id}
                                                onClick={() => cancelAppt(a.id)}
                                                className="h-7 gap-1 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                                            >
                                                <X className="size-3.5" />
                                                {t('Annuler la demande', 'Cancel request')}
                                            </Button>
                                        </div>
                                    ) : null}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </CardContent>
        </Card>
    );

    const animalsCard = (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                    <PawPrint className="size-4 text-primary" />
                    {t('Mes animaux', 'My animals')}
                </CardTitle>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1 text-xs"
                    onClick={() => setAnimalOpen(true)}
                >
                    <Plus className="size-3.5" />
                    {t('Ajouter', 'Add')}
                </Button>
            </CardHeader>
            <CardContent>
                {props.animals.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {t('Aucun animal enregistré.', 'No animal recorded.')}
                    </p>
                ) : (
                    <ul className="divide-y divide-border text-sm">
                        {props.animals.map((a) => (
                            <li key={a.id} className="flex items-center justify-between gap-2 py-2.5">
                                <div>
                                    <span className="font-medium text-foreground">{a.name}</span>
                                    <span className="text-muted-foreground"> · {a.species}</span>
                                </div>
                                <span className="font-mono text-xs text-muted-foreground">{a.record_no ?? ''}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </CardContent>
        </Card>
    );

    const vaccinesCard = (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                    <Syringe className="size-4 text-primary" />
                    {t('Vaccins', 'Vaccines')}
                </CardTitle>
            </CardHeader>
            <CardContent>
                {props.vaccinations.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {t('Aucun vaccin enregistré.', 'No vaccines recorded.')}
                    </p>
                ) : (
                    <ul className="divide-y divide-border text-sm">
                        {props.vaccinations.map((v) => (
                            <li key={v.id} className="flex items-center justify-between gap-2 py-2.5">
                                <div className="min-w-0">
                                    <p className="font-medium text-foreground">{v.vaccine}</p>
                                    <p className="text-xs text-muted-foreground">
                                        {v.animal_name} ·{' '}
                                        <span className="font-mono tabular-nums">
                                            {v.next_due
                                                ? `${t('Rappel :', 'Due:')} ${formatDate(v.next_due)}`
                                                : `${t('Fait le', 'Given on')} ${formatDate(v.given_on)}`}
                                        </span>
                                    </p>
                                </div>
                                {vaccineStatusBadge(v.next_due)}
                            </li>
                        ))}
                    </ul>
                )}
            </CardContent>
        </Card>
    );

    const contractsCard =
        (props.contractRequests?.length ?? 0) > 0 ? (
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                        <FileSignature className="size-4 text-primary" />
                        {t('Mes contrats de suivi', 'My follow-up contracts')}
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <ul className="divide-y divide-border text-sm">
                        {(props.contractRequests ?? []).map((cr) => (
                            <li key={cr.id} className="space-y-1 py-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-medium text-foreground capitalize">
                                        {cr.contract_type} {cr.request_no ? `· ${cr.request_no}` : ''}
                                    </span>
                                    <Badge variant="outline">{statusLabel(cr.status, t)}</Badge>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    <span className="font-mono tabular-nums">{formatDate(cr.created_at)}</span>
                                    {cr.quartier ? ` · ${cr.quartier}` : ''}
                                </p>
                                {cr.message ? <p className="text-xs text-foreground/85">{cr.message}</p> : null}
                            </li>
                        ))}
                    </ul>
                </CardContent>
            </Card>
        ) : null;

    const consultationsCard = (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                    <Stethoscope className="size-4 text-primary" />
                    {t('Résumés de visite', 'Visit summaries')}
                </CardTitle>
            </CardHeader>
            <CardContent>
                {props.consultations.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {t('Aucun résumé de visite.', 'No visit summaries.')}
                    </p>
                ) : (
                    <ul className="divide-y divide-border text-sm">
                        {props.consultations.map((c) => (
                            <li key={c.id} className="py-2.5">
                                <p className="text-xs text-muted-foreground">
                                    <span className="font-mono tabular-nums">{formatDate(c.consult_date)}</span> ·{' '}
                                    <span className="font-medium text-foreground">{c.animal_name}</span>
                                </p>
                                <p className="mt-0.5 text-foreground">{c.client_summary ?? '—'}</p>
                            </li>
                        ))}
                    </ul>
                )}
            </CardContent>
        </Card>
    );

    const prescriptionsCard = (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                    <FileText className="size-4 text-primary" />
                    {t('Ordonnances validées', 'Validated prescriptions')}
                </CardTitle>
            </CardHeader>
            <CardContent>
                {props.prescriptions.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        {t('Aucune ordonnance disponible.', 'No prescription available.')}
                    </p>
                ) : (
                    <ul className="divide-y divide-border text-sm">
                        {props.prescriptions.map((p) => (
                            <li key={p.id} className="space-y-1.5 py-3">
                                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                                    <span className="font-mono tabular-nums">{formatDate(p.prescribed_on)}</span>
                                    <span className="font-medium text-foreground">{p.animal_name}</span>
                                </div>
                                {p.content ? <p className="text-xs text-foreground">{p.content}</p> : null}
                                {p.items.length > 0 ? (
                                    <ul className="space-y-1 rounded-lg bg-secondary/40 p-2.5 text-xs">
                                        {p.items.map((it) => (
                                            <li key={it.id} className="flex flex-wrap justify-between gap-1">
                                                <span className="font-medium text-foreground">
                                                    {it.medication} × {it.quantity}
                                                </span>
                                                <span className="text-muted-foreground">
                                                    {[it.dosage, it.duration].filter(Boolean).join(' · ')}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                ) : null}
                            </li>
                        ))}
                    </ul>
                )}
            </CardContent>
        </Card>
    );

    const invoicesCard = (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                    <ReceiptText className="size-4 text-primary" />
                    {t('Mes factures', 'My invoices')}
                </CardTitle>
            </CardHeader>
            <CardContent>
                {props.invoices.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t('Aucune facture.', 'No invoices.')}</p>
                ) : (
                    <ul className="divide-y divide-border text-sm">
                        {props.invoices.map((i) => {
                            const paid = paidByInvoice.get(i.id) ?? 0;
                            const remaining = Math.max(Number(i.total_xaf) - paid, 0);
                            return (
                                <li key={i.id} className="space-y-1 py-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <Link
                                            href={`/factures/${i.id}`}
                                            className="font-mono text-xs font-semibold text-primary hover:underline"
                                        >
                                            {i.number}
                                        </Link>
                                        <Badge variant="outline">{statusLabel(i.status, t)}</Badge>
                                    </div>
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                                        <span className="font-mono tabular-nums">{formatDate(i.issue_date)}</span>
                                        <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                                            <span>
                                                {t('Total :', 'Total:')}{' '}
                                                <strong className="text-foreground">{formatXAF(i.total_xaf)}</strong>
                                            </span>
                                            {paid > 0 ? (
                                                <span className="text-primary">
                                                    {t('Payé :', 'Paid:')} {formatXAF(paid)}
                                                </span>
                                            ) : null}
                                            {remaining > 0 ? (
                                                <span className="font-semibold text-destructive">
                                                    {t('Reste :', 'Due:')} {formatXAF(remaining)}
                                                </span>
                                            ) : null}
                                        </div>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </CardContent>
        </Card>
    );

    const viewMeta: Record<PortalView, { eyebrow: string; title: string; description: string }> = {
        apercu: {
            eyebrow: t('Mon espace', 'My space'),
            title: t('Tableau de bord', 'Dashboard'),
            description: t(
                'Suivez vos rendez-vous, animaux, vaccins, ordonnances et factures',
                'Track your appointments, animals, vaccines, prescriptions and invoices',
            ),
        },
        'nouveau-rdv': {
            eyebrow: t('Mon espace / Rendez-vous', 'My space / Appointment'),
            title: t('Prendre un rendez-vous', 'Book an appointment'),
            description: t(
                'Choisissez un créneau sans ressaisir vos coordonnées',
                'Pick a slot without re-entering your contact details',
            ),
        },
        rdv: {
            eyebrow: t('Mon espace / Suivi', 'My space / Tracking'),
            title: t('Mes rendez-vous', 'My appointments'),
            description: t(
                'Historique et demandes de rendez-vous en cours',
                'Appointment history and pending requests',
            ),
        },
        animaux: {
            eyebrow: t('Mon espace / Suivi', 'My space / Tracking'),
            title: t('Animaux & Vaccins', 'Animals & Vaccines'),
            description: t(
                'Fiches de vos animaux et rappels de vaccination',
                "Your animals' records and vaccination reminders",
            ),
        },
        factures: {
            eyebrow: t('Mon espace / Documents', 'My space / Documents'),
            title: t('Factures & Visites', 'Invoices & Visits'),
            description: t(
                'Factures, paiements, résumés de visite et ordonnances',
                'Invoices, payments, visit summaries and prescriptions',
            ),
        },
    };

    const currentMeta = viewMeta[activeView];

    return (
        <AppShell
            eyebrow={currentMeta.eyebrow}
            title={currentMeta.title}
            description={currentMeta.description}
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleRefresh}
                        disabled={refreshing}
                        className="gap-1.5"
                    >
                        <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} />
                        {t('Actualiser', 'Refresh')}
                    </Button>
                    {activeView !== 'nouveau-rdv' ? (
                        <Button asChild size="sm" className="gap-1.5">
                            <Link href="/portail?vue=nouveau-rdv">
                                <CalendarPlus className="size-3.5" />
                                {t('Prendre un rendez-vous', 'Book appointment')}
                            </Link>
                        </Button>
                    ) : (
                        <Button asChild size="sm" variant="outline" className="gap-1.5">
                            <Link href="/portail">{t('Retour au tableau de bord', 'Back to dashboard')}</Link>
                        </Button>
                    )}
                </div>
            }
        >
            <Head title={`${currentMeta.title} — Cabinet Vétérinaire CIEL`} />
            {activeView === 'apercu' ? (
                <>
                    <div className="grid gap-4 lg:grid-cols-[1.65fr_1fr]">
                        <div className="surface-banner relative overflow-hidden rounded-[var(--panel-radius)] p-6 text-white shadow-card">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1 font-mono text-xs font-medium text-white tabular-nums backdrop-blur-sm">
                                    <CalendarDays className="size-3.5" />
                                    {formatDate(today)}
                                </span>
                                <span className="text-xs font-medium text-white/80">
                                    {t('Espace client', 'Client portal')}
                                </span>
                            </div>

                            <h2 className="mt-4 text-xl font-bold tracking-tight text-white sm:text-2xl">
                                {t('Bonjour,', 'Hello,')} {displayName}
                            </h2>
                            <p className="mt-1.5 max-w-xl text-sm text-white/85">
                                {nextAppointment
                                    ? t(
                                          `Prochain rendez-vous le ${formatDate(nextAppointment.scheduled_date)} à ${shortTime(nextAppointment.scheduled_time)}. ${props.animals.length} animal(aux) suivi(s)${unpaidTotal > 0 ? ` et ${formatXAF(unpaidTotal)} en attente` : ''}.`,
                                          `Next appointment on ${formatDate(nextAppointment.scheduled_date)} at ${shortTime(nextAppointment.scheduled_time)}. ${props.animals.length} tracked animal(s)${unpaidTotal > 0 ? ` and ${formatXAF(unpaidTotal)} due` : ''}.`,
                                      )
                                    : t(
                                          `${props.animals.length} animal(aux) suivi(s), ${upcomingAppointments.length} rendez-vous à venir${unpaidTotal > 0 ? ` et ${formatXAF(unpaidTotal)} en attente` : ''}.`,
                                          `${props.animals.length} tracked animal(s), ${upcomingAppointments.length} upcoming appointment(s)${unpaidTotal > 0 ? ` and ${formatXAF(unpaidTotal)} due` : ''}.`,
                                      )}
                            </p>

                            <div className="mt-5 flex flex-wrap items-center gap-3">
                                <Button
                                    asChild
                                    size="sm"
                                    className="bg-white text-[var(--brand-ink)] hover:bg-white/90"
                                >
                                    <Link href="/portail?vue=nouveau-rdv">
                                        {t('Prendre un rendez-vous', 'Book appointment')}
                                        <ArrowUpRight className="size-3.5" />
                                    </Link>
                                </Button>
                                <Button
                                    asChild
                                    size="sm"
                                    variant="outline"
                                    className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                                >
                                    <Link href="/portail?vue=rdv">{t('Mes rendez-vous', 'My appointments')}</Link>
                                </Button>
                            </div>
                        </div>

                        <Card className="flex flex-col justify-between">
                            <CardHeader className="pb-3">
                                <div className="flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-3">
                                        <BrandLogo size={42} />
                                        <div className="min-w-0">
                                            <CardTitle className="truncate text-base">{clinic.clinic_name}</CardTitle>
                                            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                                                <MapPin className="size-3 shrink-0 text-primary" />
                                                <span className="truncate">{clinic.clinic_city}</span>
                                            </p>
                                        </div>
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        onClick={openProfileDialog}
                                        className="h-7 gap-1 px-2 text-xs text-primary"
                                    >
                                        <Pencil className="size-3" />
                                        {t('Coordonnées', 'Details')}
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent className="grid grid-cols-3 gap-2 border-t border-border pt-4 text-center">
                                <div>
                                    <p className="text-[11px] text-muted-foreground">{t('Urgence', 'Emergency')}</p>
                                    <a
                                        href={`tel:${clinic.clinic_phone.replace(/\s+/g, '')}`}
                                        className="mt-0.5 inline-flex items-center justify-center gap-1 font-mono text-xs font-bold text-destructive tabular-nums hover:underline"
                                    >
                                        <Phone className="size-3 shrink-0" />
                                        <span className="truncate">{clinic.clinic_phone.replace('+241 ', '')}</span>
                                    </a>
                                </div>
                                <div className="border-x border-border">
                                    <p className="text-[11px] text-muted-foreground">{t('Animaux', 'Animals')}</p>
                                    <p className="mt-0.5 font-mono text-base font-bold text-foreground tabular-nums">
                                        {props.animals.length}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[11px] text-muted-foreground">{t('RDV à venir', 'Upcoming')}</p>
                                    <p className="mt-0.5 font-mono text-base font-bold text-foreground tabular-nums">
                                        {upcomingAppointments.length}
                                    </p>
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    <div className="mt-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
                        {kpis.map((k) => (
                            <Link
                                key={k.label}
                                href={k.vue === 'apercu' ? '/portail' : `/portail?vue=${k.vue}`}
                                className="group block h-full"
                            >
                                <Card className="flex h-full flex-col justify-between transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-primary/40">
                                    <CardContent className="flex h-full flex-col justify-between p-5">
                                        <div className="flex items-start justify-between gap-3">
                                            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                                {k.label}
                                            </span>
                                            <span
                                                className={cn(
                                                    'flex size-9 shrink-0 items-center justify-center rounded-lg border',
                                                    iconTone(k.level),
                                                )}
                                            >
                                                <k.icon className="size-4" />
                                            </span>
                                        </div>
                                        <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
                                            <strong className="font-mono text-2xl font-bold leading-none text-foreground tabular-nums sm:text-3xl">
                                                {k.value}
                                            </strong>
                                            <span
                                                className={cn(
                                                    'rounded-md px-2 py-0.5 text-[11px] font-medium',
                                                    pillTone(k.level),
                                                )}
                                            >
                                                {k.note}
                                            </span>
                                        </div>
                                    </CardContent>
                                </Card>
                            </Link>
                        ))}
                    </div>
                </>
            ) : null}

            <div className={cn(activeView === 'apercu' && 'mt-6')}>
                {activeView === 'nouveau-rdv' ? (
                    <AppointmentForm
                        embedded
                        initialClient={initialClient}
                        animals={props.animals.map((a) => ({ id: a.id, name: a.name, species: a.species }))}
                        onBooked={(result) => {
                            if (!props.hasClient && result?.linkToken) {
                                savePendingClientLink({
                                    token: result.linkToken,
                                    fullName: result.fullName,
                                    phone: result.phone,
                                });
                            }
                            router.reload();
                        }}
                    />
                ) : unlinked ? (
                    <EmptyState
                        title={t('Aucun dossier rattaché', 'No record linked')}
                        description={t(
                            'Contactez le cabinet pour rattacher votre compte à votre fiche client, ou prenez un premier rendez-vous en ligne.',
                            'Contact the clinic to link your account to your client record, or book your first appointment online.',
                        )}
                        action={
                            <Button asChild size="sm" className="gap-1.5">
                                <Link href="/portail?vue=nouveau-rdv">
                                    <CalendarPlus className="size-3.5" />
                                    {t('Prendre un rendez-vous', 'Book appointment')}
                                </Link>
                            </Button>
                        }
                    />
                ) : activeView === 'rdv' ? (
                    appointmentsCard
                ) : activeView === 'animaux' ? (
                    <div className="grid gap-6 lg:grid-cols-2">
                        {animalsCard}
                        {vaccinesCard}
                    </div>
                ) : activeView === 'factures' ? (
                    <div className="grid gap-6 lg:grid-cols-2">
                        {invoicesCard}
                        {consultationsCard}
                        {prescriptionsCard}
                        {contractsCard}
                    </div>
                ) : (
                    <div className="grid gap-6 lg:grid-cols-2">
                        {appointmentsCard}
                        {animalsCard}
                        {vaccinesCard}
                        {consultationsCard}
                        {prescriptionsCard}
                        {invoicesCard}
                        {contractsCard}
                    </div>
                )}
            </div>

            <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{t('Modifier mes coordonnées', 'Update my details')}</DialogTitle>
                        <DialogDescription>
                            {t(
                                'Ces informations sont synchronisées directement avec votre fiche au cabinet.',
                                'These details sync directly with your clinic record.',
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-3 py-2">
                        <div className="grid gap-1.5">
                            <Label htmlFor="portal-full-name">{t('Nom complet', 'Full name')}</Label>
                            <Input
                                id="portal-full-name"
                                value={profileForm.full_name}
                                onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="portal-phone">{t('Téléphone', 'Phone')}</Label>
                            <Input
                                id="portal-phone"
                                value={profileForm.phone}
                                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                                placeholder="+241 07 71 72 909"
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="portal-quartier">{t('Quartier', 'District')}</Label>
                            <Input
                                id="portal-quartier"
                                value={profileForm.quartier}
                                onChange={(e) => setProfileForm({ ...profileForm, quartier: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="portal-email">{t('E-mail de contact', 'Contact email')}</Label>
                            <Input
                                id="portal-email"
                                type="email"
                                value={profileForm.email}
                                onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setProfileOpen(false)}>
                            {t('Annuler', 'Cancel')}
                        </Button>
                        <Button type="button" disabled={savingProfile} onClick={submitProfile}>
                            {savingProfile ? t('Enregistrement...', 'Saving...') : t('Enregistrer', 'Save')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={animalOpen} onOpenChange={setAnimalOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{t('Ajouter un animal', 'Add an animal')}</DialogTitle>
                        <DialogDescription>
                            {t(
                                'Déclarez votre animal avant votre prochaine visite au cabinet.',
                                'Register your pet before your next visit to the clinic.',
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-3 py-2">
                        <div className="grid gap-1.5">
                            <Label htmlFor="portal-animal-name">{t("Nom de l'animal", 'Animal name')}</Label>
                            <Input
                                id="portal-animal-name"
                                value={animalForm.name}
                                onChange={(e) => setAnimalForm({ ...animalForm, name: e.target.value })}
                                placeholder={t('Ex. Rocky', 'e.g. Rocky')}
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="portal-animal-species">{t('Espèce', 'Species')}</Label>
                            <Input
                                id="portal-animal-species"
                                value={animalForm.species}
                                onChange={(e) => setAnimalForm({ ...animalForm, species: e.target.value })}
                                placeholder={t('Ex. Chien, Chat…', 'e.g. Dog, Cat…')}
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-1.5">
                                <Label htmlFor="portal-animal-breed">
                                    {t('Race (facultatif)', 'Breed (optional)')}
                                </Label>
                                <Input
                                    id="portal-animal-breed"
                                    value={animalForm.breed}
                                    onChange={(e) => setAnimalForm({ ...animalForm, breed: e.target.value })}
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="portal-animal-sex">{t('Sexe (facultatif)', 'Sex (optional)')}</Label>
                                <Input
                                    id="portal-animal-sex"
                                    value={animalForm.sex}
                                    onChange={(e) => setAnimalForm({ ...animalForm, sex: e.target.value })}
                                    placeholder={t('Mâle / Femelle', 'Male / Female')}
                                />
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setAnimalOpen(false)}>
                            {t('Annuler', 'Cancel')}
                        </Button>
                        <Button type="button" disabled={savingAnimal} onClick={submitAnimal}>
                            {savingAnimal ? t('Ajout...', 'Adding...') : t('Ajouter', 'Add')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={reschedTarget !== null} onOpenChange={(o) => !o && setReschedTarget(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{t('Reprogrammer la demande', 'Reschedule request')}</DialogTitle>
                        <DialogDescription>
                            {reschedTarget
                                ? `${reschedTarget.representation_name} — ${reschedTarget.linked_animal_name ?? reschedTarget.animal_name ?? ''}`
                                : ''}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-3 py-2">
                        <div className="grid gap-1.5">
                            <Label htmlFor="portal-resched-date">{t('Nouvelle date', 'New date')}</Label>
                            <Input
                                id="portal-resched-date"
                                type="date"
                                min={today}
                                value={reschedDate}
                                onChange={(e) => {
                                    setReschedDate(e.target.value);
                                    setReschedTime('');
                                }}
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <Label>{t('Créneau disponible', 'Available slot')}</Label>
                            {loadingReschedSlots ? (
                                <p className="text-xs text-muted-foreground">{t('Chargement...', 'Loading...')}</p>
                            ) : reschedSlots.length === 0 ? (
                                <p className="text-xs text-muted-foreground">
                                    {t('Aucun créneau libre à cette date.', 'No slots available on this date.')}
                                </p>
                            ) : (
                                <div className="flex flex-wrap gap-2">
                                    {reschedSlots.map((s) => {
                                        const hhmm = slotHHMM(s.slot_time);
                                        const disabled = s.remaining <= 0 && !reschedTarget?.is_emergency;
                                        const selected = reschedTime === hhmm;
                                        return (
                                            <Button
                                                key={s.slot_time}
                                                type="button"
                                                size="sm"
                                                variant={selected ? 'default' : 'outline'}
                                                disabled={disabled}
                                                onClick={() => setReschedTime(hhmm)}
                                                className="font-mono text-xs tabular-nums"
                                            >
                                                {hhmm}
                                            </Button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setReschedTarget(null)}>
                            {t('Annuler', 'Cancel')}
                        </Button>
                        <Button type="button" disabled={savingResched || !reschedTime} onClick={submitReschedule}>
                            {savingResched ? t('Mise à jour...', 'Updating...') : t('Confirmer', 'Confirm')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </AppShell>
    );
}
