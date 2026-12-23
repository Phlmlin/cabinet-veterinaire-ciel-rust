import { useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import {
    AlertTriangle,
    ArrowUpRight,
    BadgeCheck,
    Boxes,
    Building2,
    CalendarCheck,
    CalendarDays,
    Check,
    CheckCircle2,
    ChevronRight,
    Clock,
    FileSignature,
    Phone,
    Siren,
    Syringe,
    Wallet,
} from 'lucide-react';
import { AppShell, EmptyState } from '@/components/app/AppShell';
import { VaccineAlerts } from '@/components/app/VaccineAlerts';
import { useI18n } from '@/lib/i18n';
import { statusLabel } from '@/lib/status';
import { pendingReminders, type VaccinationRow } from '@/lib/vaccines';
import { addDaysISO, formatDate, formatXAF, formatXAFAxis, lastMonthsKeys, monthLabel, shortTime } from '@/lib/format';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    ChartContainer,
    ChartLegend,
    ChartLegendContent,
    ChartTooltip,
    ChartTooltipContent,
} from '@/components/ui/chart';
import { cn } from '@/lib/utils';
import type { SharedPageProps } from '@/types';

type DashboardAppointment = {
    id: string;
    client_id?: string | null;
    animal_id?: string | null;
    scheduled_date?: string;
    scheduled_time: string;
    reason: string | null;
    is_emergency: boolean;
    status: string;
    species: string | null;
    client_name: string | null;
    client_phone: string | null;
    animal_name: string | null;
};

type BranchSummaryRow = {
    id: string;
    name: string;
    city: string;
    today_count: number;
    pending_count: number;
    outstanding_xaf: number;
    cash_today_net: number;
};

type DashboardProps = SharedPageProps & {
    today: string;
    todayAppointments: DashboardAppointment[];
    upcomingAppointments?: DashboardAppointment[];
    branchSummary?: BranchSummaryRow[];
    recentAppointments?: Array<{
        id: string;
        scheduled_date: string;
        status: string;
        is_emergency: boolean;
    }>;
    vaccineReminders?: VaccinationRow[];
    recentCash?: Array<{
        entry_date: string;
        amount_in_xaf: number;
        amount_out_xaf: number;
    }>;
    metrics: {
        siteRequestsCount: number;
        openContractsCount: number;
        vaccineAlertsCount: number;
        lowStockCount: number;
        expiringStockCount: number;
        expiringContractsCount: number;
        cashTodayIn: number;
        cashTodayOut: number;
        outstandingXaf: number;
        unpaidInvoicesCount?: number;
    };
};

function ChartEmpty({ title, description }: { title: string; description: string }) {
    return (
        <div className="flex h-full items-center justify-center">
            <EmptyState title={title} description={description} />
        </div>
    );
}

