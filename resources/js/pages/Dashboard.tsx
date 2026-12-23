import { Head, Link, usePage } from '@inertiajs/react';
import { Area, AreaChart, Pie, PieChart, Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from 'recharts';
import {
    AlertTriangle,
    ArrowUpRight,
    BadgeCheck,
    CalendarCheck,
    CalendarDays,
    Siren,
    Syringe,
    Wallet,
    Boxes,
    Clock,
    FileSignature,
    MapPin,
} from 'lucide-react';
import { AppShell, EmptyState } from '@/components/app/AppShell';
import { VaccineAlerts } from '@/components/app/VaccineAlerts';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { useI18n } from '@/lib/i18n';
import { useClinic } from '@/lib/clinic';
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

type DashboardProps = SharedPageProps & {
    today: string;
    todayAppointments: Array<{
        id: string;
        scheduled_time: string;
        reason: string | null;
        is_emergency: boolean;
        status: string;
        species: string | null;
        client_name: string | null;
        client_phone: string | null;
        animal_name: string | null;
    }>;
    recentAppointments?: Array<{
        id: string;
        scheduled_date: string;
        status: string;
        is_emergency: boolean;
    }>;
    vaccineReminders?: VaccinationRow[];
    recentPayments?: Array<{
        invoice_id: string;
        amount_xaf: number;
        paid_on: string;
    }>;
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

const STATUS_COLORS: Record<string, string> = {
    a_confirmer: 'var(--color-chart-4)',
    confirme: 'var(--color-chart-1)',
    termine: 'var(--color-chart-2)',
    annule: 'var(--color-border)',
    absent: 'var(--color-muted-foreground)',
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
    const clinic = useClinic();
    const { props } = usePage<DashboardProps>();
    const isAdmin = props.auth?.isAdmin ?? false;
    const profile = props.auth?.profile;
    const user = props.auth?.user;

    const displayName = profile?.full_name?.trim() || user?.name?.trim() || user?.email || t('Utilisateur', 'User');
    const needsProfileName = !profile?.full_name?.trim() || profile.full_name.trim().toLowerCase() === 'administrateur';

    const today = props.today;
    const from30 = addDaysISO(today, -29);
    const recent = props.recentAppointments ?? [];
    const m = props.metrics;

    const pending = recent.filter((a) => a.status === 'a_confirmer');
    const emergencies = recent.filter((a) => a.is_emergency && a.status === 'a_confirmer');
    const pendingVaccines = pendingReminders(props.vaccineReminders ?? []);

    const perDay = (() => {
        const map = new Map<string, number>();
        for (let i = 0; i < 30; i++) map.set(addDaysISO(from30, i), 0);
        for (const a of recent) {
            if (map.has(a.scheduled_date)) map.set(a.scheduled_date, (map.get(a.scheduled_date) ?? 0) + 1);
        }
        return Array.from(map, ([date, count]) => ({ date: date.slice(5), count }));
    })();

    const byStatus = (() => {
        const map = new Map<string, number>();
        for (const a of recent) map.set(a.status, (map.get(a.status) ?? 0) + 1);
        return Array.from(map, ([status, value]) => ({
            status,
            value,
            label: statusLabel(status, t),
        })).sort((a, b) => b.value - a.value);
    })();
    const totalRecentAppts = byStatus.reduce((s, item) => s + item.value, 0);

    const months = lastMonthsKeys(12, today);

    const revenueByMonth = (() => {
        const map = new Map<string, number>(months.map((mk) => [mk, 0]));
        for (const p of props.recentPayments ?? []) {
            if (!p.paid_on) continue;
            const key = p.paid_on.slice(0, 7);
            if (map.has(key)) map.set(key, (map.get(key) ?? 0) + Number(p.amount_xaf));
        }
        return months.map((mk) => ({ month: monthLabel(mk), total: map.get(mk) ?? 0 }));
    })();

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
    const hasRevenue = revenueByMonth.some((row) => row.total > 0);
    const hasCash = cashByMonth.some((row) => row.entrees > 0 || row.sorties > 0);

    const apptConfig = { count: { label: t('Rendez-vous', 'Appointments'), color: 'var(--color-chart-1)' } };
    const revenueConfig = { total: { label: t('Encaissé', 'Collected'), color: 'var(--color-chart-1)' } };
    const cashConfig = {
        entrees: { label: t('Entrées', 'In'), color: 'var(--color-chart-1)' },
        sorties: { label: t('Sorties', 'Out'), color: 'var(--color-chart-5)' },
    };
    const statusConfig = { value: { label: t('Rendez-vous', 'Appointments') } };

    type KpiItem = {
        icon: typeof CalendarCheck;
        label: string;
        value: number;
        to: string;
        level: 'none' | 'warn' | 'critical';
        hint?: string;
        note: string;
    };

    const unpaidCount = m.unpaidInvoicesCount ?? (m.outstandingXaf > 0 ? 1 : 0);

    const kpis: KpiItem[] = [
        {
            icon: CalendarCheck,
            label: t("Rendez-vous aujourd'hui", 'Appointments today'),
            value: props.todayAppointments.length,
            to: '/agenda',
            level: 'none',
            note: t('Planifiés ce jour', 'Scheduled today'),
        },
        {
            icon: Clock,
            label: t('Demandes à confirmer', 'Requests to confirm'),
            value: pending.length || m.siteRequestsCount,
            to: '/agenda',
            level: pending.length > 0 || m.siteRequestsCount > 0 ? 'warn' : 'none',
            note:
                pending.length > 0 || m.siteRequestsCount > 0
                    ? t('En attente de validation', 'Awaiting confirmation')
                    : t('Tout est à jour', 'All caught up'),
        },
        {
            icon: Siren,
            label: t('Urgences en attente', 'Pending emergencies'),
            value: emergencies.length,
            to: '/agenda',
            level: emergencies.length > 0 ? 'critical' : 'none',
            note:
                emergencies.length > 0
                    ? t('Priorité immédiate', 'Immediate priority')
                    : t('Aucune urgence', 'No emergencies'),
        },
        {
            icon: Syringe,
            label: t('Vaccins à renouveler', 'Vaccines due'),
            value: m.vaccineAlertsCount,
            to: '/vaccins',
            level: m.vaccineAlertsCount > 0 ? 'warn' : 'none',
            note: t('Sous 7 jours', 'Within 7 days'),
        },
        {
            icon: Wallet,
            label: t('Factures impayées', 'Unpaid invoices'),
            value: unpaidCount,
            to: '/factures',
            level: unpaidCount > 0 ? 'warn' : 'none',
            hint: m.outstandingXaf > 0 ? formatXAF(m.outstandingXaf) : undefined,
            note: t('Solde restant dû', 'Remaining balance'),
        },
        {
            icon: Boxes,
            label: t('Stocks faibles', 'Low stock'),
            value: m.lowStockCount,
            to: '/stock',
            level: m.lowStockCount > 0 ? 'warn' : 'none',
            note: t("Sous le seuil d'alerte", 'Below threshold'),
        },
        {
            icon: AlertTriangle,
            label: t('Périment sous 30 jours', 'Expiring within 30 days'),
            value: m.expiringStockCount,
            to: '/stock',
            level: m.expiringStockCount > 0 ? 'critical' : 'none',
            note: t('Contrôle péremption', 'Expiry check'),
        },
        {
            icon: FileSignature,
            label: t('Demandes de contrat', 'Contract requests'),
            value: m.openContractsCount,
            to: '/contrats',
            level: m.openContractsCount > 0 ? 'warn' : 'none',
            note: t('À traiter', 'To process'),
        },
        {
            icon: BadgeCheck,
            label: t('Contrats échéance (30 j)', 'Contracts ending (30 d)'),
            value: m.expiringContractsCount,
            to: '/employes',
            level: m.expiringContractsCount > 0 ? 'warn' : 'none',
            note: t('Ressources humaines', 'Human resources'),
        },
    ];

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

    return (
        <AppShell
            eyebrow={t('Accueil / Agenda', 'Home / Schedule')}
            title={t('Tableau de bord', 'Dashboard')}
            description={t('Vue du jour et tendances du cabinet', "Today's view and clinic trends")}
        >
            <Head title={t('Tableau de bord — Cabinet Vétérinaire CIEL', 'Dashboard — Cabinet Vétérinaire CIEL')} />
            <div className="grid gap-4 lg:grid-cols-[1.65fr_1fr]">
                <div className="surface-banner relative overflow-hidden rounded-[var(--panel-radius)] p-6 text-white shadow-card">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1 font-mono text-xs font-medium text-white tabular-nums backdrop-blur-sm">
                            <CalendarDays className="size-3.5" />
                            {formatDate(today)}
                        </span>
                        <span className="text-xs font-medium text-white/80">
                            {isAdmin ? t('Direction clinique', 'Clinic management') : t('Secrétariat', 'Front desk')}
                        </span>
                    </div>

                    <h2 className="mt-4 text-xl font-bold tracking-tight text-white sm:text-2xl">
                        {t('Bonjour,', 'Hello,')} {displayName}
                    </h2>
                    {needsProfileName ? (
                        <Link
                            href="/compte"
                            className="mt-1 inline-block text-xs font-medium text-white/80 underline-offset-4 hover:text-white hover:underline"
                        >
                            {t('Compléter mon profil', 'Complete my profile')}
                        </Link>
                    ) : null}
                    <p className="mt-1.5 max-w-xl text-sm text-white/85">
                        {t(
                            `${props.todayAppointments.length} rendez-vous prévus aujourd'hui, ${pending.length} demande(s) à confirmer et ${emergencies.length} urgence(s) en attente.`,
                            `${props.todayAppointments.length} appointments scheduled today, ${pending.length} request(s) to confirm and ${emergencies.length} pending emergency(ies).`,
                        )}
                    </p>

                    <div className="mt-5 flex flex-wrap items-center gap-3">
                        <Button asChild size="sm" className="bg-white text-[var(--brand-ink)] hover:bg-white/90">
                            <Link href="/agenda">
                                {t("Ouvrir l'agenda", 'Open schedule')}
                                <ArrowUpRight className="size-3.5" />
                            </Link>
                        </Button>
                        <Button
                            asChild
                            size="sm"
                            variant="outline"
                            className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                        >
                            <Link href="/factures">{t('Nouvelle facture', 'New invoice')}</Link>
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
                            {isAdmin ? (
                                <Link href="/parametres" className="text-xs font-medium text-primary hover:underline">
                                    {t('Gérer', 'Manage')}
                                </Link>
                            ) : null}
                        </div>
                    </CardHeader>
                    <CardContent className="grid grid-cols-3 gap-2 border-t border-border pt-4 text-center">
                        <div>
                            <p className="text-[11px] text-muted-foreground">{t('Impayés', 'Unpaid')}</p>
                            <p className="mt-0.5 font-mono text-base font-bold text-foreground tabular-nums">
                                {unpaidCount}
                            </p>
                        </div>
                        <div className="border-x border-border">
                            <p className="text-[11px] text-muted-foreground">{t('Stocks bas', 'Low stock')}</p>
                            <p className="mt-0.5 font-mono text-base font-bold text-foreground tabular-nums">
                                {m.lowStockCount}
                            </p>
                        </div>
                        <div>
                            <p className="text-[11px] text-muted-foreground">{t('Contrats', 'Contracts')}</p>
                            <p className="mt-0.5 font-mono text-base font-bold text-foreground tabular-nums">
                                {m.openContractsCount}
                            </p>
                        </div>
                    </CardContent>
                </Card>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-4 xl:grid-cols-4" data-tour="dash-kpis">
                {kpis.slice(0, 4).map((k) => (
                    <Link key={k.to + k.label} href={k.to} className="group block h-full">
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
                                <div className="mt-4 flex items-end justify-between gap-2">
                                    <strong className="font-mono text-3xl font-bold leading-none text-foreground tabular-nums">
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

            <div className="mt-6 grid gap-6 xl:grid-cols-[1.55fr_1fr] [&>*]:min-w-0">
                <div className="space-y-6" data-tour="dash-charts">
                    <div className="grid gap-6 md:grid-cols-2 [&>*]:min-w-0">
                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between pb-2">
                                <CardTitle className="text-base">
                                    {t('Rendez-vous par jour (30 j)', 'Appointments / day (30d)')}
                                </CardTitle>
                                <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                                    30 j
                                </span>
                            </CardHeader>
                            <CardContent className="h-64 min-w-0 overflow-hidden">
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
                                    {t('Répartition des statuts', 'Status breakdown')}
                                </CardTitle>
                                <span className="rounded-md bg-secondary px-2 py-0.5 font-mono text-[11px] font-medium text-muted-foreground tabular-nums">
                                    {totalRecentAppts}
                                </span>
                            </CardHeader>
                            <CardContent className="h-64 min-w-0 overflow-hidden">
                                {byStatus.length === 0 ? (
                                    <ChartEmpty
                                        title={t('Aucune donnée', 'No data')}
                                        description={t(
                                            "La répartition s'affichera dès le premier rendez-vous.",
                                            'The breakdown appears with the first appointment.',
                                        )}
                                    />
                                ) : (
                                    <ChartContainer config={statusConfig} className="h-full w-full min-w-0">
                                        <PieChart>
                                            <Pie
                                                data={byStatus}
                                                dataKey="value"
                                                nameKey="label"
                                                innerRadius="52%"
                                                outerRadius="78%"
                                                paddingAngle={3}
                                            >
                                                {byStatus.map((s) => (
                                                    <Cell
                                                        key={s.status}
                                                        fill={STATUS_COLORS[s.status] ?? 'var(--color-chart-3)'}
                                                    />
                                                ))}
                                            </Pie>
                                            <ChartTooltip content={<ChartTooltipContent hideIndicator />} />
                                            <ChartLegend />
                                        </PieChart>
                                    </ChartContainer>
                                )}
                            </CardContent>
                        </Card>
                    </div>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-base">
                                {t('Chiffre encaissé par mois', 'Revenue collected per month')}
                            </CardTitle>
                            <Link href="/rapports" className="text-xs font-medium text-primary hover:underline">
                                {t('Rapports', 'Reports')}
                            </Link>
                        </CardHeader>
                        <CardContent className="h-64 min-w-0 overflow-hidden">
                            {!hasRevenue ? (
                                <ChartEmpty
                                    title={t('Aucun encaissement', 'No collections yet')}
                                    description={t(
                                        'Les factures payées alimenteront ce graphique.',
                                        'Paid invoices will feed this chart.',
                                    )}
                                />
                            ) : (
                                <ChartContainer config={revenueConfig} className="h-full w-full min-w-0">
                                    <BarChart data={revenueByMonth}>
                                        <CartesianGrid
                                            strokeDasharray="3 3"
                                            stroke="var(--color-border)"
                                            vertical={false}
                                        />
                                        <XAxis
                                            dataKey="month"
                                            tick={{ fontSize: 11 }}
                                            tickLine={false}
                                            axisLine={false}
                                        />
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
                                        <Bar dataKey="total" fill="var(--color-total)" radius={[6, 6, 0, 0]} />
                                    </BarChart>
                                </ChartContainer>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardTitle className="text-base">
                                {t('Caisse : entrées / sorties par mois', 'Cash: in / out per month')}
                            </CardTitle>
                            <Link href="/caisse" className="text-xs font-medium text-primary hover:underline">
                                {t('Voir la caisse', 'Open cash book')}
                            </Link>
                        </CardHeader>
                        <CardContent className="h-64 min-w-0 overflow-hidden">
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
                                        <XAxis
                                            dataKey="month"
                                            tick={{ fontSize: 11 }}
                                            tickLine={false}
                                            axisLine={false}
                                        />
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

                <div className="space-y-6">
                    <Card className="flex max-h-[28rem] flex-col" data-tour="dash-today">
                        <CardHeader className="flex shrink-0 flex-row items-center justify-between pb-3">
                            <CardTitle className="text-base">
                                {t('Rendez-vous du jour', "Today's appointments")}
                            </CardTitle>
                            <Link href="/agenda" className="text-xs font-medium text-primary hover:underline">
                                {t('Tout voir', 'View all')}
                            </Link>
                        </CardHeader>
                        <CardContent className="overflow-y-auto">
                            {props.todayAppointments.length === 0 ? (
                                <EmptyState
                                    title={t("Aucun rendez-vous aujourd'hui", 'No appointments today')}
                                    description={t(
                                        'Les nouveaux rendez-vous apparaîtront ici.',
                                        'New appointments will appear here.',
                                    )}
                                    action={
                                        <Button asChild size="sm">
                                            <Link href="/agenda">{t("Ouvrir l'agenda", 'Open schedule')}</Link>
                                        </Button>
                                    }
                                />
                            ) : (
                                <ul className="divide-y divide-border">
                                    {props.todayAppointments.map((a) => (
                                        <li key={a.id} className="flex items-start justify-between gap-3 py-3">
                                            <div className="flex min-w-0 items-start gap-3">
                                                <span className="mt-0.5 rounded-md bg-accent px-2 py-1 font-mono text-xs font-semibold text-primary tabular-nums">
                                                    {shortTime(a.scheduled_time)}
                                                </span>
                                                <div className="min-w-0">
                                                    <p className="truncate text-sm font-semibold text-foreground">
                                                        {a.animal_name ?? '—'}{' '}
                                                        <span className="font-normal text-muted-foreground">
                                                            ({a.species ?? '—'})
                                                        </span>
                                                    </p>
                                                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                                                        {a.client_name ?? '—'} · {a.client_phone ?? '—'}
                                                    </p>
                                                    {a.reason ? (
                                                        <p className="mt-0.5 truncate text-xs text-muted-foreground/80">
                                                            {a.reason}
                                                        </p>
                                                    ) : null}
                                                </div>
                                            </div>
                                            <div className="flex shrink-0 flex-col items-end gap-1">
                                                {a.is_emergency ? (
                                                    <Badge variant="destructive">{t('URGENCE', 'EMERGENCY')}</Badge>
                                                ) : null}
                                                <Badge variant="outline">{statusLabel(a.status, t)}</Badge>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </CardContent>
                    </Card>

                    <div data-tour="dash-vaccines">
                        <VaccineAlerts reminders={pendingVaccines} className="mt-0" />
                    </div>
                </div>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                {kpis.slice(4).map((k) => (
                    <Link key={k.label} href={k.to} className="group block h-full">
                        <Card className="h-full transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-primary/40">
                            <CardContent className="flex items-center gap-3.5 p-4">
                                <span
                                    className={cn(
                                        'flex size-10 shrink-0 items-center justify-center rounded-lg border',
                                        iconTone(k.level),
                                    )}
                                >
                                    <k.icon className="size-4" />
                                </span>
                                <div className="min-w-0">
                                    <p className="font-mono text-xl font-bold text-foreground tabular-nums">
                                        {k.value}
                                    </p>
                                    <p className="truncate text-xs font-medium text-muted-foreground">{k.label}</p>
                                    {k.hint ? (
                                        <p className="mt-0.5 font-mono text-xs font-semibold text-primary tabular-nums">
                                            {k.hint}
                                        </p>
                                    ) : null}
                                </div>
                            </CardContent>
                        </Card>
                    </Link>
                ))}
            </div>
        </AppShell>
    );
}
