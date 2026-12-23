import { useMemo, useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import { toast } from 'sonner';
import { ArrowRightLeft, Banknote, Ban, FileText, Plus, Receipt, Search, X } from 'lucide-react';
import { AppShell } from '@/components/app/AppShell';
import { ClientPicker, type PickerClient } from '@/components/app/ClientPicker';
import { DataList, type DataColumn } from '@/components/app/DataList';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FormDrawer, FormDrawerSection, FormSegmentedTabs } from '@/components/app/FormDrawer';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatDate, formatXAF, todayISO } from '@/lib/format';
import { apiFetch, extractErrorMessage } from '@/lib/http';
import { useI18n } from '@/lib/i18n';
import { INVOICE_STATUSES, statusLabel } from '@/lib/status';

interface InvoiceRow {
    id: string;
    number: string;
    kind: string;
    client_id: string;
    animal_id: string | null;
    consultation_id: string | null;
    contract_type: string | null;
    issue_date: string;
    status: string;
    total_xaf: number;
    paid_xaf: number;
    remaining_xaf: number;
    notes: string | null;
    converted_to: string | null;
    client_label: string | null;
    client_phone: string | null;
    client_full_name: string | null;
    linked_phone: string | null;
    created_at: string;
}

interface StockProductOption {
    id: string;
    name: string;
    sale_price_xaf: number;
}

interface InvoicesIndexProps {
    invoices: InvoiceRow[];
    clients: PickerClient[];
    products?: StockProductOption[];
}

