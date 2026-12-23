import { useMemo, useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import { toast } from 'sonner';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
    AlertTriangle,
    ArrowLeft,
    CheckCircle2,
    FileText,
    Pencil,
    Plus,
    Printer,
    Receipt,
    Stethoscope,
    Syringe,
    X,
} from 'lucide-react';
import { AppShell } from '@/components/app/AppShell';
import { DeleteRecordDialog } from '@/components/app/DeleteRecordDialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { FormDrawer } from '@/components/app/FormDrawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { formatDate, formatXAF, todayISO } from '@/lib/format';
import { apiFetch, extractErrorMessage } from '@/lib/http';
import { useI18n } from '@/lib/i18n';
import { statusLabel } from '@/lib/status';
import { COMMON_VACCINES, URGENCY_DOT, vaccineUrgency } from '@/lib/vaccines';
import type { SharedPageProps } from '@/types';
import { usePage } from '@inertiajs/react';

interface AnimalDetail {
    id: string;
    record_no: string | null;
    client_id: string;
    name: string;
    species: string;
    breed: string | null;
    sex: string | null;
    birth_date: string | null;
    origin: string | null;
    diet: string | null;
    weight_kg: number | string | null;
    allergies: string | null;
}

interface OwnerSummary {
    id: string;
    full_name: string;
    phone: string;
    email: string | null;
}

interface ConsultationRow {
    id: string;
    animal_id: string;
    client_id: string;
    appointment_id: string | null;
    consult_date: string;
    weight_kg: number | string | null;
    temperature_c: number | string | null;
    diet: string | null;
    diagnosis: string | null;
    treatment: string | null;
    client_summary: string | null;
    internal_note: string | null;
    created_at: string;
}

interface VaccinationRow {
    id: string;
    animal_id: string;
    vaccine: string;
    given_on: string;
    next_due: string | null;
    notes: string | null;
    consultation_id: string | null;
}

interface PrescriptionItemRow {
    id: string;
    product_id: string | null;
    medication: string;
    dosage: string | null;
    duration: string | null;
    quantity: number | string;
    notes: string | null;
}

interface PrescriptionRow {
    id: string;
    animal_id: string;
    consultation_id: string | null;
    content: string;
    validated: boolean;
    prescribed_on: string;
    items: PrescriptionItemRow[];
}

interface InvoiceRow {
    id: string;
    number: string;
    kind: string;
    status: string;
    issue_date: string;
    total_xaf: number;
}

interface StockProduct {
    id: string;
    name: string;
    sale_price_xaf: number;
    quantity: number | string;
    unit: string | null;
}

interface AnimalShowProps {
    animal: AnimalDetail;
    owner: OwnerSummary;
    consultations: ConsultationRow[];
    vaccinations: VaccinationRow[];
    prescriptions: PrescriptionRow[];
    invoices: InvoiceRow[];
    products?: StockProduct[];
}

