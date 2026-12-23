import { useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import { toast } from 'sonner';
import { ArrowLeft, Building2, Download, Plus, Printer, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/app/AppShell';
import { DeleteRecordDialog } from '@/components/app/DeleteRecordDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FormDrawer } from '@/components/app/FormDrawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
    CONTRACT_ACCEPT,
    CONTRACT_TYPES,
    contractMonths,
    contractTypeLabel,
    employeeStatusLabel,
    openContractFile,
    uploadContractFile,
    type EmployeeContract,
    type EmploymentContractType,
} from '@/lib/employees';
import { formatDate, formatXAF, todayISO } from '@/lib/format';
import { apiFetch, extractErrorMessage } from '@/lib/http';
import { useI18n } from '@/lib/i18n';

interface EmployeeDetail {
    id: string;
    matricule: string | null;
    last_name: string;
    first_name: string;
    job_title: string | null;
    phone: string | null;
    email: string | null;
    quartier: string | null;
    address: string | null;
    status: string;
    hired_on: string | null;
    profile_id: string | null;
    notes: string | null;
}

interface LinkedProfile {
    id: string;
    full_name: string;
    role: string;
}

interface EmployeeShowProps {
    employee: EmployeeDetail;
    contracts: EmployeeContract[];
    currentContract: EmployeeContract | null;
    linkedProfile: LinkedProfile | null;
    representationName: string | null;
}

export default function EmployeeShow({
    employee,
    contracts,
    currentContract: activeContract,
    linkedProfile,
    representationName,
}: EmployeeShowProps) {
    const { t } = useI18n();
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        last_name: employee.last_name,
        first_name: employee.first_name,
        job_title: employee.job_title ?? '',
        phone: employee.phone ?? '',
        email: employee.email ?? '',
        quartier: employee.quartier ?? '',
        address: employee.address ?? '',
        status: employee.status as 'en_poste' | 'sorti',
        hired_on: employee.hired_on ?? '',
        notes: employee.notes ?? '',
    });

    async function handleSaveEmployee(e: React.FormEvent) {
        e.preventDefault();
        setSaving(true);
        try {
            const res = await apiFetch(`/employes/${employee.id}`, {
                method: 'PATCH',
                body: JSON.stringify({
                    last_name: form.last_name.trim(),
                    first_name: form.first_name.trim(),
                    job_title: form.job_title.trim() || null,
                    phone: form.phone.trim() || null,
                    email: form.email.trim() || null,
                    quartier: form.quartier.trim() || null,
                    address: form.address.trim() || null,
                    status: form.status,
                    hired_on: form.hired_on || null,
                    profile_id: employee.profile_id,
                    notes: form.notes.trim() || null,
                }),
            });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Mise à jour impossible.', 'Update failed.')));
            toast.success(t('Fiche employé mise à jour.', 'Employee profile updated.'));
            router.reload();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        } finally {
            setSaving(false);
        }
    }

    async function handleDeleteContract(contractId: string) {
        try {
            const res = await apiFetch(`/employes/${employee.id}/contracts/${contractId}`, { method: 'DELETE' });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Suppression impossible.', 'Delete failed.')));
            toast.success(t('Contrat supprimé.', 'Contract deleted.'));
            router.reload();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        }
    }

    return (
        <AppShell title={`${employee.last_name} ${employee.first_name}`}>
            <Head title={`${employee.last_name} ${employee.first_name}`} />

            <div className="space-y-6">
                <div className="no-print flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <Button asChild variant="outline" size="sm" className="gap-1.5">
                            <Link href="/employes">
                                <ArrowLeft className="size-4" />
                                {t('Employés', 'Employees')}
                            </Link>
                        </Button>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="font-display text-2xl font-semibold">
                                    {employee.last_name} {employee.first_name}
                                </h1>
                                {employee.matricule && (
                                    <Badge variant="outline" className="font-mono text-xs">
                                        {employee.matricule}
                                    </Badge>
                                )}
                                <Badge variant={employee.status === 'en_poste' ? 'default' : 'secondary'}>
                                    {employeeStatusLabel(employee.status, t)}
                                </Badge>
                                {representationName && (
                                    <Badge variant="secondary" className="gap-1">
                                        <Building2 className="size-3" />
                                        {representationName}
                                    </Badge>
                                )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                                {employee.job_title ?? t('Poste non précisé', 'Role unspecified')}
                                {linkedProfile
                                    ? ` · ${t('Compte lié :', 'Linked account:')} ${linkedProfile.full_name} (${linkedProfile.role})`
                                    : ''}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button size="sm" variant="outline" onClick={() => window.print()} className="gap-1.5">
                            <Printer className="size-4" />
                            {t('Imprimer', 'Print')}
                        </Button>
                        <DeleteRecordDialog
                            kind="employee"
                            id={employee.id}
                            name={`${employee.last_name} ${employee.first_name}`}
                            onDeleted={() => router.visit('/employes')}
                        />
                    </div>
                </div>

                {activeContract && (
                    <Card className="border-primary/30 bg-primary/5">
                        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                            <div>
                                <p className="text-xs uppercase text-muted-foreground">
                                    {t('Contrat en cours', 'Current contract')}
                                </p>
                                <div className="mt-1 flex items-center gap-2">
                                    <Badge>{contractTypeLabel(activeContract.contract_type, t)}</Badge>
                                    <span className="text-sm font-medium">
                                        {formatDate(activeContract.start_date)} →{' '}
                                        {activeContract.end_date
                                            ? formatDate(activeContract.end_date)
                                            : t('Durée indéterminée', 'Open-ended')}
                                    </span>
                                    {activeContract.is_expiring_soon && (
                                        <Badge variant="destructive">
                                            {t(
                                                `Expire dans ${activeContract.days_until ?? 0} j`,
                                                `Expires in ${activeContract.days_until ?? 0} d`,
                                            )}
                                        </Badge>
                                    )}
                                </div>
                            </div>
                            <p className="text-xl font-semibold tabular-nums">{formatXAF(activeContract.salary_xaf)}</p>
                        </CardContent>
                    </Card>
                )}

                <div className="grid gap-6 lg:grid-cols-2">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">
                                {t('Informations personnelles', 'Personal details')}
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleSaveEmployee} className="grid gap-3 sm:grid-cols-2">
                                <div className="grid gap-1.5">
                                    <Label className="text-xs">{t('Nom *', 'Last name *')}</Label>
                                    <Input
                                        value={form.last_name}
                                        onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                                        required
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label className="text-xs">{t('Prénom *', 'First name *')}</Label>
                                    <Input
                                        value={form.first_name}
                                        onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                                        required
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label className="text-xs">{t('Poste', 'Job title')}</Label>
                                    <Input
                                        value={form.job_title}
                                        onChange={(e) => setForm({ ...form, job_title: e.target.value })}
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label className="text-xs">{t('Statut', 'Status')}</Label>
                                    <Select
                                        value={form.status}
                                        onValueChange={(v) => setForm({ ...form, status: v as 'en_poste' | 'sorti' })}
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="en_poste">{t('En poste', 'Active')}</SelectItem>
                                            <SelectItem value="sorti">{t('Sorti', 'Left')}</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-1.5">
                                    <Label className="text-xs">{t('Téléphone', 'Phone')}</Label>
                                    <Input
                                        value={form.phone}
                                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label className="text-xs">{t('Email', 'Email')}</Label>
                                    <Input
                                        type="email"
                                        value={form.email}
                                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label className="text-xs">{t('Quartier', 'District')}</Label>
                                    <Input
                                        value={form.quartier}
                                        onChange={(e) => setForm({ ...form, quartier: e.target.value })}
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label className="text-xs">{t('Date d’embauche', 'Hire date')}</Label>
                                    <Input
                                        type="date"
                                        value={form.hired_on}
                                        onChange={(e) => setForm({ ...form, hired_on: e.target.value })}
                                    />
                                </div>
                                <div className="grid gap-1.5 sm:col-span-2">
                                    <Label className="text-xs">{t('Adresse', 'Address')}</Label>
                                    <Input
                                        value={form.address}
                                        onChange={(e) => setForm({ ...form, address: e.target.value })}
                                    />
                                </div>
                                <div className="grid gap-1.5 sm:col-span-2">
                                    <Label className="text-xs">{t('Notes', 'Notes')}</Label>
                                    <Textarea
                                        rows={2}
                                        value={form.notes}
                                        onChange={(e) => setForm({ ...form, notes: e.target.value })}
                                    />
                                </div>
                                <div className="no-print flex justify-end sm:col-span-2">
                                    <Button type="submit" disabled={saving}>
                                        {saving ? t('Enregistrement…', 'Saving…') : t('Enregistrer', 'Save')}
                                    </Button>
                                </div>
                            </form>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <CardTitle className="text-base">
                                {t('Historique des contrats', 'Contracts history')}
                            </CardTitle>
                            <div className="no-print">
                                <NewContractDialog employeeId={employee.id} />
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            {contracts.length === 0 ? (
                                <p className="py-6 text-center text-sm text-muted-foreground">
                                    {t('Aucun contrat enregistré.', 'No contracts recorded.')}
                                </p>
                            ) : (
                                contracts.map((c) => {
                                    const months = contractMonths(c.start_date, c.end_date);
                                    return (
                                        <div key={c.id} className="space-y-2 rounded-lg border p-3">
                                            <div className="flex items-start justify-between gap-2">
                                                <div>
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <Badge variant="outline">
                                                            {contractTypeLabel(c.contract_type, t)}
                                                        </Badge>
                                                        {c.is_expired && (
                                                            <Badge variant="secondary">{t('Expiré', 'Expired')}</Badge>
                                                        )}
                                                        {c.is_expiring_soon && (
                                                            <Badge variant="destructive">
                                                                {t('Bientôt échu', 'Expiring soon')}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <p className="mt-1 text-xs text-muted-foreground">
                                                        {formatDate(c.start_date)} →{' '}
                                                        {c.end_date
                                                            ? formatDate(c.end_date)
                                                            : t('Indéterminé', 'Open-ended')}
                                                        {months !== null ? ` (${months} ${t('mois', 'mo.')})` : ''}
                                                    </p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-sm font-semibold tabular-nums">
                                                        {formatXAF(c.salary_xaf)}
                                                    </p>
                                                    <div className="no-print mt-1 flex justify-end gap-1">
                                                        {c.file_path && (
                                                            <Button
                                                                size="sm"
                                                                variant="ghost"
                                                                onClick={() => void openContractFile(c.file_path!)}
                                                                title={t('Télécharger le contrat', 'Download contract')}
                                                            >
                                                                <Download className="size-3.5" />
                                                            </Button>
                                                        )}
                                                        <Button
                                                            size="sm"
                                                            variant="ghost"
                                                            onClick={() => void handleDeleteContract(c.id)}
                                                            title={t('Supprimer', 'Delete')}
                                                        >
                                                            <Trash2 className="size-3.5 text-destructive" />
                                                        </Button>
                                                    </div>
                                                </div>
                                            </div>
                                            {c.notes && <p className="text-xs text-muted-foreground">{c.notes}</p>}
                                        </div>
                                    );
                                })
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </AppShell>
    );
}

function NewContractDialog({ employeeId }: { employeeId: string }) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [file, setFile] = useState<File | null>(null);
    const [form, setForm] = useState({
        contract_type: 'cdd' as EmploymentContractType,
        start_date: todayISO(),
        end_date: '',
        salary_xaf: '0',
        notes: '',
    });

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setSaving(true);
        try {
            let filePath: string | null = null;
            if (file) {
                filePath = await uploadContractFile(employeeId, crypto.randomUUID(), file);
            }
            const res = await apiFetch(`/employes/${employeeId}/contracts`, {
                method: 'POST',
                body: JSON.stringify({
                    contract_type: form.contract_type,
                    start_date: form.start_date,
                    end_date: form.end_date || null,
                    salary_xaf: Math.max(0, Math.round(Number(form.salary_xaf) || 0)),
                    file_path: filePath,
                    notes: form.notes.trim() || null,
                }),
            });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Enregistrement impossible.', 'Save failed.')));
            toast.success(t('Contrat ajouté.', 'Contract added.'));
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
                    {t('Nouveau contrat', 'New contract')}
                </Button>
            }
            title={t('Ajouter un contrat', 'Add a contract')}
            description={t(
                'Enregistre un contrat CDI/CDD/Stage avec pièce justificative.',
                'Record an employment contract and attachment.',
            )}
            sectionTitle={t('Nouveau contrat', 'New contract')}
        >
            <form onSubmit={handleSubmit} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Type', 'Type')}</Label>
                        <Select
                            value={form.contract_type}
                            onValueChange={(v) => setForm({ ...form, contract_type: v as EmploymentContractType })}
                        >
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {CONTRACT_TYPES.map((ct) => (
                                    <SelectItem key={ct} value={ct}>
                                        {contractTypeLabel(ct, t)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Salaire (XAF)', 'Salary (XAF)')}</Label>
                        <Input
                            type="number"
                            min={0}
                            value={form.salary_xaf}
                            onChange={(e) => setForm({ ...form, salary_xaf: e.target.value })}
                            required
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Début *', 'Start *')}</Label>
                        <Input
                            type="date"
                            value={form.start_date}
                            onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                            required
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Fin', 'End')}</Label>
                        <Input
                            type="date"
                            value={form.end_date}
                            onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                        />
                    </div>
                </div>
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Document (PDF, JPG, PNG)', 'Document (PDF, JPG, PNG)')}</Label>
                    <Input
                        type="file"
                        accept={CONTRACT_ACCEPT}
                        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    />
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
