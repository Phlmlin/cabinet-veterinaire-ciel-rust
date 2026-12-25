import { useMemo, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import { Plus, Search, Syringe, CalendarPlus, Phone } from 'lucide-react';
import { AppShell, EmptyState } from '@/components/app/AppShell';
import { useI18n } from '@/lib/i18n';
import { formatDate, todayISO } from '@/lib/format';
import {
    COMMON_VACCINES,
    URGENCY_DOT,
    URGENCY_TEXT,
    diffDaysISO,
    pendingReminders,
    reminderShortcuts,
    urgencyLabel,
    vaccineUrgency,
    type VaccinationRow,
} from '@/lib/vaccines';
import { ReminderPicker } from '@/components/app/ReminderPicker';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { FormDrawer } from '@/components/app/FormDrawer';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import type { SharedPageProps } from '@/types';

type BackendReminder = {
    id: string;
    vaccine: string;
    given_on: string;
    next_due: string;
    days_diff: number;
    notes: string | null;
    animal_id: string;
    animal_name: string;
    animal_species: string;
    client_id: string;
    client_full_name: string;
    client_phone: string;
};

type RecordedVaccination = {
    id: string;
    vaccine: string;
    given_on: string;
    next_due: string | null;
    notes: string | null;
    animal_id: string;
    animal_name: string;
    animal_species: string;
    client_id: string;
    client_full_name: string;
    client_phone: string;
};

type VaccineAnimal = {
    id: string;
    name: string;
    species: string;
    client_full_name: string;
};

type VaccinesProps = SharedPageProps & {
    allReminders: BackendReminder[];
    recordedVaccinations?: RecordedVaccination[];
    animals: VaccineAnimal[];
    filter?: string;
    q?: string;
};

type Filter = 'retard' | 'today' | 'tomorrow' | 'd3' | 'd7' | 'd30' | 'all' | 'recorded';

export default function VaccinesPage() {
    const { t } = useI18n();
    const { props } = usePage<VaccinesProps>();
    const today = todayISO();
    const [filter, setFilter] = useState<Filter>((props.filter as Filter) || 'd7');
    const [search, setSearch] = useState(props.q ?? '');

    const rows = useMemo(() => {
        const mapped: VaccinationRow[] = (props.allReminders ?? []).map((r) => ({
            id: r.id,
            vaccine: r.vaccine,
            given_on: r.given_on,
            next_due: r.next_due,
            animal_id: r.animal_id,
            animal_name: r.animal_name,
            species: r.animal_species,
            client_id: r.client_id,
            client_name: r.client_full_name,
            client_phone: r.client_phone,
        }));
        return pendingReminders(mapped);
    }, [props.allReminders]);

    const recordedRows = useMemo<VaccinationRow[]>(() => {
        return (props.recordedVaccinations ?? []).map((r) => ({
            id: r.id,
            vaccine: r.vaccine,
            given_on: r.given_on,
            next_due: r.next_due,
            animal_id: r.animal_id,
            animal_name: r.animal_name,
            species: r.animal_species,
            client_id: r.client_id,
            client_name: r.client_full_name,
            client_phone: r.client_phone,
        }));
    }, [props.recordedVaccinations]);

    const filters: { key: Filter; label: string }[] = [
        { key: 'retard', label: t('En retard', 'Overdue') },
        { key: 'today', label: t("Aujourd'hui", 'Today') },
        { key: 'tomorrow', label: t('Demain', 'Tomorrow') },
        { key: 'd3', label: t('3 jours', '3 days') },
        { key: 'd7', label: t('7 jours', '7 days') },
        { key: 'd30', label: t('30 jours', '30 days') },
        { key: 'all', label: t('Tous les rappels', 'All reminders') },
        { key: 'recorded', label: `${t('Enregistrés', 'Recorded')} (${recordedRows.length})` },
    ];

    const filteredRecorded = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return recordedRows;
        return recordedRows.filter((r) => {
            const hay = [r.animal_name, r.species, r.client_name, r.client_phone, r.vaccine]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return hay.includes(q);
        });
    }, [recordedRows, search]);

    const filtered = useMemo(() => {
        if (filter === 'recorded') return filteredRecorded;
        const q = search.trim().toLowerCase();
        return rows.filter((r) => {
            const d = diffDaysISO(today, r.next_due!);
            const okFilter =
                filter === 'all'
                    ? true
                    : filter === 'retard'
                      ? d < 0
                      : filter === 'today'
                        ? d === 0
                        : filter === 'tomorrow'
                          ? d === 1
                          : filter === 'd3'
                            ? d <= 3
                            : filter === 'd7'
                              ? d <= 7
                              : d <= 30;
            if (!okFilter) return false;
            if (!q) return true;
            const hay = [r.animal_name, r.species, r.client_name, r.client_phone, r.vaccine]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return hay.includes(q);
        });
    }, [rows, filteredRecorded, filter, search, today]);

    return (
        <AppShell
            eyebrow={t('Dossiers médicaux', 'Medical records')}
            title={t('Rappels de vaccins', 'Vaccine reminders')}
            description={t(
                'Rappels de vaccination à honorer et registre des injections enregistrées',
                'Vaccination reminders to honour and recorded vaccinations log',
            )}
            actions={<NewVaccineDialog animals={props.animals ?? []} onCreated={() => setFilter('recorded')} />}
        >
            <Head title={t('Vaccins — Cabinet Vétérinaire CIEL', 'Vaccines — Cabinet Vétérinaire CIEL')} />
            <Card>
                <CardHeader className="gap-3">
                    <div className="flex flex-wrap gap-1.5">
                        {filters.map((f) => (
                            <button
                                key={f.key}
                                type="button"
                                onClick={() => setFilter(f.key)}
                                className={cn(
                                    'rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                                    filter === f.key
                                        ? 'border-primary bg-primary text-primary-foreground'
                                        : 'border-border bg-card text-muted-foreground hover:bg-secondary',
                                )}
                            >
                                {f.label}
                            </button>
                        ))}
                    </div>
                    <div className="relative max-w-md">
                        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            className="pl-9"
                            placeholder={t('Animal, propriétaire, téléphone, vaccin', 'Animal, owner, phone, vaccine')}
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>
                </CardHeader>
                <CardContent>
                    {filtered.length === 0 ? (
                        <EmptyState
                            title={
                                filter === 'recorded'
                                    ? t('Aucun vaccin enregistré', 'No vaccination recorded')
                                    : t('Aucun rappel', 'No reminder')
                            }
                            description={
                                filter === 'recorded'
                                    ? t('Aucune injection enregistrée pour le moment.', 'No vaccination recorded yet.')
                                    : t(
                                          'Aucun vaccin à renouveler pour cette période.',
                                          'No vaccine due for this period.',
                                      )
                            }
                            action={
                                filter !== 'recorded' && recordedRows.length > 0 ? (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() => setFilter('recorded')}
                                    >
                                        {t(
                                            `Voir les ${recordedRows.length} vaccin(s) enregistré(s)`,
                                            `View ${recordedRows.length} recorded vaccine(s)`,
                                        )}
                                    </Button>
                                ) : undefined
                            }
                        />
                    ) : (
                        <>
                            <div className="grid gap-3 md:hidden">
                                {filtered.map((r) => (
                                    <ReminderCard key={r.id} row={r} today={today} />
                                ))}
                            </div>
                            <div className="hidden overflow-x-auto rounded-[var(--panel-radius)] border border-border md:block">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>
                                                {filter === 'recorded'
                                                    ? t('Injecté le', 'Given on')
                                                    : t('Urgence', 'Urgency')}
                                            </TableHead>
                                            <TableHead>{t('Animal', 'Animal')}</TableHead>
                                            <TableHead>{t('Propriétaire', 'Owner')}</TableHead>
                                            <TableHead>{t('Téléphone', 'Phone')}</TableHead>
                                            <TableHead>{t('Vaccin', 'Vaccine')}</TableHead>
                                            <TableHead>{t('Rappel prévu', 'Due on')}</TableHead>
                                            <TableHead className="text-right">{t('Actions', 'Actions')}</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filtered.map((r) => {
                                            const u = r.next_due ? vaccineUrgency(r.next_due, today) : null;
                                            const urgent = r.next_due ? diffDaysISO(today, r.next_due) <= 7 : false;
                                            return (
                                                <TableRow
                                                    key={r.id}
                                                    className={cn(
                                                        filter !== 'recorded' && urgent && 'bg-destructive/5',
                                                    )}
                                                >
                                                    <TableCell>
                                                        {filter === 'recorded' ? (
                                                            <span className="font-mono text-xs tabular-nums">
                                                                {formatDate(r.given_on)}
                                                            </span>
                                                        ) : u && r.next_due ? (
                                                            <span className="flex items-center gap-2 text-xs">
                                                                <span
                                                                    className={cn(
                                                                        'size-2.5 shrink-0 rounded-full',
                                                                        URGENCY_DOT[u],
                                                                    )}
                                                                />
                                                                <span className={URGENCY_TEXT[u]}>
                                                                    {urgencyLabel(r.next_due, t, today)}
                                                                </span>
                                                            </span>
                                                        ) : (
                                                            '—'
                                                        )}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Link
                                                            href={`/animaux/${r.animal_id}`}
                                                            className="font-medium text-primary hover:underline"
                                                        >
                                                            {r.animal_name}
                                                        </Link>
                                                        <span className="ml-1 text-xs text-muted-foreground">
                                                            {r.species}
                                                        </span>
                                                    </TableCell>
                                                    <TableCell>
                                                        {r.client_id ? (
                                                            <Link
                                                                href={`/clients/${r.client_id}`}
                                                                className="text-primary hover:underline"
                                                            >
                                                                {r.client_name}
                                                            </Link>
                                                        ) : (
                                                            '—'
                                                        )}
                                                    </TableCell>
                                                    <TableCell>
                                                        {r.client_phone ? (
                                                            <a
                                                                href={`tel:${r.client_phone}`}
                                                                className="text-primary hover:underline"
                                                            >
                                                                {r.client_phone}
                                                            </a>
                                                        ) : (
                                                            '—'
                                                        )}
                                                    </TableCell>
                                                    <TableCell>{r.vaccine}</TableCell>
                                                    <TableCell className="font-mono text-xs tabular-nums">
                                                        {r.next_due
                                                            ? formatDate(r.next_due)
                                                            : t('Sans rappel', 'No reminder')}
                                                    </TableCell>
                                                    <TableCell>
                                                        <div className="flex justify-end gap-2">
                                                            <MarkVaccinatedDialog row={r} />
                                                            <BookButton row={r} />
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            </div>
                        </>
                    )}
                </CardContent>
            </Card>
            {filter !== 'recorded' && filteredRecorded.length > 0 ? (
                <Card>
                    <CardHeader className="pb-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-base font-semibold text-foreground">
                                {t('Vaccins enregistrés', 'Recorded vaccinations')} ({filteredRecorded.length})
                            </h2>
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setFilter('recorded')}
                                className="text-xs text-primary"
                            >
                                {t('Afficher uniquement le registre', 'Show recorded log only')}
                            </Button>
                        </div>
                    </CardHeader>
                    <CardContent>
                        <div className="overflow-x-auto rounded-[var(--panel-radius)] border border-border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>{t('Injecté le', 'Given on')}</TableHead>
                                        <TableHead>{t('Animal', 'Animal')}</TableHead>
                                        <TableHead>{t('Propriétaire', 'Owner')}</TableHead>
                                        <TableHead>{t('Vaccin', 'Vaccine')}</TableHead>
                                        <TableHead>{t('Rappel prévu', 'Due on')}</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredRecorded.slice(0, 15).map((r) => (
                                        <TableRow key={`rec-${r.id}`}>
                                            <TableCell className="font-mono text-xs tabular-nums">
                                                {formatDate(r.given_on)}
                                            </TableCell>
                                            <TableCell>
                                                <Link
                                                    href={`/animaux/${r.animal_id}`}
                                                    className="font-medium text-primary hover:underline"
                                                >
                                                    {r.animal_name}
                                                </Link>
                                                <span className="ml-1 text-xs text-muted-foreground">{r.species}</span>
                                            </TableCell>
                                            <TableCell>
                                                {r.client_id ? (
                                                    <Link
                                                        href={`/clients/${r.client_id}`}
                                                        className="text-primary hover:underline"
                                                    >
                                                        {r.client_name}
                                                    </Link>
                                                ) : (
                                                    '—'
                                                )}
                                            </TableCell>
                                            <TableCell>{r.vaccine}</TableCell>
                                            <TableCell className="font-mono text-xs tabular-nums">
                                                {r.next_due ? formatDate(r.next_due) : t('Sans rappel', 'No reminder')}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    </CardContent>
                </Card>
            ) : null}
        </AppShell>
    );
}

function ReminderCard({ row, today }: { row: VaccinationRow; today: string }) {
    const { t } = useI18n();
    const u = row.next_due ? vaccineUrgency(row.next_due, today) : null;
    const urgent = row.next_due ? diffDaysISO(today, row.next_due) <= 7 : false;
    return (
        <div
            className={cn(
                'rounded-xl border p-4',
                urgent ? 'border-destructive/40 bg-destructive/5' : 'border-border bg-card',
            )}
        >
            <div className="flex items-center gap-2 text-xs">
                {u && row.next_due ? (
                    <>
                        <span className={cn('size-2.5 shrink-0 rounded-full', URGENCY_DOT[u])} />
                        <span className={URGENCY_TEXT[u]}>{urgencyLabel(row.next_due, t, today)}</span>
                    </>
                ) : (
                    <span className="text-muted-foreground">{t('Enregistré', 'Recorded')}</span>
                )}
                <span className="ml-auto text-muted-foreground">
                    {row.next_due ? formatDate(row.next_due) : formatDate(row.given_on)}
                </span>
            </div>
            <p className="mt-2 font-medium">
                <Link href={`/animaux/${row.animal_id}`} className="text-primary hover:underline">
                    {row.animal_name}
                </Link>{' '}
                <span className="text-xs font-normal text-muted-foreground">{row.species}</span>
            </p>
            <p className="text-sm text-muted-foreground">
                {row.vaccine} ·{' '}
                {row.client_id ? (
                    <Link href={`/clients/${row.client_id}`} className="text-primary hover:underline">
                        {row.client_name}
                    </Link>
                ) : (
                    '—'
                )}
            </p>
            {row.client_phone ? (
                <a
                    href={`tel:${row.client_phone}`}
                    className="mt-3 flex items-center justify-center gap-2 rounded-lg bg-secondary py-3 text-lg font-semibold text-foreground"
                >
                    <Phone className="size-5" />
                    {row.client_phone}
                </a>
            ) : null}
            <div className="mt-3 flex gap-2">
                <MarkVaccinatedDialog row={row} />
                <BookButton row={row} />
            </div>
        </div>
    );
}

function MarkVaccinatedDialog({ row }: { row: VaccinationRow }) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [givenOn, setGivenOn] = useState(todayISO());
    const [nextDue, setNextDue] = useState(reminderShortcuts(todayISO())[3]!.value);
    const [saving, setSaving] = useState(false);

    const save = () => {
        setSaving(true);
        router.post(
            '/vaccins',
            {
                animal_id: row.animal_id,
                vaccine: row.vaccine,
                given_on: givenOn,
                next_due: nextDue || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => setOpen(false),
                onError: (errs) =>
                    toast.error(Object.values(errs)[0] || t('Erreur lors de l’enregistrement.', 'Save error.')),
                onFinish: () => setSaving(false),
            },
        );
    };

    return (
        <FormDrawer
            open={open}
            onOpenChange={setOpen}
            trigger={
                <Button size="sm" className="flex-1 gap-1 md:flex-none">
                    <Syringe className="size-4" /> {t('Vacciné', 'Vaccinated')}
                </Button>
            }
            title={`${t('Confirmer la vaccination', 'Confirm vaccination')} — ${row.vaccine}`}
            description={t(
                'Enregistre l’injection effectuée et planifie le prochain rappel.',
                'Record completed vaccination and schedule next booster.',
            )}
            sectionTitle={t('Suivi vaccinal', 'Vaccination follow-up')}
            sectionIcon={<Syringe className="size-4" />}
        >
            <div className="grid gap-4">
                <p className="text-sm text-muted-foreground">
                    {row.animal_name} · {row.client_name}
                </p>
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t("Date d'administration", 'Date given')}</Label>
                    <Input
                        type="date"
                        value={givenOn}
                        onChange={(e) => {
                            setGivenOn(e.target.value);
                            if (e.target.value) setNextDue(reminderShortcuts(e.target.value)[3]!.value);
                        }}
                    />
                </div>
                <ReminderPicker given={givenOn} value={nextDue} onChange={setNextDue} />
                <div className="flex justify-end gap-2 pt-2">
                    <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                        {t('Annuler', 'Cancel')}
                    </Button>
                    <Button onClick={save} disabled={saving}>
                        {t('Enregistrer', 'Save')}
                    </Button>
                </div>
            </div>
        </FormDrawer>
    );
}

