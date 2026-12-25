import { useMemo, useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import { toast } from 'sonner';
import { PawPrint, Plus, Search } from 'lucide-react';
import { AppShell } from '@/components/app/AppShell';
import { ClientPicker, type PickerClient } from '@/components/app/ClientPicker';
import { DataList, type DataColumn } from '@/components/app/DataList';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormDrawer } from '@/components/app/FormDrawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDate } from '@/lib/format';
import { apiFetch, extractErrorMessage } from '@/lib/http';
import { useI18n } from '@/lib/i18n';

interface AnimalRow {
    id: string;
    record_no: string | null;
    client_id: string;
    name: string;
    species: string;
    breed: string | null;
    sex: string | null;
    birth_date: string | null;
    weight_kg: number | string | null;
    client_full_name: string | null;
    client_phone: string | null;
}

interface AnimalsIndexProps {
    animals: AnimalRow[];
    clients: PickerClient[];
    filters: { q: string };
}

export default function AnimalsIndex({ animals, clients, filters }: AnimalsIndexProps) {
    const { t } = useI18n();
    const [q, setQ] = useState(filters.q ?? '');

    const filtered = useMemo(() => {
        const term = q.trim().toLowerCase();
        if (!term) return animals;
        return animals.filter((a) =>
            [a.name, a.record_no, a.species, a.breed, a.client_full_name, a.client_phone]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(term)),
        );
    }, [animals, q]);

    const columns: DataColumn<AnimalRow>[] = [
        {
            id: 'name',
            header: t('Animal', 'Animal'),
            mobile: 'title',
            cell: (a) => (
                <div>
                    <div className="flex items-center gap-2">
                        <Link
                            href={`/animaux/${a.id}`}
                            className="font-medium text-foreground hover:underline"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {a.name}
                        </Link>
                        {a.record_no && (
                            <Badge variant="outline" className="font-mono text-[10px]">
                                {a.record_no}
                            </Badge>
                        )}
                    </div>
                </div>
            ),
        },
        {
            id: 'species',
            header: t('Espèce / Race', 'Species / Breed'),
            mobile: 'subtitle',
            cell: (a) => (
                <span className="text-sm text-muted-foreground">
                    {a.species}
                    {a.breed ? ` · ${a.breed}` : ''}
                    {a.sex ? ` · ${a.sex}` : ''}
                </span>
            ),
        },
        {
            id: 'owner',
            header: t('Propriétaire', 'Owner'),
            cell: (a) => (
                <Link
                    href={`/clients/${a.client_id}`}
                    className="text-sm hover:underline"
                    onClick={(e) => e.stopPropagation()}
                >
                    {a.client_full_name ?? '—'}
                    {a.client_phone ? ` (${a.client_phone})` : ''}
                </Link>
            ),
        },
        {
            id: 'birth',
            header: t('Naissance', 'Birth date'),
            cell: (a) => <span className="text-xs text-muted-foreground">{formatDate(a.birth_date)}</span>,
        },
        {
            id: 'weight',
            header: t('Poids', 'Weight'),
            headClassName: 'text-right',
            className: 'text-right tabular-nums text-sm',
            mobile: 'amount',
            cell: (a) => (a.weight_kg != null ? `${a.weight_kg} kg` : '—'),
        },
    ];

    return (
        <AppShell title={t('Animaux', 'Animals')}>
            <Head title={t('Animaux', 'Animals')} />

            <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative min-w-64 flex-1 max-w-md">
                        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            value={q}
                            onChange={(e) => setQ(e.target.value)}
                            placeholder={t(
                                'Rechercher par nom, dossier, espèce, propriétaire…',
                                'Search by name, record no., species, owner…',
                            )}
                            className="pl-9"
                        />
                    </div>
                    <NewAnimalDialog clients={clients} />
                </div>

                <DataList
                    rows={filtered}
                    columns={columns}
                    rowKey={(a) => a.id}
                    onRowClick={(a) => router.visit(`/animaux/${a.id}`)}
                    empty={
                        <div className="flex flex-col items-center justify-center rounded-[var(--panel-radius)] border border-dashed border-border py-12 text-center">
                            <PawPrint className="mb-2 size-8 text-muted-foreground" />
                            <p className="text-sm text-muted-foreground">
                                {t('Aucun animal trouvé.', 'No animals found.')}
                            </p>
                        </div>
                    }
                />
            </div>
        </AppShell>
    );
}