export default function InvoicesIndex({ invoices, clients, products = [] }: InvoicesIndexProps) {
    const { t } = useI18n();
    const [q, setQ] = useState('');
    const [kind, setKind] = useState('all');
    const [status, setStatus] = useState('all');

    const filtered = useMemo(() => {
        const term = q.trim().toLowerCase();
        return invoices.filter((inv) => {
            if (kind !== 'all' && inv.kind !== kind) return false;
            if (status !== 'all' && inv.status !== status) return false;
            if (!term) return true;
            return [inv.number, inv.client_full_name, inv.client_label, inv.linked_phone, inv.client_phone]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(term));
        });
    }, [invoices, kind, status, q]);

    const totals = useMemo(() => {
        const factures = filtered.filter((i) => i.kind === 'facture' && i.status !== 'annulee');
        return {
            billed: factures.reduce((s, i) => s + i.total_xaf, 0),
            paid: factures.reduce((s, i) => s + i.paid_xaf, 0),
            remaining: factures.reduce((s, i) => s + i.remaining_xaf, 0),
        };
    }, [filtered]);

    async function convertProforma(id: string) {
        try {
            const res = await apiFetch(`/factures/${id}/convert`, { method: 'POST' });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Conversion impossible.', 'Conversion failed.')));
            const data = (await res.json()) as { id?: string };
            toast.success(t('Proforma convertie en facture.', 'Proforma converted to invoice.'));
            if (data.id) {
                router.visit(`/factures/${data.id}`);
            } else {
                router.reload();
            }
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        }
    }

    async function cancelInvoice(id: string) {
        try {
            const res = await apiFetch(`/factures/${id}/cancel`, { method: 'POST' });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Annulation impossible.', 'Cancellation failed.')));
            toast.success(t('Document annulé.', 'Document cancelled.'));
            router.reload();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        }
    }

    const columns: DataColumn<InvoiceRow>[] = [
        {
            id: 'number',
            header: t('Numéro', 'Number'),
            mobile: 'title',
            cell: (inv) => (
                <div className="flex items-center gap-2">
                    <Link
                        href={`/factures/${inv.id}`}
                        className="font-mono text-sm font-semibold text-primary hover:underline"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {inv.number}
                    </Link>
                    <Badge variant="outline" className="text-[10px]">
                        {statusLabel(inv.kind, t)}
                    </Badge>
                </div>
            ),
        },
        {
            id: 'client',
            header: t('Client', 'Client'),
            mobile: 'subtitle',
            cell: (inv) => (
                <div>
                    <p className="text-sm">{inv.client_full_name ?? inv.client_label ?? '—'}</p>
                    {(inv.linked_phone || inv.client_phone) && (
                        <p className="text-xs text-muted-foreground">{inv.linked_phone ?? inv.client_phone}</p>
                    )}
                </div>
            ),
        },
        {
            id: 'date',
            header: t('Date', 'Date'),
            cell: (inv) => <span className="text-xs text-muted-foreground">{formatDate(inv.issue_date)}</span>,
        },
        {
            id: 'status',
            header: t('Statut', 'Status'),
            cell: (inv) => <Badge variant="secondary">{statusLabel(inv.status, t)}</Badge>,
        },
        {
            id: 'total',
            header: t('Total / Reste', 'Total / Balance'),
            headClassName: 'text-right',
            className: 'text-right tabular-nums',
            mobile: 'amount',
            cell: (inv) => (
                <div>
                    <p className="text-sm font-medium">{formatXAF(inv.total_xaf)}</p>
                    {inv.kind === 'facture' && inv.remaining_xaf > 0 && inv.status !== 'annulee' && (
                        <p className="text-xs text-warning">
                            {t('Reste :', 'Due:')} {formatXAF(inv.remaining_xaf)}
                        </p>
                    )}
                </div>
            ),
        },
        {
            id: 'actions',
            header: '',
            mobile: 'hidden',
            className: 'text-right',
            cell: (inv) => (
                <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                    {inv.kind === 'proforma' && inv.status !== 'annulee' && !inv.converted_to && (
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void convertProforma(inv.id)}
                            className="gap-1"
                        >
                            <ArrowRightLeft className="size-3.5" />
                            {t('Convertir', 'Convert')}
                        </Button>
                    )}
                    {inv.kind === 'facture' && inv.remaining_xaf > 0 && inv.status !== 'annulee' && (
                        <PaymentDialog invoice={inv} />
                    )}
                    {inv.status !== 'annulee' && inv.paid_xaf === 0 && !inv.converted_to && (
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void cancelInvoice(inv.id)}
                            title={t('Annuler', 'Cancel')}
                        >
                            <Ban className="size-3.5 text-destructive" />
                        </Button>
                    )}
                </div>
            ),
        },
    ];

    const kindCounts = useMemo(
        () => ({
            all: invoices.length,
            facture: invoices.filter((i) => i.kind === 'facture').length,
            proforma: invoices.filter((i) => i.kind === 'proforma').length,
        }),
        [invoices],
    );

    return (
        <AppShell
            eyebrow={t('Finance / Stock', 'Finance / Stock')}
            title={t('Factures & Proformas', 'Invoices & Proformas')}
            description={t(
                'Facturation, devis proforma et suivi des encaissements',
                'Billing, proforma quotes and payments',
            )}
            actions={<NewInvoiceDialog clients={clients} products={products} />}
        >
            <Head title={t('Factures & Proformas', 'Invoices & Proformas')} />

            <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                    {(
                        [
                            ['all', t('Tous les documents', 'All documents'), kindCounts.all],
                            ['facture', t('Factures', 'Invoices'), kindCounts.facture],
                            ['proforma', t('Proformas', 'Proformas'), kindCounts.proforma],
                        ] as const
                    ).map(([key, label, count]) => {
                        const active = kind === key;
                        return (
                            <button
                                key={key}
                                type="button"
                                onClick={() => setKind(key)}
                                className={cn(
                                    'inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer',
                                    active
                                        ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                                        : 'border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground',
                                )}
                            >
                                <span>{label}</span>
                                <span
                                    className={cn(
                                        'rounded-full px-1.5 py-0.5 font-mono text-[11px] tabular-nums',
                                        active ? 'bg-white/20 text-white' : 'bg-muted text-muted-foreground',
                                    )}
                                >
                                    {count}
                                </span>
                            </button>
                        );
                    })}
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                    <Card>
                        <CardContent className="pt-4">
                            <p className="text-xs text-muted-foreground">
                                {t('Total facturé (filtré)', 'Total billed (filtered)')}
                            </p>
                            <p className="mt-1 text-xl font-semibold tabular-nums">{formatXAF(totals.billed)}</p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardContent className="pt-4">
                            <p className="text-xs text-muted-foreground">{t('Encaissé', 'Paid')}</p>
                            <p className="mt-1 text-xl font-semibold text-success tabular-nums">
                                {formatXAF(totals.paid)}
                            </p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardContent className="pt-4">
                            <p className="text-xs text-muted-foreground">
                                {t('Reste à encaisser', 'Outstanding balance')}
                            </p>
                            <p className="mt-1 text-xl font-semibold text-warning tabular-nums">
                                {formatXAF(totals.remaining)}
                            </p>
                        </CardContent>
                    </Card>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-60 flex-1 max-w-md">
                        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            value={q}
                            onChange={(e) => setQ(e.target.value)}
                            placeholder={t('N°, client, téléphone…', 'Number, client, phone…')}
                            className="pl-9"
                        />
                    </div>
                    <Select value={status} onValueChange={setStatus}>
                        <SelectTrigger className="w-44">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">{t('Tous statuts', 'All statuses')}</SelectItem>
                            {INVOICE_STATUSES.map((s) => (
                                <SelectItem key={s} value={s}>
                                    {statusLabel(s, t)}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                <DataList
                    rows={filtered}
                    columns={columns}
                    rowKey={(i) => i.id}
                    onRowClick={(i) => router.visit(`/factures/${i.id}`)}
                    empty={
                        <div className="flex flex-col items-center justify-center rounded-[var(--panel-radius)] border border-dashed py-12 text-center">
                            <FileText className="mb-2 size-8 text-muted-foreground" />
                            <p className="text-sm text-muted-foreground">
                                {t('Aucun document trouvé.', 'No documents found.')}
                            </p>
                        </div>
                    }
                />
            </div>
        </AppShell>
    );
}

function PaymentDialog({ invoice }: { invoice: InvoiceRow }) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [amount, setAmount] = useState(String(invoice.remaining_xaf));
    const [paidOn, setPaidOn] = useState(todayISO());
    const [notes, setNotes] = useState('');

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        const amt = Math.round(Number(amount) || 0);
        if (amt <= 0) return;

        setSaving(true);
        try {
            const res = await apiFetch(`/factures/${invoice.id}/payments`, {
                method: 'POST',
                body: JSON.stringify({
                    amount_xaf: amt,
                    paid_on: paidOn || null,
                    notes: notes.trim() || null,
                }),
            });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Encaissement impossible.', 'Payment failed.')));
            toast.success(t('Encaissement enregistré.', 'Payment recorded.'));
            setOpen(false);
            router.reload();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        } finally {
            setSaving(false);
        }
    }

    return (
        <FormDrawer
            open={open}
            onOpenChange={setOpen}
            trigger={
                <Button size="sm" variant="outline" className="gap-1">
                    <Banknote className="size-3.5" />
                    {t('Encaisser', 'Collect')}
                </Button>
            }
            title={`${t('Encaisser', 'Collect')} — ${invoice.number}`}
            description={t(
                'Enregistre un paiement en espèces sur cette facture.',
                'Record a cash payment against this invoice.',
            )}
            sectionTitle={t('Versement en espèces', 'Cash payment')}
            sectionIcon={<Banknote className="size-4" />}
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Montant (FCFA)', 'Amount (XAF)')}</Label>
                    <Input
                        type="number"
                        min={1}
                        max={invoice.remaining_xaf}
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        required
                    />
                    <p className="text-xs text-muted-foreground">
                        {t('Reste dû :', 'Remaining due:')} {formatXAF(invoice.remaining_xaf)}
                    </p>
                </div>
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Date', 'Date')}</Label>
                    <Input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
                </div>
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Note', 'Note')}</Label>
                    <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                    <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                        {t('Annuler', 'Cancel')}
                    </Button>
                    <Button type="submit" disabled={saving}>
                        {saving ? t('Enregistrement…', 'Saving…') : t('Confirmer', 'Confirm')}
                    </Button>
                </div>
            </form>
        </FormDrawer>
    );
}

