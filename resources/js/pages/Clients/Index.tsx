import { useState, type ReactNode } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import { Calendar, FileSignature, PawPrint, Plus, Search, Users } from 'lucide-react';
import { AppShell, EmptyState } from '@/components/app/AppShell';
import { apiFetch } from '@/lib/http';
import { useI18n } from '@/lib/i18n';
import { todayISO, formatDate } from '@/lib/format';
import { contractLabel } from '@/lib/status';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FormDrawer, FormDrawerSection } from '@/components/app/FormDrawer';
import { DataList } from '@/components/app/DataList';
import type { SharedPageProps } from '@/types';

const CONTRACTS = ['aucun', 'ferme', 'particulier', 'toilettage'] as const;
type Contract = (typeof CONTRACTS)[number];

type ClientRow = {
    id: string;
    full_name: string;
    phone: string;
    quartier: string | null;
    email: string | null;
    contract_type: Contract;
    animal_count: number;
    created_at: string;
};

type ContractReqRow = {
    id: string;
    contract_type: Contract;
    full_name: string;
    phone: string;
    quartier: string | null;
    message: string | null;
};

type ClientsIndexProps = SharedPageProps & {
    clients: ClientRow[];
    contractRequests?: ContractReqRow[];
};

export default function ClientsPage() {
    const { t } = useI18n();
    const { props } = usePage<ClientsIndexProps>();
    const [search, setSearch] = useState('');
    const [contractFilter, setContractFilter] = useState<'all' | Contract>('all');

    const clients = props.clients ?? [];
    const requests = props.contractRequests ?? [];

    const attachRequest = (reqId: string) => {
        router.post(
            `/contrats/${reqId}/link-client`,
            { client_id: null },
            {
                preserveScroll: true,
                onError: (errs) =>
                    toast.error(Object.values(errs)[0] || t('Opération impossible.', 'Operation failed.')),
            },
        );
    };

    const q = search.trim().toLowerCase();
    const filtered = clients.filter((c) => {
        if (contractFilter !== 'all' && c.contract_type !== contractFilter) return false;
        if (!q) return true;
        return (
            c.full_name.toLowerCase().includes(q) ||
            c.phone.toLowerCase().includes(q) ||
            (c.quartier ?? '').toLowerCase().includes(q)
        );
    });

    const pillCounts = {
        all: clients.length,
        ferme: clients.filter((c) => c.contract_type === 'ferme').length,
        particulier: clients.filter((c) => c.contract_type === 'particulier').length,
        toilettage: clients.filter((c) => c.contract_type === 'toilettage').length,
        aucun: clients.filter((c) => c.contract_type === 'aucun').length,
    };

    return (
        <AppShell
            eyebrow={t('Dossiers médicaux', 'Medical records')}
            title={t('Clients', 'Clients')}
            description={t('Fiches clients, contrats et animaux', 'Client records, contracts and animals')}
            actions={<NewClientDialog />}
        >
            <Head title={t('Clients — Cabinet Vétérinaire CIEL', 'Clients — Cabinet Vétérinaire CIEL')} />

            <div className="flex flex-wrap gap-2">
                {(
                    [
                        ['all', t('Tous', 'All'), pillCounts.all],
                        ['ferme', t('Contrat Ferme', 'Farm'), pillCounts.ferme],
                        ['particulier', t('Contrat Particulier', 'Private'), pillCounts.particulier],
                        ['toilettage', t('Toilettage', 'Grooming'), pillCounts.toilettage],
                        ['aucun', t('Sans contrat', 'No contract'), pillCounts.aucun],
                    ] as const
                ).map(([key, label, count]) => {
                    const active = contractFilter === key;
                    return (
                        <button
                            key={key}
                            type="button"
                            onClick={() => setContractFilter(key)}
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
            {requests.length > 0 ? (
                <Card className="mb-6">
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <FileSignature className="size-4 text-primary" />
                            {t('Demandes de contrat reçues du site', 'Contract requests from the website')}
                            <Badge variant="outline">{requests.length}</Badge>
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ul className="divide-y divide-border">
                            {requests.map((r) => (
                                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                                    <div>
                                        <p className="font-medium text-foreground">
                                            {r.full_name} ·{' '}
                                            <span className="text-sm font-normal">
                                                {contractLabel(r.contract_type, t)}
                                            </span>
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            {r.phone} · {r.quartier ?? '—'} · {r.message ?? ''}
                                        </p>
                                    </div>
                                    <Button size="sm" onClick={() => attachRequest(r.id)}>
                                        {t('Créer / rattacher le client', 'Create / link client')}
                                    </Button>
                                </li>
                            ))}
                        </ul>
                    </CardContent>
                </Card>
            ) : null}

            <Card>
                <CardHeader>
                    <div className="relative max-w-md">
                        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            className="pl-9"
                            placeholder={t(
                                'Rechercher par nom, téléphone ou quartier',
                                'Search by name, phone or neighbourhood',
                            )}
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>
                </CardHeader>
                <CardContent>
                    {filtered.length === 0 ? (
                        <EmptyState
                            title={t('Aucun client', 'No client')}
                            description={t('Enregistrez un client au comptoir.', 'Register a client at the counter.')}
                        />
                    ) : (
                        <DataList
                            rows={filtered}
                            rowKey={(c) => c.id}
                            onRowClick={(c) => router.visit(`/clients/${c.id}`)}
                            columns={[
                                {
                                    id: 'name',
                                    header: t('Nom', 'Name'),
                                    mobile: 'title',
                                    cell: (c) => (
                                        <Link
                                            href={`/clients/${c.id}`}
                                            className="font-medium text-primary hover:underline"
                                            onClick={(e) => e.stopPropagation()}
                                        >
                                            {c.full_name}
                                        </Link>
                                    ),
                                },
                                {
                                    id: 'phone',
                                    header: t('Téléphone', 'Phone'),
                                    mobile: 'subtitle',
                                    cell: (c) => c.phone,
                                },
                                {
                                    id: 'quartier',
                                    header: t('Quartier', 'Neighbourhood'),
                                    cell: (c) => c.quartier ?? '—',
                                },
                                {
                                    id: 'contract',
                                    header: t('Contrat', 'Contract'),
                                    cell: (c) => <Badge variant="outline">{contractLabel(c.contract_type, t)}</Badge>,
                                },
                                {
                                    id: 'animals',
                                    header: t('Animaux', 'Animals'),
                                    mobileLabel: t('Animaux', 'Animals'),
                                    cell: (c) => c.animal_count ?? 0,
                                },
                                {
                                    id: 'created',
                                    header: t('Créé le', 'Created'),
                                    className: 'text-xs text-muted-foreground',
                                    cell: (c) => formatDate(c.created_at),
                                },
                            ]}
                        />
                    )}
                </CardContent>
            </Card>
        </AppShell>
    );
}

function NewClientDialog() {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [client, setClient] = useState({
        full_name: '',
        phone: '',
        quartier: '',
        email: '',
        address: '',
        notes: '',
        contract_type: 'aucun' as Contract,
    });
    const [animal, setAnimal] = useState({
        name: '',
        species: '',
        breed: '',
        sex: '',
        origin: '',
        diet: '',
    });
    const [reason, setReason] = useState('');
    const [date, setDate] = useState(todayISO());

    const create = async () => {
        if (!client.full_name.trim() || !client.phone.trim()) {
            toast.error(t('Nom et téléphone obligatoires.', 'Name and phone required.'));
            return;
        }
        setSaving(true);
        try {
            const cRes = await apiFetch('/clients', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({
                    full_name: client.full_name.trim(),
                    phone: client.phone.trim(),
                    quartier: client.quartier.trim() || null,
                    email: client.email.trim() || null,
                    address: client.address.trim() || null,
                    notes: client.notes.trim() || null,
                    contract_type: client.contract_type,
                }),
            });
            if (!cRes.ok) {
                const payload = (await cRes.json().catch(() => null)) as {
                    errors?: Record<string, string[]>;
                    message?: string;
                } | null;
                const msg = payload?.errors ? Object.values(payload.errors).flat()[0] : payload?.message;
                toast.error(msg || t('Création client impossible.', 'Could not create client.'));
                return;
            }
            const { id: clientId } = (await cRes.json()) as { id: string };

            let animalId: string | null = null;
            if (animal.name.trim()) {
                const aRes = await apiFetch('/animaux', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                    body: JSON.stringify({
                        client_id: clientId,
                        name: animal.name.trim(),
                        species: animal.species.trim() || '—',
                        breed: animal.breed.trim() || null,
                        sex: animal.sex.trim() || null,
                        origin: animal.origin.trim() || null,
                        diet: animal.diet.trim() || null,
                    }),
                });
                if (aRes.ok) {
                    const aData = (await aRes.json()) as { id?: string };
                    animalId = aData.id ?? null;
                }
            }

            if (reason.trim()) {
                await apiFetch('/agenda', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                    body: JSON.stringify({
                        client_id: clientId,
                        animal_id: animalId,
                        scheduled_date: date,
                        scheduled_time: '09:00',
                        reason: reason.trim(),
                        is_emergency: false,
                    }),
                });
            }

            toast.success(t('Client enregistré.', 'Client saved.'));
            setOpen(false);
            router.visit(`/clients/${clientId}`);
        } finally {
            setSaving(false);
        }
    };

    return (
        <FormDrawer
            open={open}
            onOpenChange={setOpen}
            trigger={
                <Button size="sm" className="gap-1">
                    <Plus className="size-4" /> {t('Nouveau client', 'New client')}
                </Button>
            }
            title={t('Nouveau client', 'New client')}
            description={t(
                'Crée une fiche propriétaire avec animal et premier rendez-vous optionnels.',
                'Create a client record with optional pet and first appointment.',
            )}
            size="lg"
        >
            <FormDrawerSection title={t('Coordonnées du client', 'Client details')} icon={<Users className="size-4" />}>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={t('Nom complet *', 'Full name *')}>
                        <Input
                            value={client.full_name}
                            onChange={(e) => setClient({ ...client, full_name: e.target.value })}
                        />
                    </Field>
                    <Field label={t('Téléphone *', 'Phone *')}>
                        <Input value={client.phone} onChange={(e) => setClient({ ...client, phone: e.target.value })} />
                    </Field>
                    <Field label={t('Quartier', 'Neighbourhood')}>
                        <Input
                            value={client.quartier}
                            onChange={(e) => setClient({ ...client, quartier: e.target.value })}
                        />
                    </Field>
                    <Field label={t('Type de contrat', 'Contract type')}>
                        <Select
                            value={client.contract_type}
                            onValueChange={(v) => setClient({ ...client, contract_type: v as Contract })}
                        >
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {CONTRACTS.map((c) => (
                                    <SelectItem key={c} value={c}>
                                        {contractLabel(c, t)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </Field>
                    <Field label={t('E-mail (facultatif)', 'Email (optional)')}>
                        <Input
                            type="email"
                            value={client.email}
                            onChange={(e) => setClient({ ...client, email: e.target.value })}
                        />
                    </Field>
                    <Field label={t('Adresse', 'Address')}>
                        <Input
                            value={client.address}
                            onChange={(e) => setClient({ ...client, address: e.target.value })}
                        />
                    </Field>
                    <Field label={t('Notes internes', 'Internal notes')} full>
                        <Textarea
                            rows={2}
                            value={client.notes}
                            onChange={(e) => setClient({ ...client, notes: e.target.value })}
                        />
                    </Field>
                </div>
            </FormDrawerSection>

            <FormDrawerSection
                title={t('Animal (facultatif)', 'Animal (optional)')}
                icon={<PawPrint className="size-4" />}
            >
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={t("Nom de l'animal", 'Animal name')}>
                        <Input value={animal.name} onChange={(e) => setAnimal({ ...animal, name: e.target.value })} />
                    </Field>
                    <Field label={t('Espèce', 'Species')}>
                        <Input
                            value={animal.species}
                            onChange={(e) => setAnimal({ ...animal, species: e.target.value })}
                        />
                    </Field>
                    <Field label={t('Race', 'Breed')}>
                        <Input value={animal.breed} onChange={(e) => setAnimal({ ...animal, breed: e.target.value })} />
                    </Field>
                    <Field label={t('Sexe', 'Sex')}>
                        <Input value={animal.sex} onChange={(e) => setAnimal({ ...animal, sex: e.target.value })} />
                    </Field>
                    <Field label={t('Origine', 'Origin')}>
                        <Input
                            value={animal.origin}
                            onChange={(e) => setAnimal({ ...animal, origin: e.target.value })}
                        />
                    </Field>
                    <Field label={t('Régime', 'Diet')}>
                        <Input value={animal.diet} onChange={(e) => setAnimal({ ...animal, diet: e.target.value })} />
                    </Field>
                </div>
            </FormDrawerSection>

            <FormDrawerSection
                title={t('Premier rendez-vous (facultatif)', 'First appointment (optional)')}
                icon={<Calendar className="size-4" />}
            >
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={t('Motif de consultation', 'Reason for visit')}>
                        <Input value={reason} onChange={(e) => setReason(e.target.value)} />
                    </Field>
                    <Field label={t('Date', 'Date')}>
                        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                    </Field>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                    <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                        {t('Annuler', 'Cancel')}
                    </Button>
                    <Button onClick={() => void create()} disabled={saving}>
                        {t('Enregistrer le client', 'Save client')}
                    </Button>
                </div>
            </FormDrawerSection>
        </FormDrawer>
    );
}

function Field({ label, children, full }: { label: string; children: ReactNode; full?: boolean }) {
    return (
        <div className={full ? 'grid gap-1.5 sm:col-span-2' : 'grid gap-1.5'}>
            <Label className="text-xs">{label}</Label>
            {children}
        </div>
    );
}