function NewAnimalDialog({ clients }: { clients: PickerClient[] }) {
    const { t } = useI18n();
    const preselectedClient =
        typeof window !== 'undefined' ? (new URLSearchParams(window.location.search).get('client') ?? '') : '';
    const hasPreselected = Boolean(preselectedClient && clients.some((c) => c.id === preselectedClient));
    const [open, setOpen] = useState(hasPreselected);
    const [saving, setSaving] = useState(false);
    const [clientId, setClientId] = useState(hasPreselected ? preselectedClient : '');
    const [form, setForm] = useState({
        name: '',
        species: '',
        breed: '',
        sex: '',
        birth_date: '',
        origin: '',
        diet: '',
        weight_kg: '',
        allergies: '',
    });

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!clientId) {
            toast.error(t('Choisissez un propriétaire.', 'Choose an owner.'));
            return;
        }
        if (!form.name.trim()) {
            toast.error(t('Nom requis.', 'Name required.'));
            return;
        }

        setSaving(true);
        try {
            const res = await apiFetch('/animaux', {
                method: 'POST',
                body: JSON.stringify({
                    client_id: clientId,
                    name: form.name.trim(),
                    species: form.species.trim() || '—',
                    breed: form.breed.trim() || null,
                    sex: form.sex.trim() || null,
                    birth_date: form.birth_date || null,
                    origin: form.origin.trim() || null,
                    diet: form.diet.trim() || null,
                    weight_kg: form.weight_kg.trim() || null,
                    allergies: form.allergies.trim() || null,
                }),
            });
            if (!res.ok) {
                throw new Error(
                    await extractErrorMessage(res, t('Enregistrement impossible.', 'Could not save animal.')),
                );
            }
            const data = (await res.json()) as { id?: string };
            toast.success(t('Animal enregistré.', 'Animal saved.'));
            setOpen(false);
            if (data.id) {
                router.visit(`/animaux/${data.id}`);
            } else {
                router.reload({ only: ['animals'] });
            }
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        } finally {
            setSaving(false);
        }
    }

    const fields: Array<[keyof typeof form, string, string]> = [
        ['name', t('Nom *', 'Name *'), 'text'],
        ['species', t('Espèce', 'Species'), 'text'],
        ['breed', t('Race', 'Breed'), 'text'],
        ['sex', t('Sexe', 'Sex'), 'text'],
        ['birth_date', t('Date de naissance', 'Birth date'), 'date'],
        ['weight_kg', t('Poids (kg)', 'Weight (kg)'), 'number'],
        ['origin', t('Origine', 'Origin'), 'text'],
        ['diet', t('Régime', 'Diet'), 'text'],
        ['allergies', t('Allergies', 'Allergies'), 'text'],
    ];

    return (
        <FormDrawer
            open={open}
            onOpenChange={setOpen}
            trigger={
                <Button size="sm" className="gap-1.5">
                    <Plus className="size-4" />
                    {t('Nouvel animal', 'New animal')}
                </Button>
            }
            title={t('Nouvel animal', 'New animal')}
            description={t(
                'Enregistre une nouvelle fiche patient rattachée à un propriétaire.',
                'Register a new patient record linked to an owner.',
            )}
            sectionTitle={t('Signalement de l’animal', 'Animal profile')}
            sectionIcon={<PawPrint className="size-4" />}
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Propriétaire *', 'Owner *')}</Label>
                    <ClientPicker clients={clients} value={clientId} onChange={setClientId} />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                    {fields.map(([key, label, type]) => (
                        <div key={key} className={key === 'allergies' ? 'grid gap-1.5 sm:col-span-2' : 'grid gap-1.5'}>
                            <Label className="text-xs">{label}</Label>
                            <Input
                                type={type}
                                step={type === 'number' ? '0.1' : undefined}
                                value={form[key]}
                                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                            />
                        </div>
                    ))}
                </div>
                <div className="flex justify-end gap-2 pt-2">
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