export default function Dashboard() {
    const { t } = useI18n();
    const { props } = usePage<DashboardProps>();
    const [confirmingId, setConfirmingId] = useState<string | null>(null);

    const today = props.today;
    const from30 = addDaysISO(today, -29);
    const todayAppts = props.todayAppointments;
    const upcomingAppts = props.upcomingAppointments ?? [];
    const branchSummary = props.branchSummary ?? [];
    const recent = props.recentAppointments ?? [];
    const m = props.metrics;

    const pendingCount = recent.filter((a) => a.status === 'a_confirmer').length || m.siteRequestsCount;
    const emergenciesCount = recent.filter((a) => a.is_emergency && a.status === 'a_confirmer').length;
    const confirmedTodayCount = todayAppts.filter((a) => a.status === 'confirme').length;
    const doneTodayCount = todayAppts.filter((a) => a.status === 'termine').length;
    const pendingVaccines = pendingReminders(props.vaccineReminders ?? []);
    const unpaidCount = m.unpaidInvoicesCount ?? (m.outstandingXaf > 0 ? 1 : 0);

    const cashTodayIn = Number(m.cashTodayIn ?? 0);
    const cashTodayOut = Number(m.cashTodayOut ?? 0);
    const cashTodayNet = cashTodayIn - cashTodayOut;
    const hasCashToday = cashTodayIn > 0 || cashTodayOut > 0;

    const perDay = (() => {
        const map = new Map<string, number>();
        for (let i = 0; i < 30; i++) map.set(addDaysISO(from30, i), 0);
        for (const a of recent) {
            if (map.has(a.scheduled_date)) map.set(a.scheduled_date, (map.get(a.scheduled_date) ?? 0) + 1);
        }
        return Array.from(map, ([date, count]) => ({ date: date.slice(5), count }));
    })();

    const months = lastMonthsKeys(12, today);
    const cashByMonth = (() => {
        const map = new Map<string, { month: string; entrees: number; sorties: number }>(
            months.map((mk) => [mk, { month: monthLabel(mk), entrees: 0, sorties: 0 }]),
        );
        for (const c of props.recentCash ?? []) {
            const key = c.entry_date.slice(0, 7);
            const cur = map.get(key);
            if (!cur) continue;
            cur.entrees += Number(c.amount_in_xaf);
            cur.sorties += Number(c.amount_out_xaf);
        }
        return months.map((mk) => map.get(mk)!);
    })();

    const hasAppointments = perDay.some((d) => d.count > 0);
    const hasCash = cashByMonth.some((row) => row.entrees > 0 || row.sorties > 0);

    const apptConfig = { count: { label: t('Rendez-vous', 'Appointments'), color: 'var(--color-chart-1)' } };
    const cashConfig = {
        entrees: { label: t('Entrées', 'In'), color: 'var(--color-chart-1)' },
        sorties: { label: t('Sorties', 'Out'), color: 'var(--color-chart-5)' },
    };

    const confirmAppointment = (id: string) => {
        setConfirmingId(id);
        router.patch(
            `/agenda/${id}`,
            { status: 'confirme' },
            {
                preserveScroll: true,
                onError: () => toast.error(t('Confirmation impossible.', 'Could not confirm appointment.')),
                onFinish: () => setConfirmingId(null),
            },
        );
    };

    type KpiLevel = 'none' | 'warn' | 'critical' | 'ok';
    const iconTone = (level: KpiLevel) =>
        level === 'critical'
            ? 'bg-destructive/10 text-destructive border-destructive/20'
            : level === 'warn'
              ? 'bg-warning/15 text-amber-700 dark:text-amber-400 border-warning/30'
              : level === 'ok'
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
                : 'bg-accent text-primary border-primary/15';

    const pillTone = (level: KpiLevel) =>
        level === 'critical'
            ? 'bg-destructive/10 text-destructive'
            : level === 'warn'
              ? 'bg-warning/15 text-amber-700 dark:text-amber-400'
              : level === 'ok'
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                : 'bg-secondary text-muted-foreground';

    const topKpis: Array<{
        icon: typeof CalendarCheck;
        label: string;
        value: string;
        to: string;
        level: KpiLevel;
        note: string;
        valueClass?: string;
    }> = [
        {
            icon: Siren,
            label: t('Urgences en attente', 'Pending emergencies'),
            value: String(emergenciesCount),
            to: '/agenda',
            level: emergenciesCount > 0 ? 'critical' : 'none',
            note:
                emergenciesCount > 0
                    ? t('Priorité immédiate', 'Immediate priority')
                    : t('Aucune urgence', 'No emergencies'),
        },
        {
            icon: Clock,
            label: t('Demandes à confirmer', 'Requests to confirm'),
            value: String(pendingCount),
            to: '/agenda',
            level: pendingCount > 0 ? 'warn' : 'none',
            note: pendingCount > 0 ? t('En attente de validation', 'Awaiting confirmation') : t('À jour', 'Caught up'),
        },
        {
            icon: CalendarCheck,
            label: t("Rendez-vous aujourd'hui", 'Appointments today'),
            value: String(todayAppts.length),
            to: '/agenda',
            level: 'none',
            note:
                todayAppts.length > 0
                    ? t(
                          `${confirmedTodayCount} confirmé · ${doneTodayCount} terminé`,
                          `${confirmedTodayCount} confirmed · ${doneTodayCount} done`,
                      )
                    : t('Aucun RDV prévu', 'None scheduled'),
        },
        {
            icon: Wallet,
            label: t('Caisse du jour', "Today's cash"),
            value: formatXAF(cashTodayNet),
            to: '/caisse',
            level: hasCashToday ? (cashTodayNet >= 0 ? 'ok' : 'warn') : 'none',
            note: hasCashToday
                ? `+${formatXAFAxis(cashTodayIn)} / -${formatXAFAxis(cashTodayOut)}`
                : t('Aucun mouvement', 'No movement'),
            valueClass: 'text-xl sm:text-2xl',
        },
    ];

    type AlertRow = {
        key: string;
        icon: typeof Syringe;
        label: string;
        count: number;
        hint?: string;
        to: string;
        level: 'warn' | 'critical';
    };

    const allAlerts: AlertRow[] = [
        {
            key: 'expiring-stock',
            icon: AlertTriangle,
            label: t('Périment sous 30 jours', 'Expiring within 30 days'),
            count: m.expiringStockCount,
            to: '/stock',
            level: 'critical',
        },
        {
            key: 'vaccines',
            icon: Syringe,
            label: t('Vaccins à renouveler (7 j)', 'Vaccines due (7d)'),
            count: m.vaccineAlertsCount,
            to: '/vaccins',
            level: 'warn',
        },
        {
            key: 'low-stock',
            icon: Boxes,
            label: t('Stocks faibles', 'Low stock'),
            count: m.lowStockCount,
            to: '/stock',
            level: 'warn',
        },
        {
            key: 'unpaid',
            icon: Wallet,
            label: t('Factures impayées', 'Unpaid invoices'),
            count: unpaidCount,
            hint: m.outstandingXaf > 0 ? formatXAF(m.outstandingXaf) : undefined,
            to: '/factures',
            level: 'warn',
        },
        {
            key: 'contracts',
            icon: FileSignature,
            label: t('Demandes de contrat', 'Contract requests'),
            count: m.openContractsCount,
            to: '/contrats',
            level: 'warn',
        },
        {
            key: 'hr-contracts',
            icon: BadgeCheck,
            label: t('Contrats RH échéance (30 j)', 'HR contracts ending (30d)'),
            count: m.expiringContractsCount,
            to: '/employes',
            level: 'warn',
        },
    ];

    const activeAlerts = allAlerts.filter((a) => a.count > 0);
    const totalActiveAlerts = activeAlerts.length;

    const renderAppointmentRow = (a: DashboardAppointment, showDate: boolean) => (
        <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex min-w-0 flex-1 items-start gap-3">
                <div className="flex shrink-0 flex-col items-center gap-0.5">
                    {showDate && a.scheduled_date ? (
                        <span className="font-mono text-[10px] font-medium text-muted-foreground tabular-nums">
                            {formatDate(a.scheduled_date).slice(0, 5)}
                        </span>
                    ) : null}
                    <span className="rounded-md bg-accent px-2 py-1 font-mono text-xs font-semibold text-primary tabular-nums">
                        {shortTime(a.scheduled_time)}
                    </span>
                </div>
                <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                        {a.animal_id ? (
                            <Link href={`/animaux/${a.animal_id}`} className="text-primary hover:underline">
                                {a.animal_name ?? '—'}
                            </Link>
                        ) : (
                            (a.animal_name ?? '—')
                        )}{' '}
                        <span className="font-normal text-muted-foreground">({a.species ?? '—'})</span>
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                        <span className="truncate">{a.client_name ?? '—'}</span>
                        {a.client_phone ? (
                            <a
                                href={`tel:${a.client_phone}`}
                                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                            >
                                <Phone className="size-3" />
                                {a.client_phone}
                            </a>
                        ) : null}
                    </p>
                    {a.reason ? <p className="mt-0.5 truncate text-xs text-muted-foreground/80">{a.reason}</p> : null}
                </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
                {a.is_emergency ? <Badge variant="destructive">{t('URGENCE', 'EMERGENCY')}</Badge> : null}
                <Badge variant="outline">{statusLabel(a.status, t)}</Badge>
                {a.status === 'a_confirmer' ? (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={confirmingId === a.id}
                        onClick={() => confirmAppointment(a.id)}
                        className="h-7 gap-1 px-2.5 text-xs"
                    >
                        <Check className="size-3.5" />
                        {t('Confirmer', 'Confirm')}
                    </Button>
                ) : null}
            </div>
        </li>
    );

    return (
        <AppShell
            eyebrow={t('Accueil / Agenda', 'Home / Schedule')}
            title={t('Tableau de bord', 'Dashboard')}
            description={t('Priorités du jour et alertes du cabinet', "Today's priorities and clinic alerts")}
            actions={
                <>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 font-mono text-xs font-medium text-muted-foreground tabular-nums">
                        <CalendarDays className="size-3.5 text-primary" />
                        {formatDate(today)}
                    </span>
                    <Button asChild size="sm" variant="outline">
                        <Link href="/factures">{t('Nouvelle facture', 'New invoice')}</Link>
                    </Button>
                    <Button asChild size="sm">
                        <Link href="/agenda">
                            {t("Ouvrir l'agenda", 'Open schedule')}
                            <ArrowUpRight className="size-3.5" />
                        </Link>
                    </Button>
                </>
            }
        >
            <Head title={t('Tableau de bord — Cabinet Vétérinaire CIEL', 'Dashboard — Cabinet Vétérinaire CIEL')} />

            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4" data-tour="dash-kpis">
                {topKpis.map((k) => (
                    <Link key={k.label} href={k.to} className="group block h-full">
                        <Card
                            className={cn(
                                'flex h-full flex-col justify-between transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-primary/40',
                                k.level === 'critical' && 'border-destructive/40 bg-destructive/[0.03]',
                                k.level === 'warn' && 'border-warning/50',
                            )}
                        >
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
                                    <strong
                                        className={cn(
                                            'font-mono font-bold leading-none text-foreground tabular-nums',
                                            k.valueClass ?? 'text-3xl',
                                        )}
                                    >
                                        {k.value}
                                    </strong>
                                    <span
                                        className={cn(
                                            'rounded-md px-2 py-0.5 text-[11px] font-medium tabular-nums',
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

            <div className="mt-6 grid gap-6 xl:grid-cols-[1.65fr_1fr] [&>*]:min-w-0">
                <Card className="flex flex-col" data-tour="dash-today">
                    <CardHeader className="flex shrink-0 flex-row items-center justify-between gap-2 pb-3">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <CalendarCheck className="size-4 text-primary" />
                            {t('Rendez-vous du jour', "Today's appointments")}
                            <Badge variant="secondary" className="font-mono tabular-nums">
                                {todayAppts.length}
                            </Badge>
                        </CardTitle>
                        <Link href="/agenda" className="text-xs font-medium text-primary hover:underline">
                            {t('Tout voir', 'View all')}
                        </Link>
                    </CardHeader>
                    <CardContent className="flex-1">
                        {todayAppts.length > 0 ? (
                            <ul className="divide-y divide-border">
                                {todayAppts.map((a) => renderAppointmentRow(a, false))}
                            </ul>
                        ) : (
                            <EmptyState
                                title={t("Aucun rendez-vous aujourd'hui", 'No appointments today')}
                                description={t(
                                    'Les rendez-vous planifiés pour la journée apparaîtront ici.',
                                    'Appointments scheduled for today will appear here.',
                                )}
                                action={
                                    <Button asChild size="sm">
                                        <Link href="/agenda">{t("Ouvrir l'agenda", 'Open schedule')}</Link>
                                    </Button>
                                }
                            />
                        )}

                        {upcomingAppts.length > 0 ? (
                            <div className="mt-4 border-t border-border pt-4">
                                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                    {t('Prochains rendez-vous', 'Upcoming appointments')}
                                </p>
                                <ul className="divide-y divide-border">
                                    {upcomingAppts.map((a) => renderAppointmentRow(a, true))}
                                </ul>
                            </div>
                        ) : null}
                    </CardContent>
                </Card>

                <div className="space-y-6" data-tour="dash-vaccines">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                            <CardTitle className="flex items-center gap-2 text-base">
                                <AlertTriangle
                                    className={cn(
                                        'size-4',
                                        totalActiveAlerts > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-primary',
                                    )}
                                />
                                {t("Alertes & points d'attention", 'Alerts & attention')}
                            </CardTitle>
                            {totalActiveAlerts > 0 ? (
                                <Badge variant="secondary" className="font-mono tabular-nums">
                                    {totalActiveAlerts}
                                </Badge>
                            ) : null}
                        </CardHeader>
                        <CardContent>
                            {activeAlerts.length === 0 ? (
                                <div className="flex items-center gap-2.5 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3.5 py-3 text-sm text-emerald-800 dark:text-emerald-300">
                                    <CheckCircle2 className="size-4 shrink-0" />
                                    <span className="font-medium">
                                        {t(
                                            'Tout est à jour — aucune alerte en cours.',
                                            'All caught up — no active alerts.',
                                        )}
                                    </span>
                                </div>
                            ) : (
                                <ul className="divide-y divide-border">
                                    {activeAlerts.map((a) => (
                                        <li key={a.key}>
                                            <Link
                                                href={a.to}
                                                className="flex items-center justify-between gap-3 rounded-md px-1 py-2.5 transition-colors hover:bg-accent/50"
                                            >
                                                <div className="flex min-w-0 items-center gap-3">
                                                    <span
                                                        className={cn(
                                                            'flex size-8 shrink-0 items-center justify-center rounded-lg border',
                                                            iconTone(a.level),
                                                        )}
                                                    >
                                                        <a.icon className="size-4" />
                                                    </span>
                                                    <div className="min-w-0">
                                                        <p className="truncate text-sm font-medium text-foreground">
                                                            {a.label}
                                                        </p>
                                                        {a.hint ? (
                                                            <p className="font-mono text-xs font-semibold text-primary tabular-nums">
                                                                {a.hint}
                                                            </p>
                                                        ) : null}
                                                    </div>
                                                </div>
                                                <div className="flex shrink-0 items-center gap-1.5">
                                                    <span
                                                        className={cn(
                                                            'rounded-md px-2 py-0.5 font-mono text-xs font-bold tabular-nums',
                                                            pillTone(a.level),
                                                        )}
                                                    >
                                                        {a.count}
                                                    </span>
                                                    <ChevronRight className="size-4 text-muted-foreground" />
                                                </div>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </CardContent>
                    </Card>

                    {pendingVaccines.length > 0 ? <VaccineAlerts reminders={pendingVaccines} className="mt-0" /> : null}
                </div>
            </div>

            {branchSummary.length > 1 ? (
                <Card className="mt-6">
                    <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Building2 className="size-4 text-primary" />
                            {t('Comparatif des cabinets', 'Branch overview')}
                        </CardTitle>
                        <Link href="/representations" className="text-xs font-medium text-primary hover:underline">
                            {t('Gérer les cabinets', 'Manage branches')}
                        </Link>
                    </CardHeader>
                    <CardContent className="overflow-x-auto">
                        <div className="min-w-[34rem] divide-y divide-border text-sm">
                            <div className="grid grid-cols-[1.5fr_repeat(4,1fr)] gap-3 pb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                <span>{t('Cabinet', 'Branch')}</span>
                                <span className="text-right">{t("RDV aujourd'hui", 'Today')}</span>
                                <span className="text-right">{t('À confirmer', 'To confirm')}</span>
                                <span className="text-right">{t('Impayés', 'Unpaid')}</span>
                                <span className="text-right">{t('Caisse du jour', "Today's cash")}</span>
                            </div>
                            {branchSummary.map((b) => (
                                <div
                                    key={b.id}
                                    className="grid grid-cols-[1.5fr_repeat(4,1fr)] items-center gap-3 py-2.5"
                                >
                                    <div className="min-w-0">
                                        <p className="truncate font-semibold text-foreground">{b.name}</p>
                                        <p className="truncate text-xs text-muted-foreground">{b.city}</p>
                                    </div>
                                    <span className="text-right font-mono tabular-nums">{b.today_count}</span>
                                    <span
                                        className={cn(
                                            'text-right font-mono tabular-nums',
                                            b.pending_count > 0 && 'font-semibold text-amber-700 dark:text-amber-400',
                                        )}
                                    >
                                        {b.pending_count}
                                    </span>
                                    <span className="text-right font-mono tabular-nums">
                                        {formatXAF(b.outstanding_xaf)}
                                    </span>
                                    <span className="text-right font-mono font-semibold text-foreground tabular-nums">
                                        {formatXAF(b.cash_today_net)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            ) : null}

            <div className="mt-6 grid gap-6 lg:grid-cols-2 [&>*]:min-w-0" data-tour="dash-charts">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-base">
                            {t('Rendez-vous par jour (30 j)', 'Appointments / day (30d)')}
                        </CardTitle>
                        <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                            30 j
                        </span>
                    </CardHeader>
                    <CardContent className="h-56 min-w-0 overflow-hidden">
                        {!hasAppointments ? (
                            <ChartEmpty
                                title={t('Aucun rendez-vous sur 30 jours', 'No appointments in 30 days')}
                                description={t(
                                    'Les rendez-vous enregistrés apparaîtront ici.',
                                    'Recorded appointments will appear here.',
                                )}
                            />
                        ) : (
                            <ChartContainer config={apptConfig} className="h-full w-full min-w-0">
                                <AreaChart data={perDay}>
                                    <CartesianGrid
                                        strokeDasharray="3 3"
                                        stroke="var(--color-border)"
                                        vertical={false}
                                    />
                                    <XAxis
                                        dataKey="date"
                                        tick={{ fontSize: 11 }}
                                        interval={4}
                                        tickLine={false}
                                        axisLine={false}
                                    />
                                    <YAxis
                                        allowDecimals={false}
                                        tick={{ fontSize: 11 }}
                                        tickLine={false}
                                        axisLine={false}
                                        width={28}
                                    />
                                    <ChartTooltip content={<ChartTooltipContent />} />
                                    <Area
                                        type="monotone"
                                        dataKey="count"
                                        stroke="var(--color-count)"
                                        strokeWidth={2.5}
                                        fill="var(--color-count)"
                                        fillOpacity={0.14}
                                    />
                                </AreaChart>
                            </ChartContainer>
                        )}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-base">
                            {t('Trésorerie mensuelle (Entrées / Sorties)', 'Monthly cash flow (In / Out)')}
                        </CardTitle>
                        <div className="flex items-center gap-3 text-xs font-medium">
                            <Link href="/caisse" className="text-primary hover:underline">
                                {t('Caisse', 'Cash book')}
                            </Link>
                            <Link href="/rapports" className="text-primary hover:underline">
                                {t('Rapports', 'Reports')}
                            </Link>
                        </div>
                    </CardHeader>
                    <CardContent className="h-56 min-w-0 overflow-hidden">
                        {!hasCash ? (
                            <ChartEmpty
                                title={t('Aucun mouvement de caisse', 'No cash movement')}
                                description={t(
                                    "Les entrées et sorties de caisse s'afficheront ici.",
                                    'Cash in and out will appear here.',
                                )}
                            />
                        ) : (
                            <ChartContainer config={cashConfig} className="h-full w-full min-w-0">
                                <BarChart data={cashByMonth}>
                                    <CartesianGrid
                                        strokeDasharray="3 3"
                                        stroke="var(--color-border)"
                                        vertical={false}
                                    />
                                    <XAxis dataKey="month" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                                    <YAxis
                                        tick={{ fontSize: 11 }}
                                        tickFormatter={formatXAFAxis}
                                        tickLine={false}
                                        axisLine={false}
                                        width={56}
                                    />
                                    <ChartTooltip
                                        content={<ChartTooltipContent formatter={(v) => formatXAF(Number(v))} />}
                                    />
                                    <ChartLegend content={<ChartLegendContent />} />
                                    <Bar dataKey="entrees" fill="var(--color-entrees)" radius={[6, 6, 0, 0]} />
                                    <Bar dataKey="sorties" fill="var(--color-sorties)" radius={[6, 6, 0, 0]} />
                                </BarChart>
                            </ChartContainer>
                        )}
                    </CardContent>
                </Card>
            </div>
        </AppShell>
    );
}
