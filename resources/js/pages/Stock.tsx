import { useMemo, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import { ArrowLeftRight, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/app/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormDrawer } from '@/components/app/FormDrawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { addDaysISO, formatDate, formatXAF, todayISO } from '@/lib/format';
import { apiFetch, extractErrorMessage } from '@/lib/http';
import { useI18n } from '@/lib/i18n';
import { statusLabel } from '@/lib/status';
import type { SharedPageProps } from '@/types';

interface ProductRow {
    id: string;
    product_no: string | null;
    name: string;
    laboratory: string | null;
    molecule: string | null;
    type: string | null;
    unit: string;
    quantity: number;
    threshold: number;
    purchase_price_xaf: number | null;
    sale_price_xaf: number;
    expiry_date: string | null;
    supplier_id: string | null;
    supplier_name: string | null;
}

interface MovementRow {
    id: string;
    product_id: string;
    kind: string;
    quantity: number;
    reason: string | null;
    created_at: string;
    product_name: string;
    product_unit: string;
}

interface SupplierOption {
    id: string;
    name: string;
}

interface StockProps {
    products: ProductRow[];
    movements: MovementRow[];
    suppliers: SupplierOption[];
}

interface ProductFormState {
    id?: string;
    name: string;
    laboratory: string;
    molecule: string;
    product_type: string;
    unit: string;
    quantity: string;
    threshold: string;
    purchase_price_xaf: string;
    sale_price_xaf: string;
    supplier_id: string;
    expiry_date: string;
}

const emptyForm: ProductFormState = {
    name: '',
    laboratory: '',
    molecule: '',
    product_type: '',
    unit: 'unité',
    quantity: '0',
    threshold: '0',
    purchase_price_xaf: '0',
    sale_price_xaf: '0',
    supplier_id: '',
    expiry_date: '',
};

export default function Stock({ products, movements, suppliers }: StockProps) {
    const { t } = useI18n();
    const { props } = usePage<SharedPageProps>();
    const isAdmin = props.auth?.isAdmin ?? false;
    const today = todayISO();
    const in30 = addDaysISO(today, 30);

    const [search, setSearch] = useState('');
    const [dialogOpen, setDialogOpen] = useState(false);
    const [form, setForm] = useState<ProductFormState>(emptyForm);
    const [savingProduct, setSavingProduct] = useState(false);

    const [moveTarget, setMoveTarget] = useState<ProductRow | null>(null);
    const [moveKind, setMoveKind] = useState<'entree' | 'sortie'>('entree');
    const [moveQty, setMoveQty] = useState('1');
    const [moveReason, setMoveReason] = useState('');
    const [savingMove, setSavingMove] = useState(false);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return products;
        return products.filter((p) =>
            [p.name, p.product_no, p.laboratory, p.molecule, p.type, p.supplier_name]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(q)),
        );
    }, [products, search]);

    function openCreate() {
        setForm(emptyForm);
        setDialogOpen(true);
    }

    function openEdit(p: ProductRow) {
        setForm({
            id: p.id,
            name: p.name,
            laboratory: p.laboratory ?? '',
            molecule: p.molecule ?? '',
            product_type: p.type ?? '',
            unit: p.unit ?? 'unité',
            quantity: String(p.quantity),
            threshold: String(p.threshold),
            purchase_price_xaf: p.purchase_price_xaf != null ? String(p.purchase_price_xaf) : '0',
            sale_price_xaf: String(p.sale_price_xaf),
            supplier_id: p.supplier_id ?? '',
            expiry_date: p.expiry_date ?? '',
        });
        setDialogOpen(true);
    }

    async function handleSaveProduct(e: React.FormEvent) {
        e.preventDefault();
        if (!form.name.trim()) {
            toast.error(t('Nom du produit requis.', 'Product name required.'));
            return;
        }
        setSavingProduct(true);
        try {
            const url = form.id ? `/stock/products/${form.id}` : '/stock/products';
            const method = form.id ? 'PATCH' : 'POST';
            const res = await apiFetch(url, {
                method,
                body: JSON.stringify({
                    name: form.name.trim(),
                    laboratory: form.laboratory.trim() || null,
                    molecule: form.molecule.trim() || null,
                    product_type: form.product_type.trim() || null,
                    unit: form.unit.trim() || 'unité',
                    quantity: Number(form.quantity) || 0,
                    threshold: Number(form.threshold) || 0,
                    purchase_price_xaf: isAdmin ? Math.max(0, Math.round(Number(form.purchase_price_xaf) || 0)) : null,
                    sale_price_xaf: Math.max(0, Math.round(Number(form.sale_price_xaf) || 0)),
                    supplier_id: form.supplier_id || null,
                    expiry_date: form.expiry_date || null,
                }),
            });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Enregistrement impossible.', 'Save failed.')));
            toast.success(
                form.id ? t('Produit mis à jour.', 'Product updated.') : t('Produit créé.', 'Product created.'),
            );
            setDialogOpen(false);
            router.reload();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        } finally {
            setSavingProduct(false);
        }
    }

    async function handleDeleteProduct(p: ProductRow) {
        try {
            const res = await apiFetch(`/stock/products/${p.id}`, { method: 'DELETE' });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Suppression impossible.', 'Delete failed.')));
            toast.success(t('Produit supprimé.', 'Product deleted.'));
            router.reload();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        }
    }

    async function handleSaveMovement(e: React.FormEvent) {
        e.preventDefault();
        if (!moveTarget) return;
        const qty = Number(moveQty) || 0;
        if (qty <= 0 || moveReason.trim().length < 2) {
            toast.error(t('Quantité positive et motif requis.', 'Positive quantity and reason required.'));
            return;
        }
        setSavingMove(true);
        try {
            const res = await apiFetch('/stock/movements', {
                method: 'POST',
                body: JSON.stringify({
                    product_id: moveTarget.id,
                    kind: moveKind,
                    quantity: qty,
                    reason: moveReason.trim(),
                }),
            });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Mouvement impossible.', 'Movement failed.')));
            toast.success(t('Mouvement enregistré.', 'Movement saved.'));
            setMoveTarget(null);
            setMoveQty('1');
            setMoveReason('');
            router.reload();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        } finally {
            setSavingMove(false);
        }
    }

    return (
        <AppShell title={t('Stock & Pharmacie', 'Inventory & Pharmacy')}>
            <Head title={t('Stock & Pharmacie', 'Inventory & Pharmacy')} />

            <Tabs defaultValue="products" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <TabsList>
                        <TabsTrigger value="products">
                            {t('Produits', 'Products')} ({products.length})
                        </TabsTrigger>
                        <TabsTrigger value="movements">
                            {t('Mouvements récents', 'Recent movements')} ({movements.length})
                        </TabsTrigger>
                    </TabsList>
                    <Button size="sm" onClick={openCreate} className="gap-1.5">
                        <Plus className="size-4" />
                        {t('Nouveau produit', 'New product')}
                    </Button>
                </div>

                <TabsContent value="products" className="space-y-4">
                    <div className="relative max-w-md">
                        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder={t(
                                'Rechercher produit, laboratoire, molécule…',
                                'Search product, lab, molecule…',
                            )}
                            className="pl-9"
                        />
                    </div>

                    <div className="overflow-x-auto rounded-[var(--panel-radius)] border border-border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>{t('Produit', 'Product')}</TableHead>
                                    <TableHead>{t('Labo / Molécule', 'Lab / Molecule')}</TableHead>
                                    <TableHead className="text-right">{t('Stock', 'Stock')}</TableHead>
                                    {isAdmin && (
                                        <TableHead className="text-right">{t('P. Achat', 'Buy price')}</TableHead>
                                    )}
                                    <TableHead className="text-right">{t('P. Vente', 'Sale price')}</TableHead>
                                    <TableHead>{t('Péremption', 'Expiry')}</TableHead>
                                    <TableHead className="text-right" />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filtered.length === 0 ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={isAdmin ? 7 : 6}
                                            className="py-8 text-center text-sm text-muted-foreground"
                                        >
                                            {t('Aucun produit trouvé.', 'No products found.')}
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    filtered.map((p) => {
                                        const low = p.quantity <= p.threshold;
                                        const expiring = Boolean(p.expiry_date && p.expiry_date <= in30);
                                        return (
                                            <TableRow key={p.id}>
                                                <TableCell>
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-medium">{p.name}</span>
                                                        {p.product_no && (
                                                            <Badge variant="outline" className="font-mono text-[10px]">
                                                                {p.product_no}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    {p.supplier_name && (
                                                        <p className="text-xs text-muted-foreground">
                                                            {p.supplier_name}
                                                        </p>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-xs text-muted-foreground">
                                                    {[p.laboratory, p.molecule, p.type].filter(Boolean).join(' · ') ||
                                                        '—'}
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    <Badge variant={low ? 'destructive' : 'secondary'}>
                                                        {p.quantity} {p.unit}
                                                    </Badge>
                                                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                                                        {t('Seuil :', 'Min:')} {p.threshold}
                                                    </p>
                                                </TableCell>
                                                {isAdmin && (
                                                    <TableCell className="text-right text-xs tabular-nums">
                                                        {p.purchase_price_xaf != null
                                                            ? formatXAF(p.purchase_price_xaf)
                                                            : '—'}
                                                    </TableCell>
                                                )}
                                                <TableCell className="text-right text-sm font-medium tabular-nums">
                                                    {formatXAF(p.sale_price_xaf)}
                                                </TableCell>
                                                <TableCell>
                                                    {p.expiry_date ? (
                                                        <Badge
                                                            variant={expiring ? 'destructive' : 'outline'}
                                                            className="text-xs"
                                                        >
                                                            {formatDate(p.expiry_date)}
                                                        </Badge>
                                                    ) : (
                                                        '—'
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex justify-end gap-1">
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() => {
                                                                setMoveTarget(p);
                                                                setMoveKind('entree');
                                                            }}
                                                            title={t('Mouvement de stock', 'Stock movement')}
                                                        >
                                                            <ArrowLeftRight className="size-3.5" />
                                                        </Button>
                                                        <Button size="icon" variant="ghost" onClick={() => openEdit(p)}>
                                                            <Pencil className="size-3.5" />
                                                        </Button>
                                                        {isAdmin && (
                                                            <Button
                                                                size="icon"
                                                                variant="ghost"
                                                                onClick={() => void handleDeleteProduct(p)}
                                                            >
                                                                <Trash2 className="size-3.5 text-destructive" />
                                                            </Button>
                                                        )}
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </TabsContent>

                <TabsContent value="movements">
                    <div className="overflow-x-auto rounded-[var(--panel-radius)] border border-border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>{t('Date', 'Date')}</TableHead>
                                    <TableHead>{t('Produit', 'Product')}</TableHead>
                                    <TableHead>{t('Type', 'Kind')}</TableHead>
                                    <TableHead className="text-right">{t('Quantité', 'Quantity')}</TableHead>
                                    <TableHead>{t('Motif', 'Reason')}</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {movements.map((m) => (
                                    <TableRow key={m.id}>
                                        <TableCell className="text-xs whitespace-nowrap">
                                            {formatDate(m.created_at.slice(0, 10))}
                                        </TableCell>
                                        <TableCell className="text-sm font-medium">{m.product_name}</TableCell>
                                        <TableCell>
                                            <Badge variant={m.kind === 'entree' ? 'default' : 'secondary'}>
                                                {statusLabel(m.kind, t)}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right text-sm tabular-nums">
                                            {m.kind === 'entree' ? '+' : '-'}
                                            {m.quantity} {m.product_unit}
                                        </TableCell>
                                        <TableCell className="text-xs text-muted-foreground">
                                            {m.reason ?? '—'}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </TabsContent>
            </Tabs>

            <FormDrawer
                open={dialogOpen}
                onOpenChange={setDialogOpen}
                title={form.id ? t('Modifier le produit', 'Edit product') : t('Nouveau produit', 'New product')}
                description={t(
                    'Fiche article pharmacie, seuils d’alerte et tarification.',
                    'Pharmacy item record, thresholds and pricing.',
                )}
                sectionTitle={t('Caractéristiques produit', 'Product details')}
            >
                <form onSubmit={handleSaveProduct} className="grid gap-3 sm:grid-cols-2">
                    <div className="grid gap-1.5 sm:col-span-2">
                        <Label className="text-xs">{t('Nom *', 'Name *')}</Label>
                        <Input
                            value={form.name}
                            onChange={(e) => setForm({ ...form, name: e.target.value })}
                            required
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Laboratoire', 'Laboratory')}</Label>
                        <Input
                            value={form.laboratory}
                            onChange={(e) => setForm({ ...form, laboratory: e.target.value })}
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Molécule', 'Molecule')}</Label>
                        <Input value={form.molecule} onChange={(e) => setForm({ ...form, molecule: e.target.value })} />
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Catégorie / Type', 'Type')}</Label>
                        <Input
                            value={form.product_type}
                            onChange={(e) => setForm({ ...form, product_type: e.target.value })}
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Unité', 'Unit')}</Label>
                        <Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Quantité actuelle', 'Current quantity')}</Label>
                        <Input
                            type="number"
                            step="0.5"
                            value={form.quantity}
                            onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Seuil d’alerte', 'Low-stock threshold')}</Label>
                        <Input
                            type="number"
                            step="0.5"
                            value={form.threshold}
                            onChange={(e) => setForm({ ...form, threshold: e.target.value })}
                        />
                    </div>
                    {isAdmin && (
                        <div className="grid gap-1.5">
                            <Label className="text-xs">{t('Prix d’achat (XAF)', 'Purchase price (XAF)')}</Label>
                            <Input
                                type="number"
                                min={0}
                                value={form.purchase_price_xaf}
                                onChange={(e) => setForm({ ...form, purchase_price_xaf: e.target.value })}
                            />
                        </div>
                    )}
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Prix de vente (XAF)', 'Sale price (XAF)')}</Label>
                        <Input
                            type="number"
                            min={0}
                            value={form.sale_price_xaf}
                            onChange={(e) => setForm({ ...form, sale_price_xaf: e.target.value })}
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Fournisseur', 'Supplier')}</Label>
                        <Select
                            value={form.supplier_id || '__none'}
                            onValueChange={(v) => setForm({ ...form, supplier_id: v === '__none' ? '' : v })}
                        >
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="__none">{t('Aucun', 'None')}</SelectItem>
                                {suppliers.map((s) => (
                                    <SelectItem key={s.id} value={s.id}>
                                        {s.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Date de péremption', 'Expiry date')}</Label>
                        <Input
                            type="date"
                            value={form.expiry_date}
                            onChange={(e) => setForm({ ...form, expiry_date: e.target.value })}
                        />
                    </div>
                    <div className="flex justify-end gap-2 sm:col-span-2">
                        <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                            {t('Annuler', 'Cancel')}
                        </Button>
                        <Button type="submit" disabled={savingProduct}>
                            {savingProduct ? t('Enregistrement…', 'Saving…') : t('Enregistrer', 'Save')}
                        </Button>
                    </div>
                </form>
            </FormDrawer>

            <FormDrawer
                open={moveTarget !== null}
                onOpenChange={(o) => !o && setMoveTarget(null)}
                title={`${t('Mouvement de stock', 'Stock movement')} — ${moveTarget?.name ?? ''}`}
                description={t(
                    'Enregistre une entrée ou sortie manuelle de stock.',
                    'Record a manual stock in or out adjustment.',
                )}
                sectionTitle={t('Saisie du mouvement', 'Movement details')}
                sectionIcon={<ArrowLeftRight className="size-4" />}
            >
                <form onSubmit={handleSaveMovement} className="space-y-4">
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Type', 'Type')}</Label>
                        <Select value={moveKind} onValueChange={(v) => setMoveKind(v as 'entree' | 'sortie')}>
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="entree">{t('Entrée en stock', 'Stock in')}</SelectItem>
                                <SelectItem value="sortie">{t('Sortie de stock', 'Stock out')}</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">
                            {t('Quantité', 'Quantity')} ({moveTarget?.unit})
                        </Label>
                        <Input
                            type="number"
                            step="0.5"
                            min={0.1}
                            value={moveQty}
                            onChange={(e) => setMoveQty(e.target.value)}
                            required
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Motif *', 'Reason *')}</Label>
                        <Input value={moveReason} onChange={(e) => setMoveReason(e.target.value)} required />
                    </div>
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => setMoveTarget(null)}>
                            {t('Annuler', 'Cancel')}
                        </Button>
                        <Button type="submit" disabled={savingMove}>
                            {savingMove ? t('Enregistrement…', 'Saving…') : t('Valider', 'Confirm')}
                        </Button>
                    </div>
                </form>
            </FormDrawer>
        </AppShell>
    );
}
