import { useMemo, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import { Minus, Plus, Printer, RotateCcw, Scale, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/app/AppShell';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FormDrawer } from '@/components/app/FormDrawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { addDaysISO, downloadCSV, formatDate, formatXAF, todayISO } from '@/lib/format';
import { apiFetch, extractErrorMessage } from '@/lib/http';
import { useI18n } from '@/lib/i18n';
import type { SharedPageProps } from '@/types';

interface CashEntryRow {
    id: string;
    number: string | null;
    entry_date: string;
    label: string;
    notes: string | null;
    amount_in_xaf: number;
    amount_out_xaf: number;
    kind_tag: string | null;
    invoice_id: string | null;
    purchase_order_id: string | null;
    invoice_number: string | null;
    po_number: string | null;
    created_at: string;
}

interface CashBookProps {
    entries: CashEntryRow[];
    from: string;
    to: string;
    kindTag: string;
    openingBalance: number;
    theoreticalBalance: number;
    entryCount: number;
    lastResetAt: string | null;
}

export default function CashBook({
    entries,
    from,
    to,
    kindTag,
    openingBalance,
    theoreticalBalance,
    entryCount,
    lastResetAt,
}: CashBookProps) {
    const { t } = useI18n();
    const { props } = usePage<SharedPageProps>();
    const isAdmin = props.auth?.isAdmin ?? false;
    const today = todayISO();

    const [fromInput, setFromInput] = useState(from);
    const [toInput, setToInput] = useState(to);
    const [kindInput, setKindInput] = useState(kindTag || 'all');

    const [formKind, setFormKind] = useState<'in' | 'out' | null>(null);
    const [fDate, setFDate] = useState(today);
    const [fLabel, setFLabel] = useState('');
    const [fAmount, setFAmount] = useState('');
    const [fKindTag, setFKindTag] = useState('manuel');
    const [fNotes, setFNotes] = useState('');
    const [savingEntry, setSavingEntry] = useState(false);

    const [adjustOpen, setAdjustOpen] = useState(false);
    const [counted, setCounted] = useState('');
    const [adjustReason, setAdjustReason] = useState('');
    const [savingAdjust, setSavingAdjust] = useState(false);

    const [toDelete, setToDelete] = useState<CashEntryRow | null>(null);
    const [resetOpen, setResetOpen] = useState(false);
    const [resetReason, setResetReason] = useState('');
    const [resetConfirm, setResetConfirm] = useState('');
    const [savingReset, setSavingReset] = useState(false);

    function applyFilter(nextFrom: string, nextTo: string, nextKind: string) {
        setFromInput(nextFrom);
        setToInput(nextTo);
        setKindInput(nextKind);
        router.get(
            '/caisse',
            {
                from: nextFrom,
                to: nextTo,
                kind_tag: nextKind === 'all' ? '' : nextKind,
            },
            { preserveState: true, replace: true },
        );
    }

    function applyPreset(preset: 'today' | '7' | 'month') {
        if (preset === 'today') {
            applyFilter(today, today, kindInput);
        } else if (preset === '7') {
            applyFilter(addDaysISO(today, -6), today, kindInput);
        } else {
            applyFilter(`${today.slice(0, 7)}-01`, today, kindInput);
        }
    }

    const withBalance = useMemo(() => {
        let running = openingBalance;
        return entries.map((e) => {
            running += e.amount_in_xaf - e.amount_out_xaf;
            return { ...e, balance: running };
        });
    }, [entries, openingBalance]);

    const periodIn = entries.reduce((s, e) => s + e.amount_in_xaf, 0);
    const periodOut = entries.reduce((s, e) => s + e.amount_out_xaf, 0);
    const closingBalance = openingBalance + periodIn - periodOut;

    async function handleCreateEntry(e: React.FormEvent) {
        e.preventDefault();
        if (!formKind) return;
        const amt = Math.round(Number(fAmount) || 0);
        if (!fLabel.trim() || amt <= 0) {
            toast.error(t('Libellé et montant positif requis.', 'Label and positive amount required.'));
            return;
        }
        setSavingEntry(true);
        try {
            const res = await apiFetch('/caisse', {
                method: 'POST',
                body: JSON.stringify({
                    direction: formKind,
                    entry_date: fDate || null,
                    label: fLabel.trim(),
                    amount_xaf: amt,
                    kind_tag: fKindTag,
                    notes: fNotes.trim() || null,
                }),
            });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Enregistrement impossible.', 'Save failed.')));
            toast.success(t('Écriture enregistrée.', 'Entry recorded.'));
            setFormKind(null);
            setFLabel('');
            setFAmount('');
            setFNotes('');
            router.reload();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        } finally {
            setSavingEntry(false);
        }
    }

    async function handleAdjust(e: React.FormEvent) {
        e.preventDefault();
        const countedAmt = Math.round(Number(counted) || 0);
        if (countedAmt < 0 || !adjustReason.trim()) {
            toast.error(t('Montant compté et motif requis.', 'Counted amount and reason required.'));
            return;
        }
        setSavingAdjust(true);
        try {
            const res = await apiFetch('/caisse/adjust', {
                method: 'POST',
                body: JSON.stringify({ counted_xaf: countedAmt, reason: adjustReason.trim() }),
            });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Ajustement impossible.', 'Adjustment failed.')));
            toast.success(t('Caisse ajustée.', 'Cash adjusted.'));
            setAdjustOpen(false);
            setCounted('');
            setAdjustReason('');
            router.reload();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        } finally {
            setSavingAdjust(false);
        }
    }

    async function handleDelete(entry: CashEntryRow) {
        try {
            const res = await apiFetch(`/caisse/${entry.id}`, { method: 'DELETE' });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Suppression impossible.', 'Delete failed.')));
            toast.success(t('Écriture supprimée.', 'Entry deleted.'));
            setToDelete(null);
            router.reload();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        }
    }

    async function handleReset() {
        setSavingReset(true);
        try {
            const res = await apiFetch('/caisse/reset', {
                method: 'POST',
                body: JSON.stringify({ reason: resetReason.trim(), confirm: resetConfirm.trim() }),
            });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Réinitialisation impossible.', 'Reset failed.')));
            toast.success(t('La caisse a été remise à zéro.', 'Cash book reset.'));
            setResetOpen(false);
            setResetReason('');
            setResetConfirm('');
            router.reload();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        } finally {
            setSavingReset(false);
        }
    }

    function exportCSV() {
        downloadCSV('caisse.csv', [
            {
                numero: '',
                date: from,
                designation: `${t("Solde d'ouverture au", 'Opening balance on')} ${formatDate(from)}`,
                origine: '',
                entree: '',
                sortie: '',
                solde: openingBalance,
            },
            ...withBalance.map((r) => ({
                numero: r.number ?? '',
                date: r.entry_date,
                designation: r.label,
                origine: r.invoice_number
                    ? `${t('Facture', 'Invoice')} ${r.invoice_number}`
                    : r.po_number
                      ? `${t('Achat', 'Purchase')} ${r.po_number}`
                      : (r.kind_tag ?? 'manuel'),
                entree: r.amount_in_xaf,
                sortie: r.amount_out_xaf,
                solde: r.balance,
            })),
        ]);
    }

    const resetValid = resetReason.trim().length >= 2 && resetConfirm.trim().toUpperCase() === 'REINITIALISER';

    return (
        <AppShell title={t('Caisse', 'Cash book')}>
            <Head title={t('Caisse', 'Cash book')} />

            <div className="space-y-4">
                <div className="no-print flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-2">
                        <Button size="sm" onClick={() => setFormKind('in')} className="gap-1.5">
                            <Plus className="size-4" />
                            {t('Nouvelle entrée', 'New income')}
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => setFormKind('out')} className="gap-1.5">
                            <Minus className="size-4" />
                            {t('Nouvelle sortie', 'New expense')}
                        </Button>
                        {isAdmin && (
                            <>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setAdjustOpen(true)}
                                    className="gap-1.5"
                                >
                                    <Scale className="size-4" />
                                    {t('Ajustement de caisse', 'Cash adjustment')}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="destructive"
                                    onClick={() => setResetOpen(true)}
                                    className="gap-1.5"
                                >
                                    <RotateCcw className="size-4" />
                                    {t('Remettre à zéro', 'Reset cash book')}
                                </Button>
                            </>
                        )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" onClick={() => window.print()} className="gap-1.5">
                            <Printer className="size-4" />
                            {t('Imprimer', 'Print')}
                        </Button>
                        <Button size="sm" variant="outline" onClick={exportCSV}>
                            {t('Exporter CSV', 'Export CSV')}
                        </Button>
                    </div>
                </div>

                <Card className="border-primary/30 bg-primary/5">
                    <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                        <div>
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">
                                {t('Solde actuel de la caisse', 'Current cash balance')}
                            </p>
                            <p
                                className={
                                    theoreticalBalance < 0
                                        ? 'font-mono text-3xl font-bold text-destructive tabular-nums'
                                        : 'font-mono text-3xl font-bold text-foreground tabular-nums'
                                }
                            >
                                {formatXAF(theoreticalBalance)}
                            </p>
                            {lastResetAt && (
                                <p className="mt-1 text-xs text-muted-foreground">
                                    {t('Dernière remise à zéro :', 'Last reset:')}{' '}
                                    {formatDate(lastResetAt.slice(0, 10))}
                                </p>
                            )}
                        </div>
                        <div className="grid grid-cols-3 gap-4 text-right text-xs">
                            <div>
                                <p className="text-muted-foreground">{t('Ouverture', 'Opening')}</p>
                                <p className="font-semibold tabular-nums">{formatXAF(openingBalance)}</p>
                            </div>
                            <div>
                                <p className="text-muted-foreground">{t('Entrées / Sorties', 'In / Out')}</p>
                                <p className="font-semibold text-success tabular-nums">+{formatXAF(periodIn)}</p>
                                <p className="font-semibold text-destructive tabular-nums">-{formatXAF(periodOut)}</p>
                            </div>
                            <div>
                                <p className="text-muted-foreground">{t('Clôture période', 'Period closing')}</p>
                                <p className="font-semibold tabular-nums">{formatXAF(closingBalance)}</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <div className="no-print flex flex-wrap items-end gap-3">
                    <div className="flex gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => applyPreset('today')}>
                            {t("Aujourd'hui", 'Today')}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => applyPreset('7')}>
                            {t('7 jours', '7 days')}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => applyPreset('month')}>
                            {t('Ce mois', 'This month')}
                        </Button>
                    </div>
                    <div className="grid gap-1">
                        <Label className="text-xs">{t('Du', 'From')}</Label>
                        <Input
                            type="date"
                            value={fromInput}
                            onChange={(e) => applyFilter(e.target.value, toInput, kindInput)}
                        />
                    </div>
                    <div className="grid gap-1">
                        <Label className="text-xs">{t('Au', 'To')}</Label>
                        <Input
                            type="date"
                            value={toInput}
                            onChange={(e) => applyFilter(fromInput, e.target.value, kindInput)}
                        />
                    </div>
                    <div className="grid gap-1">
                        <Label className="text-xs">{t('Origine', 'Origin')}</Label>
                        <Select value={kindInput} onValueChange={(v) => applyFilter(fromInput, toInput, v)}>
                            <SelectTrigger className="w-40">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">{t('Toutes', 'All')}</SelectItem>
                                <SelectItem value="manuel">{t('Manuel', 'Manual')}</SelectItem>
                                <SelectItem value="ajustement">{t('Ajustement', 'Adjustment')}</SelectItem>
                                <SelectItem value="facture">{t('Facture', 'Invoice')}</SelectItem>
                                <SelectItem value="achat">{t('Achat', 'Purchase')}</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm">
                            {t('Journal des mouvements', 'Cash movements')} ({entries.length})
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>{t('N°', 'No.')}</TableHead>
                                    <TableHead>{t('Date', 'Date')}</TableHead>
                                    <TableHead>{t('Désignation', 'Description')}</TableHead>
                                    <TableHead>{t('Origine', 'Origin')}</TableHead>
                                    <TableHead className="text-right">{t('Entrée', 'In')}</TableHead>
                                    <TableHead className="text-right">{t('Sortie', 'Out')}</TableHead>
                                    <TableHead className="text-right">{t('Solde', 'Balance')}</TableHead>
                                    <TableHead className="no-print text-right" />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                <TableRow className="bg-muted/30">
                                    <TableCell />
                                    <TableCell className="text-xs">{formatDate(from)}</TableCell>
                                    <TableCell colSpan={4} className="text-xs font-medium">
                                        {t("Solde d'ouverture", 'Opening balance')}
                                    </TableCell>
                                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                                        {formatXAF(openingBalance)}
                                    </TableCell>
                                    <TableCell className="no-print" />
                                </TableRow>
                                {withBalance.length === 0 ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={8}
                                            className="py-8 text-center text-sm text-muted-foreground"
                                        >
                                            {t('Aucune écriture sur cette période.', 'No entries in this period.')}
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    withBalance.map((row) => (
                                        <TableRow key={row.id}>
                                            <TableCell className="font-mono text-xs">{row.number ?? '—'}</TableCell>
                                            <TableCell className="text-xs whitespace-nowrap">
                                                {formatDate(row.entry_date)}
                                            </TableCell>
                                            <TableCell>
                                                <p className="text-sm font-medium">{row.label}</p>
                                                {row.notes && (
                                                    <p className="text-xs text-muted-foreground">{row.notes}</p>
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                {row.invoice_id && row.invoice_number ? (
                                                    <Link
                                                        href={`/factures/${row.invoice_id}`}
                                                        className="text-xs text-primary hover:underline"
                                                    >
                                                        {row.invoice_number}
                                                    </Link>
                                                ) : (
                                                    <Badge variant="outline" className="text-[10px]">
                                                        {row.po_number ? row.po_number : (row.kind_tag ?? 'manuel')}
                                                    </Badge>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-right text-sm text-success tabular-nums">
                                                {row.amount_in_xaf > 0 ? `+${formatXAF(row.amount_in_xaf)}` : '—'}
                                            </TableCell>
                                            <TableCell className="text-right text-sm text-destructive tabular-nums">
                                                {row.amount_out_xaf > 0 ? `-${formatXAF(row.amount_out_xaf)}` : '—'}
                                            </TableCell>
                                            <TableCell className="text-right font-mono text-sm font-semibold tabular-nums">
                                                {formatXAF(row.balance)}
                                            </TableCell>
                                            <TableCell className="no-print text-right">
                                                {isAdmin && !row.invoice_id && !row.purchase_order_id && (
                                                    <Button
                                                        size="icon"
                                                        variant="ghost"
                                                        onClick={() => setToDelete(row)}
                                                    >
                                                        <Trash2 className="size-4 text-destructive" />
                                                    </Button>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>

            <FormDrawer
                open={formKind !== null}
                onOpenChange={(o) => !o && setFormKind(null)}
                title={
                    formKind === 'in'
                        ? t("Nouvelle entrée d'espèces", 'New cash income')
                        : t('Nouvelle sortie de caisse', 'New cash expense')
                }
                description={t(
                    'Enregistre un mouvement manuel dans le journal de caisse.',
                    'Record a manual entry in the cash book.',
                )}
                sectionTitle={t('Écriture de caisse', 'Cash entry')}
            >
                <form onSubmit={handleCreateEntry} className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div className="grid gap-1.5">
                            <Label className="text-xs">{t('Date', 'Date')}</Label>
                            <Input type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} />
                        </div>
                        <div className="grid gap-1.5">
                            <Label className="text-xs">{t('Catégorie', 'Tag')}</Label>
                            <Input value={fKindTag} onChange={(e) => setFKindTag(e.target.value)} />
                        </div>
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Libellé *', 'Label *')}</Label>
                        <Input
                            value={fLabel}
                            onChange={(e) => setFLabel(e.target.value)}
                            placeholder={t('Ex. Fonds de caisse du matin', 'e.g. Morning float')}
                            required
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Montant (XAF) *', 'Amount (XAF) *')}</Label>
                        <Input
                            type="number"
                            min={1}
                            value={fAmount}
                            onChange={(e) => setFAmount(e.target.value)}
                            required
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Notes', 'Notes')}</Label>
                        <Textarea rows={2} value={fNotes} onChange={(e) => setFNotes(e.target.value)} />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button type="button" variant="outline" onClick={() => setFormKind(null)}>
                            {t('Annuler', 'Cancel')}
                        </Button>
                        <Button type="submit" disabled={savingEntry}>
                            {savingEntry ? t('Enregistrement…', 'Saving…') : t('Enregistrer', 'Save')}
                        </Button>
                    </div>
                </form>
            </FormDrawer>

            <FormDrawer
                open={adjustOpen}
                onOpenChange={setAdjustOpen}
                title={t('Ajustement de caisse', 'Cash adjustment')}
                description={t(
                    'Aligne le solde théorique sur l’inventaire physique des espèces.',
                    'Align theoretical balance with counted cash.',
                )}
                sectionTitle={t('Comptage physique', 'Physical count')}
                sectionIcon={<Scale className="size-4" />}
            >
                <form onSubmit={handleAdjust} className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                        {t('Solde théorique actuel :', 'Current theoretical balance:')}{' '}
                        <strong>{formatXAF(theoreticalBalance)}</strong>
                    </p>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">
                            {t('Montant compté en caisse (XAF) *', 'Counted amount (XAF) *')}
                        </Label>
                        <Input
                            type="number"
                            min={0}
                            value={counted}
                            onChange={(e) => setCounted(e.target.value)}
                            required
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Motif *', 'Reason *')}</Label>
                        <Textarea
                            rows={2}
                            value={adjustReason}
                            onChange={(e) => setAdjustReason(e.target.value)}
                            required
                        />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button type="button" variant="outline" onClick={() => setAdjustOpen(false)}>
                            {t('Annuler', 'Cancel')}
                        </Button>
                        <Button type="submit" disabled={savingAdjust}>
                            {savingAdjust ? t('Enregistrement…', 'Saving…') : t('Ajuster', 'Adjust')}
                        </Button>
                    </div>
                </form>
            </FormDrawer>

            <AlertDialog open={toDelete !== null} onOpenChange={(o) => !o && setToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{t('Supprimer cette écriture ?', 'Delete this entry?')}</AlertDialogTitle>
                        <AlertDialogDescription>
                            {toDelete?.number} — {toDelete?.label}.{' '}
                            {t('Cette action est définitive.', 'This action cannot be undone.')}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{t('Annuler', 'Cancel')}</AlertDialogCancel>
                        <AlertDialogAction onClick={() => toDelete && void handleDelete(toDelete)}>
                            {t('Supprimer', 'Delete')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{t('Remettre la caisse à zéro ?', 'Reset the cash book?')}</AlertDialogTitle>
                        <AlertDialogDescription>
                            {t('Solde actuel :', 'Current balance:')} <strong>{formatXAF(theoreticalBalance)}</strong> —{' '}
                            {t('écritures concernées :', 'entries affected:')} <strong>{entryCount}</strong>.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <div className="space-y-3">
                        <div className="grid gap-1.5">
                            <Label className="text-xs">{t('Motif (obligatoire)', 'Reason (required)')}</Label>
                            <Textarea rows={2} value={resetReason} onChange={(e) => setResetReason(e.target.value)} />
                        </div>
                        <div className="grid gap-1.5">
                            <Label className="text-xs">
                                {t('Saisissez REINITIALISER pour confirmer', 'Type REINITIALISER to confirm')}
                            </Label>
                            <Input value={resetConfirm} onChange={(e) => setResetConfirm(e.target.value)} />
                        </div>
                    </div>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{t('Annuler', 'Cancel')}</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={!resetValid || savingReset}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            onClick={(e) => {
                                e.preventDefault();
                                void handleReset();
                            }}
                        >
                            {t('Remettre à zéro', 'Reset')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AppShell>
    );
}