function NewInvoiceDialog({ clients, products }: { clients: PickerClient[]; products: StockProductOption[] }) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [kind, setKind] = useState<'facture' | 'proforma'>('facture');
    const [clientId, setClientId] = useState('');
    const [issueDate, setIssueDate] = useState(todayISO());
    const [paymentAmount, setPaymentAmount] = useState('0');
    const [notes, setNotes] = useState('');
    const [lines, setLines] = useState<
        Array<{ label: string; quantity: string; unit_price_xaf: string; product_id: string }>
    >([{ label: '', quantity: '1', unit_price_xaf: '0', product_id: '' }]);

    const total = lines.reduce(
        (sum, l) => sum + Math.round((Number(l.quantity) || 0) * (Number(l.unit_price_xaf) || 0)),
        0,
    );

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!clientId) {
            toast.error(t('Choisissez un client.', 'Choose a client.'));
            return;
        }
        const validItems = lines
            .filter((l) => l.label.trim())
            .map((l) => ({
                label: l.label.trim(),
                quantity: Number(l.quantity) || 1,
                unit_price_xaf: Math.round(Number(l.unit_price_xaf) || 0),
                product_id: l.product_id || null,
            }));
        if (validItems.length === 0) {
            toast.error(t('Ajoutez au moins une ligne.', 'Add at least one line.'));
            return;
        }

        setSaving(true);
        try {
            const res = await apiFetch('/factures', {
                method: 'POST',
                body: JSON.stringify({
                    kind,
                    client_id: clientId,
                    issue_date: issueDate || null,
                    notes: notes.trim() || null,
                    payment_amount: kind === 'facture' ? Math.max(0, Math.round(Number(paymentAmount) || 0)) : 0,
                    items: validItems,
                }),
            });
            if (!res.ok) throw new Error(await extractErrorMessage(res, t('Création impossible.', 'Creation failed.')));
            const data = (await res.json()) as { id?: string };
            toast.success(
                kind === 'proforma'
                    ? t('Proforma créée.', 'Proforma created.')
                    : t('Facture créée.', 'Invoice created.'),
            );
            setOpen(false);
            if (data.id) {
                router.visit(`/factures/${data.id}`);
            } else {
                router.reload();
            }
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        } finally {
            setSaving(false);
        }
    }

    return (
        <FormDrawer
            open={open}
            onOpenChange={setOpen}
            trigger={
                <Button size="sm" className="gap-1.5">
                    <Plus className="size-4" />
                    {t('Nouvelle facture / proforma', 'New invoice / proforma')}
                </Button>
            }
            title={t('Nouveau document commercial', 'New billing document')}
            description={t(
                'Crée une facture ou un devis proforma avec encaissement initial optionnel.',
                'Create an invoice or proforma quote.',
            )}
            size="lg"
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                <FormDrawerSection
                    title={t('Document & Client', 'Document & Client')}
                    icon={<FileText className="size-4" />}
                >
                    <FormSegmentedTabs
                        value={kind}
                        onChange={setKind}
                        options={[
                            { value: 'facture', label: t('Facture', 'Invoice') },
                            { value: 'proforma', label: t('Proforma', 'Proforma') },
                        ]}
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div className="grid gap-1.5">
                            <Label className="text-xs">{t('Date d’émission', 'Issue date')}</Label>
                            <Input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
                        </div>
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Client *', 'Client *')}</Label>
                        <ClientPicker clients={clients} value={clientId} onChange={setClientId} />
                    </div>
                </FormDrawerSection>

                <FormDrawerSection
                    title={t('Prestations & Articles', 'Line items')}
                    icon={<Receipt className="size-4" />}
                >
                    <div className="space-y-2">
                        {lines.map((line, i) => (
                            <div key={i} className="grid gap-2 sm:grid-cols-12">
                                <Input
                                    className="sm:col-span-6"
                                    placeholder={t('Désignation', 'Description')}
                                    value={line.label}
                                    onChange={(e) => {
                                        const next = [...lines];
                                        next[i] = { ...line, label: e.target.value };
                                        setLines(next);
                                    }}
                                />
                                <Input
                                    type="number"
                                    step="0.5"
                                    className="sm:col-span-2"
                                    value={line.quantity}
                                    onChange={(e) => {
                                        const next = [...lines];
                                        next[i] = { ...line, quantity: e.target.value };
                                        setLines(next);
                                    }}
                                />
                                <Input
                                    type="number"
                                    className="sm:col-span-3"
                                    placeholder="FCFA"
                                    value={line.unit_price_xaf}
                                    onChange={(e) => {
                                        const next = [...lines];
                                        next[i] = { ...line, unit_price_xaf: e.target.value };
                                        setLines(next);
                                    }}
                                />
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="size-8 shrink-0"
                                    aria-label={t('Supprimer la ligne', 'Remove line')}
                                    onClick={() => setLines(lines.filter((_, idx) => idx !== i))}
                                    disabled={lines.length === 1}
                                >
                                    <X className="size-4" />
                                </Button>
                            </div>
                        ))}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                    setLines([
                                        ...lines,
                                        { label: '', quantity: '1', unit_price_xaf: '0', product_id: '' },
                                    ])
                                }
                            >
                                <Plus className="size-4" />
                                {t('Ajouter une ligne', 'Add line')}
                            </Button>
                            {products.length > 0 && (
                                <Select
                                    value=""
                                    onValueChange={(pid) => {
                                        const p = products.find((x) => x.id === pid);
                                        if (!p) return;
                                        setLines([
                                            ...lines,
                                            {
                                                label: p.name,
                                                quantity: '1',
                                                unit_price_xaf: String(p.sale_price_xaf),
                                                product_id: p.id,
                                            },
                                        ]);
                                    }}
                                >
                                    <SelectTrigger className="w-56">
                                        <SelectValue placeholder={t('Ajouter du stock…', 'Add from stock…')} />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {products.map((p) => (
                                            <SelectItem key={p.id} value={p.id}>
                                                {p.name} ({formatXAF(p.sale_price_xaf)})
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        </div>
                    </div>
                </FormDrawerSection>

                <FormDrawerSection
                    title={t('Règlement & Notes', 'Payment & Notes')}
                    icon={<Banknote className="size-4" />}
                >
                    <div className="grid gap-3 sm:grid-cols-2">
                        {kind === 'facture' && (
                            <div className="grid gap-1.5">
                                <Label className="text-xs">
                                    {t('Versement initial (FCFA)', 'Initial payment (XAF)')}
                                </Label>
                                <Input
                                    type="number"
                                    min={0}
                                    value={paymentAmount}
                                    onChange={(e) => setPaymentAmount(e.target.value)}
                                />
                            </div>
                        )}
                        <div className={kind === 'facture' ? 'grid gap-1.5' : 'grid gap-1.5 sm:col-span-2'}>
                            <Label className="text-xs">{t('Notes', 'Notes')}</Label>
                            <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
                        </div>
                    </div>

                    <div className="flex items-center justify-between border-t pt-3">
                        <span className="text-sm font-semibold tabular-nums">
                            {t('Total :', 'Total:')} {formatXAF(total)}
                        </span>
                        <div className="flex gap-2">
                            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                                {t('Annuler', 'Cancel')}
                            </Button>
                            <Button type="submit" disabled={saving}>
                                {saving ? t('Création…', 'Creating…') : t('Créer', 'Create')}
                            </Button>
                        </div>
                    </div>
                </FormDrawerSection>
            </form>
        </FormDrawer>
    );
}
