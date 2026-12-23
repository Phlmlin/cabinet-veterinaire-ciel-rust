import { useState } from 'react';
import { Head, router } from '@inertiajs/react';
import { Search, ShieldAlert } from 'lucide-react';
import { AppShell } from '@/components/app/AppShell';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { auditActionLabel, auditFieldLabel, auditValueLabel, isAuditUpdateAction, parseAuditUpdate } from '@/lib/audit';
import { formatDate } from '@/lib/format';
import { useI18n } from '@/lib/i18n';

interface AuditLogRow {
    id: string;
    actor_id: string | null;
    actor_email: string | null;
    action: string;
    table_name: string;
    record_id: string | null;
    summary: Record<string, unknown> | null;
    created_at: string;
}

interface AuditProps {
    logs: AuditLogRow[];
    actions: string[];
    from: string;
    to: string;
    filters: {
        action: string;
        table_name: string;
        q: string;
    };
}

export default function Audit({ logs, actions, from, to, filters }: AuditProps) {
    const { t } = useI18n();
    const [fromInput, setFromInput] = useState(from);
    const [toInput, setToInput] = useState(to);
    const [actionInput, setActionInput] = useState(filters.action || 'all');
    const [qInput, setQInput] = useState(filters.q || '');

    function applyFilter(next: { from?: string; to?: string; action?: string; q?: string }) {
        const params = {
            from: next.from ?? fromInput,
            to: next.to ?? toInput,
            action: next.action ?? actionInput,
            q: next.q ?? qInput,
        };
        setFromInput(params.from);
        setToInput(params.to);
        setActionInput(params.action);
        setQInput(params.q);
        router.get('/journal', params, { preserveState: true, replace: true });
    }

    return (
        <AppShell title={t('Journal d’audit', 'Audit log')}>
            <Head title={t('Journal d’audit', 'Audit log')} />

            <div className="space-y-4">
                <div className="flex flex-wrap items-end gap-3">
                    <div className="relative min-w-60 flex-1 max-w-sm">
                        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            value={qInput}
                            onChange={(e) => applyFilter({ q: e.target.value })}
                            placeholder={t('Acteur, action, détails…', 'Actor, action, details…')}
                            className="pl-9"
                        />
                    </div>
                    <div className="grid gap-1">
                        <Label className="text-xs">{t('Du', 'From')}</Label>
                        <Input type="date" value={fromInput} onChange={(e) => applyFilter({ from: e.target.value })} />
                    </div>
                    <div className="grid gap-1">
                        <Label className="text-xs">{t('Au', 'To')}</Label>
                        <Input type="date" value={toInput} onChange={(e) => applyFilter({ to: e.target.value })} />
                    </div>
                    <div className="grid gap-1">
                        <Label className="text-xs">{t('Action', 'Action')}</Label>
                        <Select value={actionInput} onValueChange={(v) => applyFilter({ action: v })}>
                            <SelectTrigger className="w-52">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">{t('Toutes les actions', 'All actions')}</SelectItem>
                                {actions.map((a) => (
                                    <SelectItem key={a} value={a}>
                                        {auditActionLabel(a, t)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                {logs.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-[var(--panel-radius)] border border-dashed py-12 text-center">
                        <ShieldAlert className="mb-2 size-8 text-muted-foreground" />
                        <p className="text-sm text-muted-foreground">
                            {t('Aucune trace d’audit sur cette période.', 'No audit entries in this period.')}
                        </p>
                    </div>
                ) : (
                    <Card>
                        <CardContent className="p-0">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>{t('Date', 'Date')}</TableHead>
                                        <TableHead>{t('Acteur', 'Actor')}</TableHead>
                                        <TableHead>{t('Action', 'Action')}</TableHead>
                                        <TableHead>{t('Table', 'Table')}</TableHead>
                                        <TableHead>{t('Détails', 'Details')}</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {logs.map((log) => {
                                        const parsed = isAuditUpdateAction(log.action)
                                            ? parseAuditUpdate(log.summary)
                                            : null;
                                        return (
                                            <TableRow key={log.id}>
                                                <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                                                    {formatDate(log.created_at.slice(0, 10))}{' '}
                                                    {log.created_at.slice(11, 19)}
                                                </TableCell>
                                                <TableCell className="text-xs">
                                                    {log.actor_email ?? t('Système', 'System')}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline" className="text-xs">
                                                        {auditActionLabel(log.action, t)}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="font-mono text-xs text-muted-foreground">
                                                    {log.table_name}
                                                </TableCell>
                                                <TableCell className="max-w-md text-xs">
                                                    {parsed?.changes ? (
                                                        <div className="space-y-1">
                                                            {parsed.label && (
                                                                <p className="font-medium">{parsed.label}</p>
                                                            )}
                                                            {Object.entries(parsed.changes).map(([field, diff]) => (
                                                                <p key={field} className="text-muted-foreground">
                                                                    <span className="font-medium text-foreground">
                                                                        {auditFieldLabel(field, t)} :
                                                                    </span>{' '}
                                                                    <span className="line-through">
                                                                        {auditValueLabel(diff.avant, t)}
                                                                    </span>{' '}
                                                                    →{' '}
                                                                    <span className="text-foreground">
                                                                        {auditValueLabel(diff.apres, t)}
                                                                    </span>
                                                                </p>
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        <span className="break-all font-mono text-[11px] text-muted-foreground">
                                                            {log.summary ? JSON.stringify(log.summary) : '—'}
                                                        </span>
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                )}
            </div>
        </AppShell>
    );
}
