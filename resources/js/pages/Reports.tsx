import { Fragment, useMemo, useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { ChevronDown, ChevronRight, Download, Printer } from 'lucide-react';
import { AppShell } from '@/components/app/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { addDaysISO, formatDate, formatXAF, formatXAFAxis, todayISO } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { contractLabel } from '@/lib/status';

interface ClientReportEvent {
    date: string;
    kind: string;
    label: string;
    amount: number | null;
}

interface ClientReportLine {
    key: string;
    id: string | null;
    name: string;
    phone: string;
    quartier: string;
    contract: string;
    animals: string[];
    events: ClientReportEvent[];
    billed: number;
    paid: number;
    due: number;
}

interface ReportsProps {
    from: string;
    to: string;
    clients: ClientReportLine[];
    summary: {
        totalBilled: number;
        totalPaid: number;
        totalDue: number;
        cashIn: number;
        cashOut: number;
        appointmentsCount: number;
        consultationsCount: number;
        vaccinationsCount: number;
    };
}

export default function Reports({ from, to, clients, summary }: ReportsProps) {
    const { t } = useI18n();
    const today = todayISO();
    const [fromInput, setFromInput] = useState(from);
    const [toInput, setToInput] = useState(to);
    const [expanded, setExpanded] = useState<Record<string, boolean>>({});

    function applyRange(nextFrom: string, nextTo: string) {
        setFromInput(nextFrom);
        setToInput(nextTo);
        router.get('/rapports', { from: nextFrom, to: nextTo }, { preserveState: true, replace: true });
    }

    const collectedPerDay = useMemo(() => {
        const map = new Map<string, number>();
        for (const c of clients) {
            for (const ev of c.events) {
                if (ev.kind === 'paiement' && ev.amount) {
                    map.set(ev.date, (map.get(ev.date) ?? 0) + ev.amount);
                }
            }
        }
        return Array.from(map.entries())
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([day, total]) => ({ day: formatDate(day), total }));
    }, [clients]);

    const kpis = [
        { label: t('Total facturé', 'Total billed'), value: formatXAF(summary.totalBilled) },
        { label: t('Encaissé clients', 'Client payments'), value: formatXAF(summary.totalPaid) },
        { label: t('Reste à recouvrer', 'Outstanding'), value: formatXAF(summary.totalDue) },
        { label: t('Solde caisse période', 'Period cash net'), value: formatXAF(summary.cashIn - summary.cashOut) },
        { label: t('Rendez-vous', 'Appointments'), value: String(summary.appointmentsCount) },
        { label: t('Consultations', 'Consultations'), value: String(summary.consultationsCount) },
        { label: t('Vaccins', 'Vaccinations'), value: String(summary.vaccinationsCount) },
    ];

    return (
        <AppShell title={t('Rapports & Statistiques', 'Reports & Analytics')}>
            <Head title={t('Rapports & Statistiques', 'Reports & Analytics')} />

            <div className="space-y-6">
                <div className="no-print flex flex-wrap items-end justify-between gap-3">
                    <div className="flex flex-wrap items-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => applyRange(addDaysISO(today, -6), today)}>
                            {t('7 jours', '7 days')}
                        </Button>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => applyRange(`${today.slice(0, 7)}-01`, today)}
                        >
                            {t('Ce mois', 'This month')}
                        </Button>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => applyRange(`${today.slice(0, 4)}-01-01`, today)}
                        >
                            {t('Cette année', 'This year')}
                        </Button>
                        <div className="grid gap-1">
                            <Label className="text-xs">{t('Du', 'From')}</Label>
                            <Input
                                type="date"
                                value={fromInput}
                                onChange={(e) => applyRange(e.target.value, toInput)}
                            />
                        </div>
                        <div className="grid gap-1">
                            <Label className="text-xs">{t('Au', 'To')}</Label>
                            <Input
                                type="date"
                                value={toInput}
                                onChange={(e) => applyRange(fromInput, e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => window.print()} className="gap-1.5">
                            <Printer className="size-4" />
                            {t('Imprimer', 'Print')}
                        </Button>
                        <Button asChild size="sm" variant="outline" className="gap-1.5">
                            <a
                                href={`/rapports/export.csv?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`}
                            >
                                <Download className="size-4" />
                                {t('Exporter CSV', 'Export CSV')}
                            </a>
                        </Button>
                    </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {kpis.map((k) => (
                        <Card key={k.label}>
                            <CardContent className="pt-4">
                                <p className="text-xs text-muted-foreground">{k.label}</p>
                                <p className="mt-1 text-xl font-semibold tabular-nums">{k.value}</p>
                            </CardContent>
                        </Card>
                    ))}
                </div>

                <Card className="no-print">
                    <CardHeader>
                        <CardTitle className="text-base">
                            {t('Encaissements par jour', 'Collections per day')}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="h-64">
                        {collectedPerDay.length === 0 ? (
                            <p className="py-16 text-center text-sm text-muted-foreground">
                                {t('Aucun encaissement sur la période.', 'No payments in this period.')}
                            </p>
                        ) : (
                            <ChartContainer
                                config={{ total: { label: t('Encaissé', 'Collected'), color: 'var(--chart-1)' } }}
                                className="h-full w-full"
                            >
                                <BarChart data={collectedPerDay}>
                                    <CartesianGrid
                                        strokeDasharray="3 3"
                                        stroke="var(--color-border)"
                                        vertical={false}
                                    />
                                    <XAxis dataKey="day" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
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
                                    <Bar dataKey="total" fill="var(--color-total)" radius={[4, 4, 0, 0]} />
                                </BarChart>
                            </ChartContainer>
                        )}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">
                            {t('Activité détaillée par client', 'Detailed client activity')} ({clients.length})
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-8" />
                                    <TableHead>{t('Client', 'Client')}</TableHead>
                                    <TableHead>{t('Animaux', 'Animals')}</TableHead>
                                    <TableHead>{t('Contrat', 'Contract')}</TableHead>
                                    <TableHead className="text-right">{t('Facturé', 'Billed')}</TableHead>
                                    <TableHead className="text-right">{t('Payé', 'Paid')}</TableHead>
                                    <TableHead className="text-right">{t('Reste dû', 'Due')}</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {clients.length === 0 ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={7}
                                            className="py-8 text-center text-sm text-muted-foreground"
                                        >
                                            {t('Aucune activité sur la période.', 'No activity in this period.')}
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    clients.map((c) => {
                                        const isOpen = !!expanded[c.key];
                                        return (
                                            <Fragment key={c.key}>
                                                <TableRow
                                                    className="cursor-pointer hover:bg-accent/40"
                                                    onClick={() =>
                                                        setExpanded((prev) => ({ ...prev, [c.key]: !prev[c.key] }))
                                                    }
                                                >
                                                    <TableCell>
                                                        {isOpen ? (
                                                            <ChevronDown className="size-4" />
                                                        ) : (
                                                            <ChevronRight className="size-4" />
                                                        )}
                                                    </TableCell>
                                                    <TableCell>
                                                        {c.id ? (
                                                            <Link
                                                                href={`/clients/${c.id}`}
                                                                className="font-medium text-primary hover:underline"
                                                                onClick={(e) => e.stopPropagation()}
                                                            >
                                                                {c.name}
                                                            </Link>
                                                        ) : (
                                                            <span className="font-medium">{c.name}</span>
                                                        )}
                                                        {(c.phone || c.quartier) && (
                                                            <p className="text-xs text-muted-foreground">
                                                                {[c.phone, c.quartier].filter(Boolean).join(' · ')}
                                                            </p>
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="text-xs text-muted-foreground">
                                                        {c.animals.join(', ') || '—'}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge variant="outline" className="text-[11px]">
                                                            {contractLabel(c.contract, t)}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right text-sm tabular-nums">
                                                        {formatXAF(c.billed)}
                                                    </TableCell>
                                                    <TableCell className="text-right text-sm text-success tabular-nums">
                                                        {formatXAF(c.paid)}
                                                    </TableCell>
                                                    <TableCell
                                                        className={`text-right text-sm font-semibold tabular-nums ${
                                                            c.due > 0 ? 'text-warning' : ''
                                                        }`}
                                                    >
                                                        {formatXAF(c.due)}
                                                    </TableCell>
                                                </TableRow>
                                                {isOpen && (
                                                    <TableRow className="bg-muted/25">
                                                        <TableCell colSpan={7} className="p-3">
                                                            <div className="space-y-1.5 pl-6">
                                                                {c.events.map((ev, idx) => (
                                                                    <div
                                                                        key={idx}
                                                                        className="flex items-center justify-between text-xs"
                                                                    >
                                                                        <div className="flex items-center gap-2">
                                                                            <span className="font-mono text-muted-foreground">
                                                                                {formatDate(ev.date)}
                                                                            </span>
                                                                            <Badge
                                                                                variant="secondary"
                                                                                className="text-[10px]"
                                                                            >
                                                                                {ev.kind}
                                                                            </Badge>
                                                                            <span>{ev.label}</span>
                                                                        </div>
                                                                        {ev.amount != null && (
                                                                            <span className="font-medium tabular-nums">
                                                                                {formatXAF(ev.amount)}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </TableCell>
                                                    </TableRow>
                                                )}
                                            </Fragment>
                                        );
                                    })
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>
        </AppShell>
    );
}
