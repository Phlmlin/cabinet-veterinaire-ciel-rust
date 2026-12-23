import { useEffect, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { Printer, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell, EmptyState } from '@/components/app/AppShell';
import { useClinic } from '@/lib/clinic';
import { useI18n } from '@/lib/i18n';
import { formatDate, formatXAF, todayISO } from '@/lib/format';
import { contractLabel, statusLabel } from '@/lib/status';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { FormDrawer } from '@/components/app/FormDrawer';
import type { SharedPageProps } from '@/types';

type InvoiceShowProps = SharedPageProps & {
    invoice: {
        id: string;
        number: string | null;
        kind: string;
        status: string;
        issue_date: string;
        total_xaf: number;
        contract_type: string;
        client_label: string | null;
        client_phone: string | null;
    } | null;
    client: {
        full_name: string;
        phone: string;
        quartier: string | null;
    } | null;
    items: Array<{
        id: string;
        label: string;
        quantity: number;
        unit_price_xaf: number;
    }>;
    payments: Array<{
        id: string;
        amount_xaf: number;
        paid_on: string;
        notes: string | null;
    }>;
    paidXaf: number;
    remainingXaf: number;
};

export default function InvoiceDetail() {
    const { t } = useI18n();
    const { props } = usePage<InvoiceShowProps>();
    const isStaff = props.auth?.isStaff ?? false;
    const clinic = useClinic();
    const i = props.invoice;

    if (!i) {
        return (
            <AppShell
                eyebrow={isStaff ? t('Finance / Stock', 'Finance / Stock') : t('Mon espace', 'My space')}
                title={t('Document', 'Document')}
            >
                <Head title={t('Document — Cabinet Vétérinaire CIEL', 'Document — Cabinet Vétérinaire CIEL')} />
                <EmptyState title={t('Document introuvable', 'Document not found')} />
            </AppShell>
        );
    }

    const paid = props.paidXaf ?? 0;
    const remaining = props.remainingXaf ?? Math.max(Number(i.total_xaf) - paid, 0);
    const canPay =
        isStaff && i.kind === 'facture' && i.status !== 'annulee' && i.status !== 'convertie' && remaining > 0;

    return (
        <AppShell
            eyebrow={isStaff ? t('Finance / Stock', 'Finance / Stock') : t('Mon espace', 'My space')}
            title={i.number ?? t('Document', 'Document')}
            description={i.kind === 'proforma' ? t('Facture proforma', 'Proforma invoice') : t('Facture', 'Invoice')}
            actions={
                <div className="flex items-center gap-2 no-print">
                    {canPay ? <PaymentDialog invoiceId={i.id} remaining={remaining} /> : null}
                    <Button size="sm" variant="outline" onClick={() => window.print()} className="gap-1">
                        <Printer className="size-4" /> {t('Imprimer', 'Print')}
                    </Button>
                </div>
            }
        >
            <Head title={`${i.number ?? t('Document', 'Document')} — Cabinet Vétérinaire CIEL`} />
            {i.kind === 'facture' ? (
                <div className="mb-4 grid gap-3 sm:grid-cols-3 no-print">
                    <SummaryCard label={t('Total', 'Total')} value={formatXAF(i.total_xaf)} />
                    <SummaryCard label={t('Déjà versé', 'Already paid')} value={formatXAF(paid)} tone="ok" />
                    <SummaryCard
                        label={t('Reste à payer', 'Balance due')}
                        value={formatXAF(remaining)}
                        tone={remaining > 0 ? 'due' : 'ok'}
                    />
                </div>
            ) : null}

            <div className="mb-4 no-print">
                <Badge
                    variant={
                        i.status === 'payee'
                            ? 'default'
                            : i.status === 'annulee'
                              ? 'destructive'
                              : i.status === 'partiellement_payee'
                                ? 'secondary'
                                : 'outline'
                    }
                >
                    {statusLabel(i.status, t)}
                </Badge>
            </div>

            <div className="print-sheet mx-auto max-w-3xl rounded-[var(--panel-radius)] border border-border bg-card p-8 shadow-card">
                <header className="flex items-start justify-between border-b border-border pb-4">
                    <div>
                        <p className="text-lg font-semibold text-foreground">{clinic.clinic_name}</p>
                        <p className="text-sm text-muted-foreground">
                            {clinic.clinic_address}
                            {clinic.clinic_landmark ? ` — ${clinic.clinic_landmark}` : ''}
                        </p>
                        <p className="text-sm text-muted-foreground">
                            {clinic.clinic_city}
                            {[clinic.clinic_phone, clinic.clinic_phone2].filter(Boolean).length > 0
                                ? ` · ${[clinic.clinic_phone, clinic.clinic_phone2].filter(Boolean).join(' / ')}`
                                : ''}
                        </p>
                        <p className="text-sm text-muted-foreground">{clinic.clinic_vet}</p>
                    </div>

                    <div className="text-right text-sm">
                        <p className="font-mono font-semibold">{i.number}</p>
                        <p className="text-muted-foreground">{formatDate(i.issue_date)}</p>
                    </div>
                </header>

                <section className="mt-4 text-sm">
                    <p className="font-semibold text-foreground">{props.client?.full_name ?? i.client_label ?? '—'}</p>
                    <p className="text-muted-foreground">
                        {props.client?.phone ?? i.client_phone ?? ''}{' '}
                        {props.client?.quartier ? `· ${props.client.quartier}` : ''}
                    </p>
                    <p className="text-muted-foreground">
                        {t('Type de contrat', 'Contract type')} : {contractLabel(i.contract_type, t)}
                    </p>
                </section>

                <div className="mt-6">
                    <Table>
                        <TableHeader>
                            <TableRow className="hover:bg-transparent">
                                <TableHead className="px-0">{t('Désignation', 'Description')}</TableHead>
                                <TableHead className="text-right">{t('Qté', 'Qty')}</TableHead>
                                <TableHead className="text-right">{t('PU', 'Unit')}</TableHead>
                                <TableHead className="px-0 text-right">{t('Montant', 'Amount')}</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {props.items.map((it) => (
                                <TableRow key={it.id} className="hover:bg-transparent">
                                    <TableCell className="px-0">{it.label}</TableCell>
                                    <TableCell className="text-right font-mono tabular-nums">{it.quantity}</TableCell>
                                    <TableCell className="text-right font-mono tabular-nums">
                                        {formatXAF(it.unit_price_xaf)}
                                    </TableCell>
                                    <TableCell className="px-0 text-right font-mono tabular-nums">
                                        {formatXAF(it.quantity * it.unit_price_xaf)}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>

                <p className="mt-4 text-right font-mono text-lg font-semibold tabular-nums">
                    {t('Total', 'Total')} : {formatXAF(i.total_xaf)}
                </p>

                {props.payments.length > 0 ? (
                    <div className="mt-2 space-y-1 text-right text-sm">
                        <p>
                            {t('Déjà versé', 'Already paid')} :{' '}
                            <span className="font-mono font-medium tabular-nums">{formatXAF(paid)}</span>
                        </p>
                        <p className="text-base font-semibold">
                            {t('Reste à payer', 'Balance due')} :{' '}
                            <span className="font-mono tabular-nums">{formatXAF(remaining)}</span>
                        </p>
                    </div>
                ) : null}

                {i.kind === 'proforma' ? (
                    <p className="mt-4 text-xs text-muted-foreground">
                        {t('Document proforma — non encaissable.', 'Proforma document — not payable.')}
                    </p>
                ) : null}
            </div>

            {i.kind === 'facture' ? (
                <div className="mx-auto mt-6 max-w-3xl no-print">
                    <h2 className="mb-2 text-sm font-semibold text-foreground">
                        {t('Historique des versements', 'Payment history')}
                    </h2>
                    {props.payments.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            {t('Aucun versement enregistré.', 'No payment recorded.')}
                        </p>
                    ) : (
                        <ul className="divide-y divide-border rounded-[var(--panel-radius)] border border-border bg-card">
                            {props.payments.map((p) => (
                                <li key={p.id} className="flex items-center justify-between px-4 py-2 text-sm">
                                    <span className="text-muted-foreground">
                                        <span className="font-mono text-xs tabular-nums">{formatDate(p.paid_on)}</span>
                                        {isStaff && p.notes ? ` · ${p.notes}` : ''}
                                    </span>
                                    <span className="font-mono font-medium text-foreground tabular-nums">
                                        {formatXAF(p.amount_xaf)}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            ) : null}
        </AppShell>
    );
}

function SummaryCard({ label, value, tone }: { label: string; value: string; tone?: 'ok' | 'due' }) {
    return (
        <div className="rounded-[var(--panel-radius)] border border-border bg-card p-4 shadow-card">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p
                className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                    tone === 'due' ? 'text-destructive' : tone === 'ok' ? 'text-primary' : 'text-foreground'
                }`}
            >
                {value}
            </p>
        </div>
    );
}

function PaymentDialog({ invoiceId, remaining }: { invoiceId: string; remaining: number }) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [amount, setAmount] = useState(remaining);
    const [paidOn, setPaidOn] = useState(todayISO());
    const [notes, setNotes] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (open) setAmount(remaining);
    }, [open, remaining]);

    const submit = () => {
        const value = Math.round(Number(amount));
        if (!value || value <= 0) {
            toast.error(t('Montant invalide.', 'Invalid amount.'));
            return;
        }
        if (value > remaining) {
            toast.error(t('Le versement dépasse le reste à payer.', 'Payment exceeds the balance due.'));
            return;
        }
        setSaving(true);
        router.post(
            `/factures/${invoiceId}/payments`,
            {
                amount_xaf: value,
                paid_on: paidOn,
                notes: notes.trim() || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setNotes('');
                    setOpen(false);
                },
                onError: (errs) =>
                    toast.error(Object.values(errs)[0] || t('Erreur lors du versement.', 'Payment error.')),
                onFinish: () => setSaving(false),
            },
        );
    };

    return (
        <FormDrawer
            open={open}
            onOpenChange={setOpen}
            trigger={
                <Button size="sm" className="gap-1">
                    <Wallet className="size-4" /> {t('Encaisser un versement', 'Record payment')}
                </Button>
            }
            title={t('Enregistrer un versement (espèces)', 'Record cash payment')}
            description={t(
                'Met à jour le solde de la facture et enregistre l’entrée en caisse.',
                'Update invoice balance and post cash book entry.',
            )}
            sectionTitle={t('Règlement en espèces', 'Cash payment')}
            sectionIcon={<Wallet className="size-4" />}
        >
            <div className="grid gap-3">
                <div className="grid gap-1.5">
                    <Label>{t('Montant versé (XAF)', 'Amount paid (XAF)')}</Label>
                    <Input
                        type="number"
                        min={1}
                        max={remaining}
                        value={amount}
                        onChange={(e) => setAmount(Number(e.target.value))}
                    />
                    <p className="text-xs text-muted-foreground">
                        {t('Reste dû :', 'Balance due:')} {formatXAF(remaining)}
                    </p>
                </div>
                <div className="grid gap-1.5">
                    <Label>{t('Date', 'Date')}</Label>
                    <Input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
                </div>
                <div className="grid gap-1.5">
                    <Label>{t('Note (optionnel)', 'Note (optional)')}</Label>
                    <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                    <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                        {t('Annuler', 'Cancel')}
                    </Button>
                    <Button onClick={submit} disabled={saving}>
                        {t('Valider le versement', 'Confirm payment')}
                    </Button>
                </div>
            </div>
        </FormDrawer>
    );
}
