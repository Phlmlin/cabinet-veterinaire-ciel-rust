import { useMemo, useState, type ReactNode } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import { Link as LinkIcon, Plus } from 'lucide-react';
import { AppShell, EmptyState } from '@/components/app/AppShell';
import { DeleteRecordDialog } from '@/components/app/DeleteRecordDialog';
import { useI18n } from '@/lib/i18n';
import { formatDate, formatXAF, shortTime } from '@/lib/format';
import { contractLabel, statusLabel } from '@/lib/status';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { FormDrawer } from '@/components/app/FormDrawer';
import type { SharedPageProps } from '@/types';

const CONTRACTS = ['aucun', 'ferme', 'particulier', 'toilettage'] as const;

type ClientRow = {
    id: string;
    full_name: string;
    phone: string;
    email: string | null;
    quartier: string | null;
    address: string | null;
    notes: string | null;
    contract_type: (typeof CONTRACTS)[number];
    profile_id: string | null;
};

type ClientShowProps = SharedPageProps & {
    client: ClientRow | null;
    animals: Array<{ id: string; record_no: string | null; name: string; species: string }>;
    appointments: Array<{
        id: string;
        scheduled_date: string;
        scheduled_time: string;
        reason: string | null;
        status: string;
        is_emergency: boolean;
    }>;
    invoices: Array<{ id: string; number: string | null; total_xaf: number }>;
    linkedProfile: { id: string; full_name: string; email: string | null; is_active: boolean } | null;
    clientAccounts: Array<{ id: string; full_name: string; email: string | null }>;
};