function BookButton({ row }: { row: VaccinationRow }) {
    const { t } = useI18n();
    const book = () => {
        const params = new URLSearchParams();
        if (row.client_id) params.set('client_id', row.client_id);
        if (row.animal_id) params.set('animal_id', row.animal_id);
        params.set('reason', t(`Rappel de vaccin — ${row.vaccine}`, `Vaccine booster — ${row.vaccine}`));
        params.set('nouveau', '1');
        router.visit(`/agenda?${params.toString()}`);
    };
    return (
        <Button size="sm" variant="outline" className="flex-1 gap-1 md:flex-none" onClick={book}>
            <CalendarPlus className="size-4" /> {t('Prendre RDV', 'Book')}
        </Button>
    );
}

function NewVaccineDialog({ animals, onCreated }: { animals: VaccineAnimal[]; onCreated?: () => void }) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [animal, setAnimal] = useState<{ id: string; label: string } | null>(null);
    const [vaccine, setVaccine] = useState('');
    const [givenOn, setGivenOn] = useState(todayISO());
    const [nextDue, setNextDue] = useState(reminderShortcuts(todayISO())[3]!.value);
    const [notes, setNotes] = useState('');
    const [saving, setSaving] = useState(false);

    const results = useMemo(() => {
        const needle = search.trim().toLowerCase();
        if (needle.length < 2) return [];
        return animals
            .filter((a) => [a.name, a.species, a.client_full_name].join(' ').toLowerCase().includes(needle))
            .slice(0, 20);
    }, [animals, search]);

    const save = () => {
        if (!animal) {
            toast.error(t('Sélectionnez un animal.', 'Select an animal.'));
            return;
        }
        if (!vaccine.trim()) {
            toast.error(t('Nom du vaccin obligatoire.', 'Vaccine name required.'));
            return;
        }
        setSaving(true);
        router.post(
            '/vaccins',
            {
                animal_id: animal.id,
                vaccine: vaccine.trim(),
                given_on: givenOn,
                next_due: nextDue || null,
                notes: notes.trim() || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setOpen(false);
                    setAnimal(null);
                    setSearch('');
                    setVaccine('');
                    setNotes('');
                    onCreated?.();
                },
                onError: (errs) =>
                    toast.error(Object.values(errs)[0] || t('Erreur lors de l’enregistrement.', 'Save error.')),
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
                    <Plus className="size-4" /> {t('Nouveau vaccin', 'New vaccine')}
                </Button>
            }
            title={t('Nouveau vaccin', 'New vaccine')}
            description={t(
                'Ajoute une vaccination pour un patient et programme la date de rappel.',
                'Record a vaccine administration and schedule reminder.',
            )}
            sectionTitle={t('Détails du vaccin', 'Vaccine details')}
            sectionIcon={<Syringe className="size-4" />}
        >
            <div className="grid gap-4">
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Animal *', 'Animal *')}</Label>
                    <Input
                        placeholder={t("Nom de l'animal ou propriétaire", 'Animal or owner name')}
                        value={animal ? animal.label : search}
                        onChange={(e) => {
                            setAnimal(null);
                            setSearch(e.target.value);
                        }}
                    />
                    {!animal && results.length > 0 ? (
                        <div className="max-h-44 overflow-y-auto rounded-md border border-border">
                            {results.map((a) => (
                                <button
                                    key={a.id}
                                    type="button"
                                    onClick={() =>
                                        setAnimal({
                                            id: a.id,
                                            label: `${a.name} — ${a.client_full_name}`,
                                        })
                                    }
                                    className="flex w-full flex-col border-b border-border px-3 py-2 text-left text-sm last:border-0 hover:bg-secondary cursor-pointer"
                                >
                                    <span>
                                        {a.name} <span className="text-xs text-muted-foreground">({a.species})</span>
                                    </span>
                                    <span className="text-xs text-muted-foreground">{a.client_full_name}</span>
                                </button>
                            ))}
                        </div>
                    ) : null}
                </div>

                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Nom du vaccin *', 'Vaccine name *')}</Label>
                    <Input value={vaccine} onChange={(e) => setVaccine(e.target.value)} list="vaccine-suggestions" />
                    <datalist id="vaccine-suggestions">
                        {COMMON_VACCINES.map((v) => (
                            <option key={v} value={v} />
                        ))}
                    </datalist>
                    <div className="flex flex-wrap gap-1.5">
                        {COMMON_VACCINES.map((v) => (
                            <button
                                key={v}
                                type="button"
                                onClick={() => setVaccine(v)}
                                className={cn(
                                    'rounded-full border px-2.5 py-1 text-xs cursor-pointer',
                                    vaccine === v
                                        ? 'border-primary bg-primary text-primary-foreground'
                                        : 'border-border text-muted-foreground hover:bg-secondary',
                                )}
                            >
                                {v}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="grid gap-1.5">
                    <Label className="text-xs">{t("Date d'administration", 'Date given')}</Label>
                    <Input
                        type="date"
                        value={givenOn}
                        onChange={(e) => {
                            setGivenOn(e.target.value);
                            if (e.target.value) setNextDue(reminderShortcuts(e.target.value)[3]!.value);
                        }}
                    />
                </div>
                <ReminderPicker given={givenOn} value={nextDue} onChange={setNextDue} />

                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Notes', 'Notes')}</Label>
                    <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                    <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                        {t('Annuler', 'Cancel')}
                    </Button>
                    <Button onClick={save} disabled={saving}>
                        {t('Enregistrer', 'Save')}
                    </Button>
                </div>
            </div>
        </FormDrawer>
    );
}