export default function AnimalShow({
    animal,
    owner,
    consultations,
    vaccinations,
    prescriptions,
    invoices,
    products = [],
}: AnimalShowProps) {
    const { t } = useI18n();
    const { props } = usePage<SharedPageProps>();
    const [tab, setTab] = useState('consultations');
    const [printingPrescription, setPrintingPrescription] = useState<PrescriptionRow | null>(null);

    const vitalsData = useMemo(() => {
        return [...consultations]
            .sort((a, b) => a.consult_date.localeCompare(b.consult_date))
            .map((c) => ({
                date: formatDate(c.consult_date),
                weight: c.weight_kg != null ? Number(c.weight_kg) : null,
                temp: c.temperature_c != null ? Number(c.temperature_c) : null,
            }))
            .filter((p) => p.weight !== null || p.temp !== null);
    }, [consultations]);

    async function validatePrescription(id: string) {
        try {
            const res = await apiFetch(`/prescriptions/${id}/validate`, { method: 'PATCH' });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Validation impossible.', 'Could not validate.')));
            toast.success(t('Ordonnance validée.', 'Prescription validated.'));
            router.reload();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        }
    }

    function printPrescription(rx: PrescriptionRow) {
        setPrintingPrescription(rx);
        window.setTimeout(() => {
            window.print();
        }, 60);
    }

    return (
        <AppShell title={animal.name}>
            <Head title={animal.name} />

            {/* Print sheet for selected prescription */}
            {printingPrescription && (
                <div className="print-sheet hidden space-y-6 p-6 text-black print:block">
                    <div className="flex items-start justify-between border-b pb-4">
                        <div>
                            <h1 className="text-xl font-bold">
                                {props.clinic?.clinic_name ?? 'Cabinet Vétérinaire CIEL'}
                            </h1>
                            {props.clinic?.clinic_address && <p className="text-xs">{props.clinic.clinic_address}</p>}
                            {props.clinic?.clinic_phone && <p className="text-xs">{props.clinic.clinic_phone}</p>}
                        </div>
                        <div className="text-right text-xs">
                            <p className="font-semibold uppercase">
                                {t('Ordonnance vétérinaire', 'Veterinary prescription')}
                            </p>
                            <p>{formatDate(printingPrescription.prescribed_on)}</p>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                            <p className="text-xs uppercase text-gray-500">{t('Patient', 'Patient')}</p>
                            <p className="font-semibold">
                                {animal.name} ({animal.species}
                                {animal.breed ? ` · ${animal.breed}` : ''})
                            </p>
                            {animal.weight_kg != null && <p className="text-xs">{animal.weight_kg} kg</p>}
                        </div>
                        <div>
                            <p className="text-xs uppercase text-gray-500">{t('Propriétaire', 'Owner')}</p>
                            <p className="font-semibold">{owner.full_name}</p>
                            <p className="text-xs">{owner.phone}</p>
                        </div>
                    </div>
                    {printingPrescription.items.length > 0 && (
                        <div className="space-y-2 border-t pt-4">
                            {printingPrescription.items.map((item) => (
                                <div key={item.id} className="border-b border-dashed pb-2 text-sm">
                                    <div className="flex justify-between font-medium">
                                        <span>{item.medication}</span>
                                        <span>× {item.quantity}</span>
                                    </div>
                                    <p className="text-xs text-gray-600">
                                        {[item.dosage, item.duration, item.notes].filter(Boolean).join(' · ')}
                                    </p>
                                </div>
                            ))}
                        </div>
                    )}
                    {printingPrescription.content && (
                        <div className="whitespace-pre-wrap text-sm">{printingPrescription.content}</div>
                    )}
                    <div className="pt-8 text-right text-xs">{t('Signature & cachet', 'Signature & stamp')}</div>
                </div>
            )}

            <div className="no-print space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <Button asChild variant="outline" size="sm" className="gap-1.5">
                            <Link href="/animaux">
                                <ArrowLeft className="size-4" />
                                {t('Animaux', 'Animals')}
                            </Link>
                        </Button>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="font-display text-2xl font-semibold">{animal.name}</h1>
                                {animal.record_no && (
                                    <Badge variant="outline" className="font-mono text-xs">
                                        {animal.record_no}
                                    </Badge>
                                )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                                {animal.species}
                                {animal.breed ? ` · ${animal.breed}` : ''}
                                {animal.sex ? ` · ${animal.sex}` : ''}
                                {animal.birth_date
                                    ? ` · ${t('Né(e) le', 'Born')} ${formatDate(animal.birth_date)}`
                                    : ''}
                                {animal.weight_kg != null ? ` · ${animal.weight_kg} kg` : ''}
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <EditAnimalDialog animal={animal} />
                        <DeleteRecordDialog
                            kind="animal"
                            id={animal.id}
                            name={animal.name}
                            onDeleted={() => router.visit('/animaux')}
                        />
                    </div>
                </div>

                {animal.allergies && (
                    <Alert variant="destructive">
                        <AlertTriangle className="size-4" />
                        <AlertTitle>{t('Allergies signalées', 'Known allergies')}</AlertTitle>
                        <AlertDescription>{animal.allergies}</AlertDescription>
                    </Alert>
                )}

                <div className="grid gap-4 lg:grid-cols-3">
                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm">{t('Propriétaire & Profil', 'Owner & Profile')}</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2 text-sm">
                            <div>
                                <p className="text-xs text-muted-foreground">{t('Propriétaire', 'Owner')}</p>
                                <Link
                                    href={`/clients/${owner.id}`}
                                    className="font-medium text-primary hover:underline"
                                >
                                    {owner.full_name}
                                </Link>
                                <p className="text-xs text-muted-foreground">{owner.phone}</p>
                            </div>
                            {animal.origin && (
                                <div>
                                    <p className="text-xs text-muted-foreground">{t('Origine', 'Origin')}</p>
                                    <p>{animal.origin}</p>
                                </div>
                            )}
                            {animal.diet && (
                                <div>
                                    <p className="text-xs text-muted-foreground">{t('Régime alimentaire', 'Diet')}</p>
                                    <p>{animal.diet}</p>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card className="lg:col-span-2">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm">
                                {t('Constantes cliniques (Poids & T°)', 'Clinical vitals (Weight & Temp)')}
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            {vitalsData.length < 2 ? (
                                <p className="py-8 text-center text-xs text-muted-foreground">
                                    {t(
                                        'Enregistrez au moins deux consultations avec poids ou température pour tracer la courbe.',
                                        'Record at least two consultations with weight or temperature to view trends.',
                                    )}
                                </p>
                            ) : (
                                <div className="h-44 w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <LineChart data={vitalsData}>
                                            <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                                            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                                            <YAxis yAxisId="w" tick={{ fontSize: 11 }} width={35} />
                                            <YAxis
                                                yAxisId="t"
                                                orientation="right"
                                                tick={{ fontSize: 11 }}
                                                width={35}
                                                domain={[35, 42]}
                                            />
                                            <Tooltip />
                                            <Line
                                                yAxisId="w"
                                                type="monotone"
                                                dataKey="weight"
                                                name={t('Poids (kg)', 'Weight (kg)')}
                                                stroke="#0f766e"
                                                strokeWidth={2}
                                                connectNulls
                                            />
                                            <Line
                                                yAxisId="t"
                                                type="monotone"
                                                dataKey="temp"
                                                name={t('Temp (°C)', 'Temp (°C)')}
                                                stroke="#d97706"
                                                strokeWidth={2}
                                                connectNulls
                                            />
                                        </LineChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                <Tabs value={tab} onValueChange={setTab}>
                    <TabsList className="flex flex-wrap">
                        <TabsTrigger value="consultations" className="gap-1.5">
                            <Stethoscope className="size-3.5" />
                            {t('Consultations', 'Consultations')} ({consultations.length})
                        </TabsTrigger>
                        <TabsTrigger value="vaccins" className="gap-1.5">
                            <Syringe className="size-3.5" />
                            {t('Vaccins', 'Vaccines')} ({vaccinations.length})
                        </TabsTrigger>
                        <TabsTrigger value="ordonnances" className="gap-1.5">
                            <FileText className="size-3.5" />
                            {t('Ordonnances', 'Prescriptions')} ({prescriptions.length})
                        </TabsTrigger>
                        <TabsTrigger value="factures" className="gap-1.5">
                            <Receipt className="size-3.5" />
                            {t('Factures', 'Invoices')} ({invoices.length})
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="consultations" className="space-y-4 pt-3">
                        <div className="flex justify-end">
                            <ConsultationDialog animal={animal} />
                        </div>
                        {consultations.length === 0 ? (
                            <p className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
                                {t('Aucune consultation enregistrée.', 'No consultations recorded.')}
                            </p>
                        ) : (
                            <div className="space-y-3">
                                {consultations.map((c) => (
                                    <Card key={c.id}>
                                        <CardContent className="space-y-3 pt-4">
                                            <div className="flex flex-wrap items-start justify-between gap-2">
                                                <div>
                                                    <p className="text-sm font-semibold">
                                                        {formatDate(c.consult_date)}
                                                    </p>
                                                    <div className="mt-1 flex flex-wrap gap-1.5">
                                                        {c.weight_kg != null && (
                                                            <Badge variant="outline" className="text-xs tabular-nums">
                                                                {c.weight_kg} kg
                                                            </Badge>
                                                        )}
                                                        {c.temperature_c != null && (
                                                            <Badge variant="outline" className="text-xs tabular-nums">
                                                                {c.temperature_c} °C
                                                            </Badge>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="flex flex-wrap gap-2">
                                                    <ConsultationDialog animal={animal} existing={c} />
                                                    <BillConsultationDialog
                                                        animal={animal}
                                                        owner={owner}
                                                        consultation={c}
                                                        products={products}
                                                    />
                                                </div>
                                            </div>
                                            {c.diagnosis && (
                                                <div>
                                                    <p className="text-xs font-medium text-muted-foreground">
                                                        {t('Diagnostic', 'Diagnosis')}
                                                    </p>
                                                    <p className="text-sm whitespace-pre-wrap">{c.diagnosis}</p>
                                                </div>
                                            )}
                                            {c.treatment && (
                                                <div>
                                                    <p className="text-xs font-medium text-muted-foreground">
                                                        {t('Traitement', 'Treatment')}
                                                    </p>
                                                    <p className="text-sm whitespace-pre-wrap">{c.treatment}</p>
                                                </div>
                                            )}
                                            {c.client_summary && (
                                                <div className="rounded-md bg-muted/50 p-2.5">
                                                    <p className="text-xs font-medium text-muted-foreground">
                                                        {t('Compte-rendu client', 'Client summary')}
                                                    </p>
                                                    <p className="text-sm whitespace-pre-wrap">{c.client_summary}</p>
                                                </div>
                                            )}
                                            {c.internal_note && (
                                                <p className="text-xs text-muted-foreground italic">
                                                    {t('Note interne :', 'Internal note:')} {c.internal_note}
                                                </p>
                                            )}
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        )}
                    </TabsContent>

                    <TabsContent value="vaccins" className="space-y-4 pt-3">
                        <div className="flex justify-end">
                            <AddVaccinationDialog animalId={animal.id} consultations={consultations} />
                        </div>
                        {vaccinations.length === 0 ? (
                            <p className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
                                {t('Aucun vaccin enregistré.', 'No vaccinations recorded.')}
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {vaccinations.map((v) => {
                                    const urg = v.next_due ? vaccineUrgency(v.next_due) : null;
                                    return (
                                        <div
                                            key={v.id}
                                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-3"
                                        >
                                            <div className="flex items-center gap-2.5">
                                                {urg && (
                                                    <span className={`size-2.5 rounded-full ${URGENCY_DOT[urg]}`} />
                                                )}
                                                <div>
                                                    <p className="text-sm font-medium">{v.vaccine}</p>
                                                    {v.notes && (
                                                        <p className="text-xs text-muted-foreground">{v.notes}</p>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="text-right text-xs">
                                                <p>
                                                    {t('Injecté le', 'Given')} {formatDate(v.given_on)}
                                                </p>
                                                <p className="text-muted-foreground">
                                                    {v.next_due
                                                        ? `${t('Rappel :', 'Next due:')} ${formatDate(v.next_due)}`
                                                        : t('Sans rappel', 'No booster')}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </TabsContent>

                    <TabsContent value="ordonnances" className="space-y-4 pt-3">
                        <div className="flex justify-end">
                            <NewPrescriptionDialog
                                animalId={animal.id}
                                consultations={consultations}
                                products={products}
                            />
                        </div>
                        {prescriptions.length === 0 ? (
                            <p className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
                                {t('Aucune ordonnance enregistrée.', 'No prescriptions recorded.')}
                            </p>
                        ) : (
                            <div className="space-y-3">
                                {prescriptions.map((rx) => (
                                    <Card key={rx.id}>
                                        <CardContent className="space-y-3 pt-4">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex items-center gap-2">
                                                    <p className="text-sm font-semibold">
                                                        {formatDate(rx.prescribed_on)}
                                                    </p>
                                                    <Badge variant={rx.validated ? 'default' : 'secondary'}>
                                                        {rx.validated
                                                            ? t('Validée', 'Validated')
                                                            : t('Brouillon', 'Draft')}
                                                    </Badge>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    {!rx.validated && (
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() => void validatePrescription(rx.id)}
                                                            className="gap-1"
                                                        >
                                                            <CheckCircle2 className="size-3.5" />
                                                            {t('Valider', 'Validate')}
                                                        </Button>
                                                    )}
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => printPrescription(rx)}
                                                        className="gap-1"
                                                    >
                                                        <Printer className="size-3.5" />
                                                        {t('Imprimer', 'Print')}
                                                    </Button>
                                                </div>
                                            </div>
                                            {rx.items.length > 0 && (
                                                <ul className="space-y-1.5 text-sm">
                                                    {rx.items.map((item) => (
                                                        <li key={item.id} className="rounded-md bg-muted/40 px-3 py-2">
                                                            <span className="font-medium">{item.medication}</span>
                                                            <span className="text-muted-foreground">
                                                                {' '}
                                                                × {item.quantity}
                                                            </span>
                                                            {(item.dosage || item.duration || item.notes) && (
                                                                <p className="text-xs text-muted-foreground">
                                                                    {[item.dosage, item.duration, item.notes]
                                                                        .filter(Boolean)
                                                                        .join(' · ')}
                                                                </p>
                                                            )}
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                            {rx.content && <p className="text-sm whitespace-pre-wrap">{rx.content}</p>}
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        )}
                    </TabsContent>

                    <TabsContent value="factures" className="pt-3">
                        {invoices.length === 0 ? (
                            <p className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
                                {t('Aucune facture liée à cet animal.', 'No invoices linked to this animal.')}
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {invoices.map((inv) => (
                                    <Link
                                        key={inv.id}
                                        href={`/factures/${inv.id}`}
                                        className="flex items-center justify-between rounded-lg border px-4 py-3 transition-colors hover:bg-accent/40"
                                    >
                                        <div>
                                            <p className="font-mono text-sm font-medium">{inv.number}</p>
                                            <p className="text-xs text-muted-foreground">
                                                {statusLabel(inv.kind, t)} · {formatDate(inv.issue_date)}
                                            </p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-sm font-semibold tabular-nums">
                                                {formatXAF(inv.total_xaf)}
                                            </p>
                                            <Badge variant="outline" className="text-[11px]">
                                                {statusLabel(inv.status, t)}
                                            </Badge>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </TabsContent>
                </Tabs>
            </div>
        </AppShell>
    );
}

function EditAnimalDialog({ animal }: { animal: AnimalDetail }) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        name: animal.name,
        species: animal.species,
        breed: animal.breed ?? '',
        sex: animal.sex ?? '',
        birth_date: animal.birth_date ?? '',
        origin: animal.origin ?? '',
        diet: animal.diet ?? '',
        weight_kg: animal.weight_kg != null ? String(animal.weight_kg) : '',
        allergies: animal.allergies ?? '',
    });

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setSaving(true);
        try {
            const res = await apiFetch(`/animaux/${animal.id}`, {
                method: 'PATCH',
                body: JSON.stringify({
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
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Mise à jour impossible.', 'Update failed.')));
            toast.success(t('Fiche animal mise à jour.', 'Animal updated.'));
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
                <Button size="sm" variant="outline" className="gap-1.5">
                    <Pencil className="size-3.5" />
                    {t('Modifier', 'Edit')}
                </Button>
            }
            title={t('Modifier la fiche animal', 'Edit animal profile')}
            description={t(
                'Met à jour les données cliniques et d’identification du patient.',
                'Update patient profile and clinical details.',
            )}
            sectionTitle={t('Signalement patient', 'Patient profile')}
            sectionIcon={<Pencil className="size-4" />}
        >
            <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Nom *', 'Name *')}</Label>
                    <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                </div>
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Espèce *', 'Species *')}</Label>
                    <Input
                        value={form.species}
                        onChange={(e) => setForm({ ...form, species: e.target.value })}
                        required
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Race', 'Breed')}</Label>
                    <Input value={form.breed} onChange={(e) => setForm({ ...form, breed: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Sexe', 'Sex')}</Label>
                    <Input value={form.sex} onChange={(e) => setForm({ ...form, sex: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Date de naissance', 'Birth date')}</Label>
                    <Input
                        type="date"
                        value={form.birth_date}
                        onChange={(e) => setForm({ ...form, birth_date: e.target.value })}
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Poids (kg)', 'Weight (kg)')}</Label>
                    <Input
                        type="number"
                        step="0.1"
                        value={form.weight_kg}
                        onChange={(e) => setForm({ ...form, weight_kg: e.target.value })}
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Origine', 'Origin')}</Label>
                    <Input value={form.origin} onChange={(e) => setForm({ ...form, origin: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Régime', 'Diet')}</Label>
                    <Input value={form.diet} onChange={(e) => setForm({ ...form, diet: e.target.value })} />
                </div>
                <div className="grid gap-1.5 sm:col-span-2">
                    <Label className="text-xs">{t('Allergies', 'Allergies')}</Label>
                    <Input value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })} />
                </div>
                <div className="flex justify-end gap-2 sm:col-span-2">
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

function ConsultationDialog({ animal, existing }: { animal: AnimalDetail; existing?: ConsultationRow }) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        consult_date: existing ? existing.consult_date.slice(0, 10) : todayISO(),
        weight_kg: existing?.weight_kg != null ? String(existing.weight_kg) : '',
        temperature_c: existing?.temperature_c != null ? String(existing.temperature_c) : '',
        diet: existing?.diet ?? animal.diet ?? '',
        diagnosis: existing?.diagnosis ?? '',
        treatment: existing?.treatment ?? '',
        client_summary: existing?.client_summary ?? '',
        internal_note: existing?.internal_note ?? '',
    });

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setSaving(true);
        try {
            const url = existing ? `/consultations/${existing.id}` : `/animaux/${animal.id}/consultations`;
            const method = existing ? 'PATCH' : 'POST';
            const res = await apiFetch(url, {
                method,
                body: JSON.stringify({
                    consult_date: form.consult_date || null,
                    weight_kg: form.weight_kg.trim() || null,
                    temperature_c: form.temperature_c.trim() || null,
                    diet: form.diet.trim() || null,
                    diagnosis: form.diagnosis.trim() || null,
                    treatment: form.treatment.trim() || null,
                    client_summary: form.client_summary.trim() || null,
                    internal_note: form.internal_note.trim() || null,
                }),
            });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Enregistrement impossible.', 'Save failed.')));
            toast.success(
                existing
                    ? t('Consultation modifiée.', 'Consultation updated.')
                    : t('Consultation enregistrée.', 'Consultation saved.'),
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
                    <Button size="sm" variant="outline" className="gap-1">
                        <Pencil className="size-3.5" />
                        {t('Modifier', 'Edit')}
                    </Button>
                ) : (
                    <Button size="sm" className="gap-1.5">
                        <Plus className="size-4" />
                        {t('Nouvelle consultation', 'New consultation')}
                    </Button>
                )
            }
            title={
                existing
                    ? t('Modifier la consultation', 'Edit consultation')
                    : t('Nouvelle consultation', 'New consultation')
            }
            description={t(
                'Enregistre les constantes, le diagnostic et les recommandations.',
                'Record vitals, diagnosis and treatment plan.',
            )}
            sectionTitle={t('Compte-rendu clinique', 'Clinical notes')}
            sectionIcon={<Stethoscope className="size-4" />}
            size="lg"
        >
            <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-3">
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Date', 'Date')}</Label>
                    <Input
                        type="date"
                        value={form.consult_date}
                        onChange={(e) => setForm({ ...form, consult_date: e.target.value })}
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Poids (kg)', 'Weight (kg)')}</Label>
                    <Input
                        type="number"
                        step="0.1"
                        value={form.weight_kg}
                        onChange={(e) => setForm({ ...form, weight_kg: e.target.value })}
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Température (°C)', 'Temperature (°C)')}</Label>
                    <Input
                        type="number"
                        step="0.1"
                        value={form.temperature_c}
                        onChange={(e) => setForm({ ...form, temperature_c: e.target.value })}
                    />
                </div>
                <div className="grid gap-1.5 sm:col-span-3">
                    <Label className="text-xs">{t('Régime / Alimentation', 'Diet')}</Label>
                    <Input value={form.diet} onChange={(e) => setForm({ ...form, diet: e.target.value })} />
                </div>
                <div className="grid gap-1.5 sm:col-span-3">
                    <Label className="text-xs">{t('Diagnostic', 'Diagnosis')}</Label>
                    <Textarea
                        rows={2}
                        value={form.diagnosis}
                        onChange={(e) => setForm({ ...form, diagnosis: e.target.value })}
                    />
                </div>
                <div className="grid gap-1.5 sm:col-span-3">
                    <Label className="text-xs">{t('Traitement & soins', 'Treatment & care')}</Label>
                    <Textarea
                        rows={2}
                        value={form.treatment}
                        onChange={(e) => setForm({ ...form, treatment: e.target.value })}
                    />
                </div>
                <div className="grid gap-1.5 sm:col-span-3">
                    <Label className="text-xs">
                        {t('Compte-rendu visible par le client', 'Client-visible summary')}
                    </Label>
                    <Textarea
                        rows={2}
                        value={form.client_summary}
                        onChange={(e) => setForm({ ...form, client_summary: e.target.value })}
                    />
                </div>
                <div className="grid gap-1.5 sm:col-span-3">
                    <Label className="text-xs">{t('Note interne', 'Internal note')}</Label>
                    <Input
                        value={form.internal_note}
                        onChange={(e) => setForm({ ...form, internal_note: e.target.value })}
                    />
                </div>
                <div className="flex justify-end gap-2 sm:col-span-3">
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

function BillConsultationDialog({
    animal,
    owner,
    consultation,
    products,
}: {
    animal: AnimalDetail;
    owner: OwnerSummary;
    consultation: ConsultationRow;
    products: StockProduct[];
}) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [lines, setLines] = useState<
        Array<{ label: string; quantity: string; unit_price_xaf: string; product_id: string }>
    >([{ label: `Consultation — ${animal.name}`, quantity: '1', unit_price_xaf: '15000', product_id: '' }]);
    const [paymentAmount, setPaymentAmount] = useState('0');
    const [notes, setNotes] = useState('');

    const total = lines.reduce(
        (sum, l) => sum + Math.round((Number(l.quantity) || 0) * (Number(l.unit_price_xaf) || 0)),
        0,
    );

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        const validItems = lines
            .filter((l) => l.label.trim() && Number(l.unit_price_xaf) >= 0)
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
                    kind: 'facture',
                    client_id: owner.id,
                    animal_id: animal.id,
                    consultation_id: consultation.id,
                    notes: notes.trim() || null,
                    payment_amount: Math.max(0, Math.round(Number(paymentAmount) || 0)),
                    items: validItems,
                }),
            });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Création impossible.', 'Could not create invoice.')));
            const data = (await res.json()) as { id?: string };
            toast.success(t('Facture créée.', 'Invoice created.'));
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
                <Button size="sm" variant="outline" className="gap-1">
                    <Receipt className="size-3.5" />
                    {t('Facturer', 'Bill')}
                </Button>
            }
            title={t('Facturer la consultation', 'Bill consultation')}
            description={t(
                'Génère une facture liée au patient et à cette consultation.',
                'Generate an invoice linked to this consultation.',
            )}
            sectionTitle={t('Lignes de facturation', 'Invoice lines')}
            sectionIcon={<Receipt className="size-4" />}
            size="lg"
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                    {lines.map((line, i) => (
                        <div key={i} className="grid gap-2 sm:grid-cols-12">
                            <Input
                                className="sm:col-span-6"
                                placeholder={t('Prestation ou produit', 'Service or product')}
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
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                                setLines([...lines, { label: '', quantity: '1', unit_price_xaf: '0', product_id: '' }])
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

                <div className="grid gap-3 sm:grid-cols-2">
                    <div className="grid gap-1.5">
                        <Label className="text-xs">
                            {t('Encaissement immédiat (FCFA)', 'Immediate payment (XAF)')}
                        </Label>
                        <Input type="number" value={paymentAmount} onChange={(e) => setPaymentAmount(e.target.value)} />
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Note facture', 'Invoice note')}</Label>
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
                            {saving ? t('Création…', 'Creating…') : t('Créer la facture', 'Create invoice')}
                        </Button>
                    </div>
                </div>
            </form>
        </FormDrawer>
    );
}

function AddVaccinationDialog({ animalId, consultations }: { animalId: string; consultations: ConsultationRow[] }) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        vaccine: 'Rage',
        given_on: todayISO(),
        next_due: '',
        notes: '',
        consultation_id: consultations[0]?.id ?? '',
    });

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!form.vaccine.trim()) return;
        setSaving(true);
        try {
            const res = await apiFetch('/vaccins', {
                method: 'POST',
                body: JSON.stringify({
                    animal_id: animalId,
                    vaccine: form.vaccine.trim(),
                    given_on: form.given_on || null,
                    next_due: form.next_due || null,
                    notes: form.notes.trim() || null,
                    consultation_id: form.consultation_id || null,
                }),
            });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Enregistrement impossible.', 'Save failed.')));
            toast.success(t('Vaccination enregistrée.', 'Vaccination saved.'));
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
                    {t('Enregistrer un vaccin', 'Record vaccination')}
                </Button>
            }
            title={t('Enregistrer un vaccin', 'Record vaccination')}
            description={t(
                'Ajoute une injection et programme la date du prochain rappel.',
                'Record a vaccine dose and schedule booster due date.',
            )}
            sectionTitle={t('Détails de vaccination', 'Vaccination details')}
            sectionIcon={<Syringe className="size-4" />}
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Vaccin *', 'Vaccine *')}</Label>
                    <Input
                        list="common-vaccines-list"
                        value={form.vaccine}
                        onChange={(e) => setForm({ ...form, vaccine: e.target.value })}
                        required
                    />
                    <datalist id="common-vaccines-list">
                        {COMMON_VACCINES.map((v) => (
                            <option key={v} value={v} />
                        ))}
                    </datalist>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Date d’injection', 'Given on')}</Label>
                        <Input
                            type="date"
                            value={form.given_on}
                            onChange={(e) => setForm({ ...form, given_on: e.target.value })}
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Prochain rappel', 'Next due')}</Label>
                        <Input
                            type="date"
                            value={form.next_due}
                            onChange={(e) => setForm({ ...form, next_due: e.target.value })}
                        />
                    </div>
                </div>
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Notes', 'Notes')}</Label>
                    <Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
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

function NewPrescriptionDialog({
    animalId,
    consultations,
    products,
}: {
    animalId: string;
    consultations: ConsultationRow[];
    products: StockProduct[];
}) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [prescribedOn, setPrescribedOn] = useState(todayISO());
    const [consultationId, setConsultationId] = useState(consultations[0]?.id ?? '');
    const [content, setContent] = useState('');
    const [validated, setValidated] = useState(false);
    const [items, setItems] = useState<
        Array<{
            product_id: string;
            medication: string;
            dosage: string;
            duration: string;
            quantity: string;
            notes: string;
        }>
    >([{ product_id: '', medication: '', dosage: '', duration: '', quantity: '1', notes: '' }]);

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        const validItems = items
            .filter((i) => i.medication.trim())
            .map((i) => ({
                product_id: i.product_id || null,
                medication: i.medication.trim(),
                dosage: i.dosage.trim() || null,
                duration: i.duration.trim() || null,
                quantity: Number(i.quantity) || 1,
                notes: i.notes.trim() || null,
            }));

        if (!content.trim() && validItems.length === 0) {
            toast.error(t('Ajoutez au moins un médicament ou un texte.', 'Add at least one medication or text.'));
            return;
        }

        setSaving(true);
        try {
            const res = await apiFetch(`/animaux/${animalId}/prescriptions`, {
                method: 'POST',
                body: JSON.stringify({
                    consultation_id: consultationId || null,
                    prescribed_on: prescribedOn || null,
                    content: content.trim() || null,
                    validated,
                    items: validItems,
                }),
            });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Enregistrement impossible.', 'Save failed.')));
            toast.success(t('Ordonnance enregistrée.', 'Prescription saved.'));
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
                    {t('Nouvelle ordonnance', 'New prescription')}
                </Button>
            }
            title={t('Nouvelle ordonnance', 'New prescription')}
            description={t(
                'Rédige une prescription structurée imprimable pour le propriétaire.',
                'Create a printable prescription for the owner.',
            )}
            sectionTitle={t('Prescription médicamenteuse', 'Prescription items')}
            sectionIcon={<FileText className="size-4" />}
            size="lg"
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Date', 'Date')}</Label>
                        <Input type="date" value={prescribedOn} onChange={(e) => setPrescribedOn(e.target.value)} />
                    </div>
                    {consultations.length > 0 && (
                        <div className="grid gap-1.5">
                            <Label className="text-xs">{t('Consultation liée', 'Linked consultation')}</Label>
                            <Select
                                value={consultationId || '__none'}
                                onValueChange={(v) => setConsultationId(v === '__none' ? '' : v)}
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="__none">{t('Aucune', 'None')}</SelectItem>
                                    {consultations.map((c) => (
                                        <SelectItem key={c.id} value={c.id}>
                                            {formatDate(c.consult_date)}{' '}
                                            {c.diagnosis ? `— ${c.diagnosis.slice(0, 32)}` : ''}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                </div>

                <div className="space-y-2">
                    <Label className="text-xs">{t('Médicaments / Produits', 'Medications / Products')}</Label>
                    {items.map((item, i) => (
                        <div key={i} className="grid gap-2 rounded-md border p-2 sm:grid-cols-12">
                            <Input
                                className="sm:col-span-5"
                                placeholder={t('Médicament', 'Medication')}
                                value={item.medication}
                                onChange={(e) => {
                                    const next = [...items];
                                    next[i] = { ...item, medication: e.target.value };
                                    setItems(next);
                                }}
                            />
                            <Input
                                className="sm:col-span-3"
                                placeholder={t('Posologie', 'Dosage')}
                                value={item.dosage}
                                onChange={(e) => {
                                    const next = [...items];
                                    next[i] = { ...item, dosage: e.target.value };
                                    setItems(next);
                                }}
                            />
                            <Input
                                className="sm:col-span-2"
                                placeholder={t('Durée', 'Duration')}
                                value={item.duration}
                                onChange={(e) => {
                                    const next = [...items];
                                    next[i] = { ...item, duration: e.target.value };
                                    setItems(next);
                                }}
                            />
                            <Input
                                type="number"
                                step="0.5"
                                className="sm:col-span-1"
                                value={item.quantity}
                                onChange={(e) => {
                                    const next = [...items];
                                    next[i] = { ...item, quantity: e.target.value };
                                    setItems(next);
                                }}
                            />
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-8 shrink-0"
                                aria-label={t('Supprimer le médicament', 'Remove medication')}
                                onClick={() => setItems(items.filter((_, idx) => idx !== i))}
                                disabled={items.length === 1}
                            >
                                <X className="size-4" />
                            </Button>
                        </div>
                    ))}
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                                setItems([
                                    ...items,
                                    {
                                        product_id: '',
                                        medication: '',
                                        dosage: '',
                                        duration: '',
                                        quantity: '1',
                                        notes: '',
                                    },
                                ])
                            }
                        >
                            <Plus className="size-4" />
                            {t('Ajouter un médicament', 'Add medication')}
                        </Button>
                        {products.length > 0 && (
                            <Select
                                value=""
                                onValueChange={(pid) => {
                                    const p = products.find((x) => x.id === pid);
                                    if (!p) return;
                                    setItems([
                                        ...items,
                                        {
                                            product_id: p.id,
                                            medication: p.name,
                                            dosage: '',
                                            duration: '',
                                            quantity: '1',
                                            notes: '',
                                        },
                                    ]);
                                }}
                            >
                                <SelectTrigger className="w-56">
                                    <SelectValue placeholder={t('Choisir au stock…', 'Pick from stock…')} />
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
                    <Label className="text-xs">{t('Recommandations libres', 'Additional notes / text')}</Label>
                    <Textarea rows={3} value={content} onChange={(e) => setContent(e.target.value)} />
                </div>

                <Label className="flex cursor-pointer items-center gap-2 text-sm font-normal">
                    <Checkbox checked={validated} onCheckedChange={(v) => setValidated(v === true)} />
                    {t('Valider immédiatement l’ordonnance', 'Validate prescription immediately')}
                </Label>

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
