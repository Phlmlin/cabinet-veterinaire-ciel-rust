import { useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import { PackageCheck, Pencil, Plus, X } from 'lucide-react';
import { AppShell } from '@/components/app/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FormDrawer, FormDrawerSection } from '@/components/app/FormDrawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { formatDate, formatXAF, todayISO } from '@/lib/format';
import { apiFetch, extractErrorMessage } from '@/lib/http';
import { useI18n } from '@/lib/i18n';
import { PO_STATUSES, statusLabel } from '@/lib/status';
import type { SharedPageProps } from '@/types';

interface PoItemRow {
    id: string;
    product_id: string | null;
    label: string;
    quantity: number;
    unit_price_xaf: number | null;
}

interface PurchaseOrderRow {
    id: string;
    number: string | null;
    order_date: string;
    supplier: string;
    supplier_id: string | null;
    supplier_name: string | null;
    status: string;
    total_xaf: number | null;
    received_at: string | null;
    notes: string | null;
    items: PoItemRow[];
}

interface SupplierRow {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    address: string | null;
    notes: string | null;
}

interface ProductOption {
    id: string;
    name: string;
    unit: string;
    purchase_price_xaf: number | null;
}

interface PurchasesProps {
    orders: PurchaseOrderRow[];
    suppliers: SupplierRow[];
    products: ProductOption[];
}

export default function Purchases({ orders, suppliers, products }: PurchasesProps) {
    const { t } = useI18n();
    const { props } = usePage<SharedPageProps>();
    const isAdmin = props.auth?.isAdmin ?? false;

    async function updateStatus(orderId: string, status: string) {
        try {
            const res = await apiFetch(`/achats/orders/${orderId}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ status }),
            });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Mise à jour impossible.', 'Update failed.')));
            toast.success(t('Statut mis à jour.', 'Status updated.'));
            router.reload();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        }
    }

    async function receiveOrder(orderId: string) {
        try {
            const res = await apiFetch(`/achats/orders/${orderId}/receive`, { method: 'POST' });
            if (!res.ok) throw new Error(await extractErrorMessage(res, t('Réception impossible.', 'Receive failed.')));
            toast.success(t('Commande réceptionnée et stock mis à jour.', 'Order received and stock updated.'));
            router.reload();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        }
    }

    return (
        <AppShell title={t('Achats', 'Purchases')}>
            <Head title={t('Achats', 'Purchases')} />

            <div className="space-y-4">
                {!isAdmin && (
                    <p className="text-xs text-muted-foreground">
                        {t("Consultation seule — prix d'achat masqués.", 'Read-only — purchase prices hidden.')}
                    </p>
                )}

                <Tabs defaultValue="orders">
                    <TabsList>
                        <TabsTrigger value="orders">
                            {t('Bons de commande', 'Purchase orders')} ({orders.length})
                        </TabsTrigger>
                        <TabsTrigger value="suppliers">
                            {t('Fournisseurs', 'Suppliers')} ({suppliers.length})
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="orders" className="mt-4 space-y-4">
                        <div className="flex justify-end">
                            <NewOrderDialog suppliers={suppliers} products={products} isAdmin={isAdmin} />
                        </div>

                        {orders.length === 0 ? (
                            <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
                                {t('Aucun bon de commande.', 'No purchase orders.')}
                            </p>
                        ) : (
                            <div className="space-y-3">
                                {orders.map((po) => (
                                    <Card key={po.id}>
                                        <CardContent className="space-y-3 pt-4">
                                            <div className="flex flex-wrap items-start justify-between gap-2">
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-mono text-sm font-semibold">
                                                            {po.number ?? po.id.slice(0, 8)}
                                                        </span>
                                                        <Badge variant="outline">{statusLabel(po.status, t)}</Badge>
                                                    </div>
                                                    <p className="text-xs text-muted-foreground">
                                                        {po.supplier_name ?? po.supplier} · {formatDate(po.order_date)}
                                                    </p>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    {isAdmin && po.total_xaf != null && (
                                                        <span className="text-sm font-semibold tabular-nums">
                                                            {formatXAF(po.total_xaf)}
                                                        </span>
                                                    )}
                                                    {po.status !== 'recu' && po.status !== 'annule' && (
                                                        <>
                                                            <Select
                                                                value={po.status}
                                                                onValueChange={(s) => void updateStatus(po.id, s)}
                                                            >
                                                                <SelectTrigger className="h-8 w-36 text-xs">
                                                                    <SelectValue />
                                                                </SelectTrigger>
                                                                <SelectContent>
                                                                    {PO_STATUSES.filter((s) => s !== 'recu').map(
                                                                        (s) => (
                                                                            <SelectItem key={s} value={s}>
                                                                                {statusLabel(s, t)}
                                                                            </SelectItem>
                                                                        ),
                                                                    )}
                                                                </SelectContent>
                                                            </Select>
                                                            <Button
                                                                size="sm"
                                                                onClick={() => void receiveOrder(po.id)}
                                                                className="gap-1"
                                                            >
                                                                <PackageCheck className="size-3.5" />
                                                                {t('Réceptionner', 'Receive')}
                                                            </Button>
                                                        </>
                                                    )}
                                                </div>
                                            </div>

                                            {po.items.length > 0 && (
                                                <div className="rounded-md border">
                                                    <Table>
                                                        <TableHeader>
                                                            <TableRow>
                                                                <TableHead>{t('Désignation', 'Item')}</TableHead>
                                                                <TableHead className="text-right">
                                                                    {t('Qté', 'Qty')}
                                                                </TableHead>
                                                                {isAdmin && (
                                                                    <TableHead className="text-right">
                                                                        {t('P.U.', 'Unit price')}
                                                                    </TableHead>
                                                                )}
                                                            </TableRow>
                                                        </TableHeader>
                                                        <TableBody>
                                                            {po.items.map((it) => (
                                                                <TableRow key={it.id}>
                                                                    <TableCell className="text-sm">
                                                                        {it.label}
                                                                    </TableCell>
                                                                    <TableCell className="text-right text-sm tabular-nums">
                                                                        {it.quantity}
                                                                    </TableCell>
                                                                    {isAdmin && (
                                                                        <TableCell className="text-right text-sm tabular-nums">
                                                                            {it.unit_price_xaf != null
                                                                                ? formatXAF(it.unit_price_xaf)
                                                                                : '—'}
                                                                        </TableCell>
                                                                    )}
                                                                </TableRow>
                                                            ))}
                                                        </TableBody>
                                                    </Table>
                                                </div>
                                            )}

                                            {po.notes && <p className="text-xs text-muted-foreground">{po.notes}</p>}
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        )}
                    </TabsContent>

                    <TabsContent value="suppliers" className="mt-4 space-y-4">
                        <div className="flex justify-end">
                            <SupplierDialog />
                        </div>
                        <div className="overflow-x-auto rounded-[var(--panel-radius)] border border-border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>{t('Fournisseur', 'Supplier')}</TableHead>
                                        <TableHead>{t('Téléphone', 'Phone')}</TableHead>
                                        <TableHead>{t('Email', 'Email')}</TableHead>
                                        <TableHead>{t('Adresse', 'Address')}</TableHead>
                                        <TableHead className="text-right" />
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {suppliers.map((s) => (
                                        <TableRow key={s.id}>
                                            <TableCell className="font-medium">{s.name}</TableCell>
                                            <TableCell className="text-sm">{s.phone ?? '—'}</TableCell>
                                            <TableCell className="text-sm">{s.email ?? '—'}</TableCell>
                                            <TableCell className="text-xs text-muted-foreground">
                                                {s.address ?? '—'}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <SupplierDialog existing={s} />
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    </TabsContent>
                </Tabs>
            </div>
        </AppShell>
    );
}

function NewOrderDialog({
    suppliers,
    products,
    isAdmin,
}: {
    suppliers: SupplierRow[];
    products: ProductOption[];
    isAdmin: boolean;
}) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
    const [orderDate, setOrderDate] = useState(todayISO());
    const [notes, setNotes] = useState('');
    const [lines, setLines] = useState<
        Array<{ product_id: string; label: string; quantity: string; unit_price_xaf: string }>
    >([{ product_id: '', label: '', quantity: '1', unit_price_xaf: '0' }]);

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!supplierId) {
            toast.error(t('Choisissez un fournisseur.', 'Choose a supplier.'));
            return;
        }
        const items = lines
            .filter((l) => l.label.trim() && Number(l.quantity) > 0)
            .map((l) => ({
                product_id: l.product_id || null,
                label: l.label.trim(),
                quantity: Number(l.quantity),
                unit_price_xaf: Math.max(0, Math.round(Number(l.unit_price_xaf) || 0)),
            }));
        if (items.length === 0) {
            toast.error(t('Ajoutez au moins une ligne valide.', 'Add at least one valid line.'));
            return;
        }
        setSaving(true);
        try {
            const res = await apiFetch('/achats/orders', {
                method: 'POST',
                body: JSON.stringify({
                    supplier_id: supplierId,
                    order_date: orderDate || null,
                    notes: notes.trim() || null,
                    items,
                }),
            });
            if (!res.ok) throw new Error(await extractErrorMessage(res, t('Création impossible.', 'Creation failed.')));
            toast.success(t('Bon de commande créé.', 'Purchase order created.'));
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
                <Button size="sm" className="gap-1.5">
                    <Plus className="size-4" />
                    {t('Nouveau bon de commande', 'New purchase order')}
                </Button>
            }
            title={t('Nouveau bon de commande', 'New purchase order')}
            description={t(
                'Prépare une commande fournisseur pouvant être réceptionnée en stock.',
                'Create a supplier purchase order.',
            )}
            size="lg"
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                <FormDrawerSection
                    title={t('Fournisseur & Date', 'Supplier & Date')}
                    icon={<PackageCheck className="size-4" />}
                >
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div className="grid gap-1.5">
                            <Label className="text-xs">{t('Fournisseur *', 'Supplier *')}</Label>
                            <Select value={supplierId} onValueChange={setSupplierId}>
                                <SelectTrigger>
                                    <SelectValue placeholder={t('Choisir…', 'Choose…')} />
                                </SelectTrigger>
                                <SelectContent>
                                    {suppliers.map((s) => (
                                        <SelectItem key={s.id} value={s.id}>
                                            {s.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-1.5">
                            <Label className="text-xs">{t('Date', 'Date')}</Label>
                            <Input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
                        </div>
                    </div>
                </FormDrawerSection>

                <FormDrawerSection title={t('Articles commandés & Notes', 'Order lines & Notes')}>
                    <div className="space-y-2">
                        <Label className="text-xs">{t('Lignes *', 'Items *')}</Label>
                        {lines.map((line, i) => (
                            <div key={i} className="grid gap-2 sm:grid-cols-12">
                                <Input
                                    className="sm:col-span-6"
                                    placeholder={t('Article', 'Item')}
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
                                    min={0}
                                    className="sm:col-span-3"
                                    placeholder={isAdmin ? 'P.U. XAF' : '0'}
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
                        <div className="flex flex-wrap gap-2">
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                    setLines([
                                        ...lines,
                                        { product_id: '', label: '', quantity: '1', unit_price_xaf: '0' },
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
                                                product_id: p.id,
                                                label: p.name,
                                                quantity: '1',
                                                unit_price_xaf: String(p.purchase_price_xaf ?? 0),
                                            },
                                        ]);
                                    }}
                                >
                                    <SelectTrigger className="w-56">
                                        <SelectValue
                                            placeholder={t('Lier un produit du stock…', 'Link stock product…')}
                                        />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {products.map((p) => (
                                            <SelectItem key={p.id} value={p.id}>
                                                {p.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        </div>
                    </div>

                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Notes', 'Notes')}</Label>
                        <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                            {t('Annuler', 'Cancel')}
                        </Button>
                        <Button type="submit" disabled={saving}>
                            {saving ? t('Création…', 'Creating…') : t('Créer', 'Create')}
                        </Button>
                    </div>
                </FormDrawerSection>
            </form>
        </FormDrawer>
    );
}

function SupplierDialog({ existing }: { existing?: SupplierRow }) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        name: existing?.name ?? '',
        phone: existing?.phone ?? '',
        email: existing?.email ?? '',
        address: existing?.address ?? '',
        notes: existing?.notes ?? '',
    });

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!form.name.trim()) return;
        setSaving(true);
        try {
            const url = existing ? `/achats/suppliers/${existing.id}` : '/achats/suppliers';
            const method = existing ? 'PATCH' : 'POST';
            const res = await apiFetch(url, {
                method,
                body: JSON.stringify({
                    name: form.name.trim(),
                    phone: form.phone.trim() || null,
                    email: form.email.trim() || null,
                    address: form.address.trim() || null,
                    notes: form.notes.trim() || null,
                }),
            });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Enregistrement impossible.', 'Save failed.')));
            toast.success(
                existing
                    ? t('Fournisseur mis à jour.', 'Supplier updated.')
                    : t('Fournisseur ajouté.', 'Supplier added.'),
            );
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
                existing ? (
                    <Button size="icon" variant="ghost">
                        <Pencil className="size-3.5" />
                    </Button>
                ) : (
                    <Button size="sm" className="gap-1.5">
                        <Plus className="size-4" />
                        {t('Nouveau fournisseur', 'New supplier')}
                    </Button>
                )
            }
            title={existing ? t('Modifier le fournisseur', 'Edit supplier') : t('Nouveau fournisseur', 'New supplier')}
            description={t(
                'Coordonnées commerciales du fournisseur pour les commandes.',
                'Supplier contact details for purchase orders.',
            )}
            sectionTitle={t('Fiche fournisseur', 'Supplier profile')}
        >
            <form onSubmit={handleSubmit} className="space-y-3">
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Nom *', 'Name *')}</Label>
                    <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Téléphone', 'Phone')}</Label>
                        <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Email', 'Email')}</Label>
                        <Input
                            type="email"
                            value={form.email}
                            onChange={(e) => setForm({ ...form, email: e.target.value })}
                        />
                    </div>
                </div>
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Adresse', 'Address')}</Label>
                    <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Notes', 'Notes')}</Label>
                    <Textarea
                        rows={2}
                        value={form.notes}
                        onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    />
                </div>
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                        {t('Annuler', 'Cancel')}
                    </Button>
                    <Button type="submit" disabled={saving}>
                        {saving ? t('Enregistrement…', 'Saving…') : t('Enregistrer', 'Save')}
                    </Button>
                </div>
            </form>
        </FormDrawer>
    );
}