export default function ClientDetail() {
    const { t } = useI18n();
    const { props } = usePage<ClientShowProps>();
    const c = props.client;

    if (!c) {
        return (
            <AppShell eyebrow={t('Dossiers médicaux', 'Medical records')} title={t('Fiche client', 'Client record')}>
                <Head
                    title={t(
                        'Client introuvable — Cabinet Vétérinaire CIEL',
                        'Client not found — Cabinet Vétérinaire CIEL',
                    )}
                />
                <EmptyState title={t('Client introuvable', 'Client not found')} />
            </AppShell>
        );
    }

    return (
        <AppShell
            eyebrow={t('Dossiers médicaux', 'Medical records')}
            title={c.full_name}
            description={`${c.phone} · ${c.quartier ?? '—'}`}
            actions={
                <DeleteRecordDialog
                    kind="client"
                    id={c.id}
                    name={c.full_name}
                    onDeleted={() => router.visit('/clients')}
                />
            }
        >
            <Head title={`${c.full_name} — Cabinet Vétérinaire CIEL`} />
            <div className="grid gap-6 lg:grid-cols-3">
                <ClientInfoCard
                    client={c}
                    linkedProfile={props.linkedProfile}
                    clientAccounts={props.clientAccounts ?? []}
                />

                <Card className="lg:col-span-2">
                    <CardHeader className="flex flex-row items-center justify-between gap-2">
                        <CardTitle className="text-base">{t('Animaux', 'Animals')}</CardTitle>
                        <Button asChild size="sm" variant="outline" className="gap-1.5">
                            <Link href={`/animaux?client=${c.id}`}>
                                <Plus className="size-3.5" />
                                {t('Nouvel animal', 'New animal')}
                            </Link>
                        </Button>
                    </CardHeader>
                    <CardContent>
                        {props.animals.length === 0 ? (
                            <p className="text-sm text-muted-foreground">
                                {t('Aucun animal enregistré.', 'No animal registered.')}
                            </p>
                        ) : (
                            <ul className="divide-y divide-border">
                                {props.animals.map((a) => (
                                    <li key={a.id} className="flex items-center justify-between py-2 text-sm">
                                        <Link
                                            href={`/animaux/${a.id}`}
                                            className="font-medium text-primary hover:underline"
                                        >
                                            {a.name} · {a.species}
                                        </Link>
                                        <span className="text-xs text-muted-foreground">{a.record_no ?? ''}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </CardContent>
                </Card>

                <Card className="lg:col-span-2">
                    <CardHeader>
                        <CardTitle className="text-base">{t('Rendez-vous', 'Appointments')}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {props.appointments.length === 0 ? (
                            <p className="text-sm text-muted-foreground">
                                {t('Aucun rendez-vous.', 'No appointment.')}
                            </p>
                        ) : (
                            <ul className="divide-y divide-border">
                                {props.appointments.map((a) => (
                                    <li key={a.id} className="flex items-center justify-between py-2 text-sm">
                                        <span>
                                            <span className="font-mono text-xs tabular-nums">
                                                {formatDate(a.scheduled_date)} {shortTime(a.scheduled_time)}
                                            </span>{' '}
                                            — {a.reason ?? '—'}
                                        </span>
                                        <Badge variant={a.is_emergency ? 'destructive' : 'outline'}>
                                            {statusLabel(a.status, t)}
                                        </Badge>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">{t('Factures', 'Invoices')}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {props.invoices.length === 0 ? (
                            <p className="text-sm text-muted-foreground">{t('Aucune facture.', 'No invoice.')}</p>
                        ) : (
                            <ul className="divide-y divide-border">
                                {props.invoices.map((i) => (
                                    <li key={i.id} className="flex items-center justify-between py-2 text-sm">
                                        <Link
                                            href={`/factures/${i.id}`}
                                            className="font-mono text-xs text-primary hover:underline"
                                        >
                                            {i.number}
                                        </Link>
                                        <span className="font-mono tabular-nums">{formatXAF(i.total_xaf)}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </CardContent>
                </Card>
            </div>
        </AppShell>
    );
}

function ClientInfoCard({
    client,
    linkedProfile,
    clientAccounts,
}: {
    client: ClientRow;
    linkedProfile: ClientShowProps['linkedProfile'];
    clientAccounts: ClientShowProps['clientAccounts'];
}) {
    const { t } = useI18n();
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        full_name: client.full_name,
        phone: client.phone,
        email: client.email ?? '',
        quartier: client.quartier ?? '',
        address: client.address ?? '',
        notes: client.notes ?? '',
    });

    const startEdit = () => {
        setForm({
            full_name: client.full_name,
            phone: client.phone,
            email: client.email ?? '',
            quartier: client.quartier ?? '',
            address: client.address ?? '',
            notes: client.notes ?? '',
        });
        setEditing(true);
    };

    const setContract = (value: (typeof CONTRACTS)[number]) => {
        router.patch(
            `/clients/${client.id}`,
            {
                full_name: client.full_name,
                phone: client.phone,
                email: client.email,
                quartier: client.quartier,
                address: client.address,
                notes: client.notes,
                contract_type: value,
            },
            {
                preserveScroll: true,
                onError: (errs) =>
                    toast.error(Object.values(errs)[0] || t('Mise à jour impossible.', 'Update failed.')),
            },
        );
    };

    const save = () => {
        if (!form.full_name.trim() || !form.phone.trim()) {
            toast.error(t('Le nom complet et le téléphone sont obligatoires.', 'Full name and phone are required.'));
            return;
        }
        setSaving(true);
        router.patch(
            `/clients/${client.id}`,
            {
                full_name: form.full_name.trim(),
                phone: form.phone.trim(),
                email: form.email.trim() || null,
                quartier: form.quartier.trim() || null,
                address: form.address.trim() || null,
                notes: form.notes.trim() || null,
                contract_type: client.contract_type,
            },
            {
                preserveScroll: true,
                onSuccess: () => setEditing(false),
                onError: (errs) =>
                    toast.error(Object.values(errs)[0] || t('Mise à jour impossible.', 'Update failed.')),
                onFinish: () => setSaving(false),
            },
        );
    };

    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
                <CardTitle className="text-base">{t('Informations', 'Information')}</CardTitle>
                {!editing ? (
                    <Button size="sm" variant="outline" onClick={startEdit}>
                        {t('Modifier', 'Edit')}
                    </Button>
                ) : null}
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
                {editing ? (
                    <>
                        <Field label={t('Nom complet', 'Full name')}>
                            <Input
                                value={form.full_name}
                                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                            />
                        </Field>
                        <Field label={t('Téléphone', 'Phone')}>
                            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                        </Field>
                        <Field label={t('E-mail', 'Email')}>
                            <Input
                                type="email"
                                value={form.email}
                                onChange={(e) => setForm({ ...form, email: e.target.value })}
                            />
                        </Field>
                        <Field label={t('Quartier', 'Neighbourhood')}>
                            <Input
                                value={form.quartier}
                                onChange={(e) => setForm({ ...form, quartier: e.target.value })}
                            />
                        </Field>
                        <Field label={t('Adresse', 'Address')}>
                            <Input
                                value={form.address}
                                onChange={(e) => setForm({ ...form, address: e.target.value })}
                            />
                        </Field>
                        <Field label={t('Notes internes', 'Internal notes')}>
                            <Textarea
                                rows={3}
                                value={form.notes}
                                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                            />
                        </Field>
                        <p className="text-xs text-muted-foreground">
                            {t(
                                "Toute correction est enregistrée au Journal avec l'ancienne et la nouvelle valeur.",
                                'Every correction is recorded in the audit log with the previous and new value.',
                            )}
                        </p>
                        <div className="flex gap-2">
                            <Button size="sm" onClick={save} disabled={saving}>
                                {t('Enregistrer', 'Save')}
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => setEditing(false)} disabled={saving}>
                                {t('Annuler', 'Cancel')}
                            </Button>
                        </div>
                    </>
                ) : (
                    <>
                        <Row label={t('Téléphone', 'Phone')} value={client.phone} />
                        <Row label={t('Quartier', 'Neighbourhood')} value={client.quartier ?? '—'} />
                        <Row label={t('E-mail', 'Email')} value={client.email ?? '—'} />
                        <Row label={t('Adresse', 'Address')} value={client.address ?? '—'} />
                    </>
                )}

                <div>
                    <p className="text-xs text-muted-foreground">{t('Type de contrat', 'Contract type')}</p>
                    <Select
                        value={client.contract_type}
                        onValueChange={(v) => setContract(v as (typeof CONTRACTS)[number])}
                    >
                        <SelectTrigger className="mt-1">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {CONTRACTS.map((x) => (
                                <SelectItem key={x} value={x}>
                                    {contractLabel(x, t)}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                {!editing ? (
                    <div>
                        <p className="text-xs text-muted-foreground">{t('Notes internes', 'Internal notes')}</p>
                        <p className="whitespace-pre-line">{client.notes ?? '—'}</p>
                    </div>
                ) : null}

                <LinkedAccount
                    clientId={client.id}
                    profileId={client.profile_id}
                    linked={linkedProfile}
                    clientAccounts={clientAccounts}
                />
            </CardContent>
        </Card>
    );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="grid gap-1.5">
            <Label className="text-xs">{label}</Label>
            {children}
        </div>
    );
}

function Row({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="text-foreground">{value}</p>
        </div>
    );
}

function LinkedAccount({
    clientId,
    profileId,
    linked,
    clientAccounts,
}: {
    clientId: string;
    profileId: string | null;
    linked: ClientShowProps['linkedProfile'];
    clientAccounts: ClientShowProps['clientAccounts'];
}) {
    const { t } = useI18n();
    const { props } = usePage<SharedPageProps>();
    const isAdmin = props.auth?.isAdmin ?? false;
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [busy, setBusy] = useState(false);

    const matches = useMemo(() => {
        const needle = search.trim().toLowerCase();
        if (needle.length < 2) return clientAccounts.slice(0, 10);
        return clientAccounts
            .filter((p) => p.full_name.toLowerCase().includes(needle) || (p.email ?? '').toLowerCase().includes(needle))
            .slice(0, 10);
    }, [clientAccounts, search]);

    const setProfile = (next: string | null) => {
        setBusy(true);
        router.patch(
            `/clients/${clientId}/profile`,
            { profile_id: next },
            {
                preserveScroll: true,
                onSuccess: () => setOpen(false),
                onError: (errs) =>
                    toast.error(Object.values(errs)[0] || t('Mise à jour impossible.', 'Update failed.')),
                onFinish: () => setBusy(false),
            },
        );
    };

    const toggleActive = (active: boolean) => {
        if (!profileId) return;
        setBusy(true);
        router.patch(
            `/equipe/${profileId}/status`,
            { is_active: active },
            {
                preserveScroll: true,
                onError: (errs) =>
                    toast.error(Object.values(errs)[0] || t('Opération impossible.', 'Operation failed.')),
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <div>
            <p className="text-xs text-muted-foreground">{t('Compte client relié', 'Linked client account')}</p>
            {profileId ? (
                <div className="mt-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-foreground">
                            {linked?.email ?? linked?.full_name ?? t('Compte relié', 'Linked account')}
                        </span>
                        <Badge variant={linked?.is_active === false ? 'outline' : 'default'}>
                            {linked?.is_active === false ? t('Désactivé', 'Disabled') : t('Actif', 'Active')}
                        </Badge>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" onClick={() => setProfile(null)} disabled={busy}>
                            {t('Détacher le compte', 'Unlink account')}
                        </Button>
                        {isAdmin ? (
                            <Button
                                size="sm"
                                variant={linked?.is_active === false ? 'outline' : 'destructive'}
                                onClick={() => toggleActive(linked?.is_active === false)}
                                disabled={busy || !linked}
                            >
                                {linked?.is_active === false
                                    ? t('Réactiver le compte', 'Re-enable account')
                                    : t('Désactiver le compte', 'Disable account')}
                            </Button>
                        ) : null}
                    </div>
                </div>
            ) : (
                <p className="mt-1 text-muted-foreground">{t('Aucun compte relié.', 'No account linked.')}</p>
            )}

            <FormDrawer
                open={open}
                onOpenChange={setOpen}
                trigger={
                    <Button size="sm" variant="outline" className="mt-2 gap-1">
                        <LinkIcon className="size-4" /> {t('Relier un compte', 'Link an account')}
                    </Button>
                }
                title={t('Relier un compte client', 'Link a client account')}
                description={t(
                    'Associe un compte utilisateur existant à la fiche client.',
                    'Associate an existing user account with this client record.',
                )}
                sectionTitle={t('Sélection du compte', 'Select account')}
                sectionIcon={<LinkIcon className="size-4" />}
            >
                <div className="grid gap-3">
                    <Input
                        placeholder={t('Rechercher par e-mail ou nom', 'Search by email or name')}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                    <div className="max-h-72 overflow-y-auto rounded-md border border-border">
                        {matches.length === 0 ? (
                            <p className="p-3 text-sm text-muted-foreground">
                                {t('Aucun compte trouvé.', 'No account found.')}
                            </p>
                        ) : (
                            matches.map((p) => (
                                <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => setProfile(p.id)}
                                    disabled={busy}
                                    className="flex w-full items-center justify-between gap-3 border-b border-border px-3 py-2 text-left text-sm last:border-0 hover:bg-secondary cursor-pointer"
                                >
                                    <span>{p.full_name || t('Sans nom', 'Unnamed')}</span>
                                    <span className="text-xs text-muted-foreground">{p.email ?? ''}</span>
                                </button>
                            ))
                        )}
                    </div>
                </div>
            </FormDrawer>
        </div>
    );
}
