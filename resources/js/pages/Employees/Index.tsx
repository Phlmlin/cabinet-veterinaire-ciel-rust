import { useMemo, useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import { toast } from 'sonner';
import { BadgeCheck, Building2, Plus, Search, Users } from 'lucide-react';
import { AppShell } from '@/components/app/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormDrawer, FormDrawerSection } from '@/components/app/FormDrawer';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import {
    CONTRACT_ACCEPT,
    CONTRACT_TYPES,
    contractTypeLabel,
    currentContract,
    daysUntil,
    employeeStatusLabel,
    isExpired,
    isExpiringSoon,
    uploadContractFile,
    type EmployeeContract,
    type EmploymentContractType,
} from '@/lib/employees';
import { formatDate, formatXAF, todayISO } from '@/lib/format';
import { apiFetch, extractErrorMessage } from '@/lib/http';
import { useI18n } from '@/lib/i18n';

interface EmployeeRow {
    id: string;
    matricule: string | null;
    last_name: string;
    first_name: string;
    job_title: string | null;
    phone: string | null;
    email: string | null;
    status: string;
    hired_on: string | null;
    representation_id?: string;
    representation_name?: string | null;
    contracts?: EmployeeContract[];
    employee_contracts?: EmployeeContract[];
    current_contract?: EmployeeContract | null;
}

interface EmployeesIndexProps {
    employees: EmployeeRow[];
}

export default function EmployeesIndex({ employees }: EmployeesIndexProps) {
    const { t } = useI18n();
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState<'en_poste' | 'sorti' | 'tous'>('en_poste');

    const rows = useMemo(() => {
        const q = search.trim().toLowerCase();
        return employees
            .filter((e) => (status === 'tous' ? true : e.status === status))
            .filter((e) =>
                q === ''
                    ? true
                    : [e.last_name, e.first_name, e.job_title, e.phone, e.matricule]
                          .filter(Boolean)
                          .some((v) => String(v).toLowerCase().includes(q)),
            );
    }, [employees, search, status]);

    const counts = useMemo(
        () => ({
            en_poste: employees.filter((e) => e.status === 'en_poste').length,
            sorti: employees.filter((e) => e.status === 'sorti').length,
            tous: employees.length,
        }),
        [employees],
    );

    return (
        <AppShell
            eyebrow={t('Administration', 'Administration')}
            title={t('Employés', 'Employees')}
            description={t(
                'Effectifs, contrats de travail et échéances RH',
                'Staff roster, contracts and HR deadlines',
            )}
            actions={<NewEmployeeDialog />}
        >
            <Head title={t('Employés', 'Employees')} />

            <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                    {(
                        [
                            ['en_poste', t('En poste', 'Active'), counts.en_poste],
                            ['sorti', t('Sortis', 'Left'), counts.sorti],
                            ['tous', t('Tous', 'All'), counts.tous],
                        ] as const
                    ).map(([key, label, count]) => {
                        const active = status === key;
                        return (
                            <button
                                key={key}
                                type="button"
                                onClick={() => setStatus(key)}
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

                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative min-w-64 flex-1 max-w-md">
                        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder={t('Nom, poste, matricule, téléphone…', 'Name, role, ID, phone…')}
                            className="pl-9"
                        />
                    </div>
                </div>

                {rows.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-[var(--panel-radius)] border border-dashed py-12 text-center">
                        <Users className="mb-2 size-8 text-muted-foreground" />
                        <p className="text-sm text-muted-foreground">
                            {t('Aucun employé trouvé.', 'No employees found.')}
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto rounded-[var(--panel-radius)] border border-border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>{t('Employé', 'Employee')}</TableHead>
                                    <TableHead>{t('Poste', 'Role')}</TableHead>
                                    <TableHead>{t('Cabinet', 'Branch')}</TableHead>
                                    <TableHead>{t('Statut', 'Status')}</TableHead>
                                    <TableHead>{t('Contrat en cours', 'Current contract')}</TableHead>
                                    <TableHead className="text-right">{t('Salaire', 'Salary')}</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {rows.map((emp) => {
                                    const list = emp.contracts ?? emp.employee_contracts ?? [];
                                    const cur = emp.current_contract ?? currentContract(list);
                                    const days = cur?.end_date ? daysUntil(cur.end_date) : null;
                                    const expSoon = cur
                                        ? (cur.is_expiring_soon ?? isExpiringSoon(cur.end_date))
                                        : false;
                                    const exp = cur ? (cur.is_expired ?? isExpired(cur.end_date)) : false;

                                    return (
                                        <TableRow
                                            key={emp.id}
                                            className="cursor-pointer hover:bg-accent/40"
                                            onClick={() => router.visit(`/employes/${emp.id}`)}
                                        >
                                            <TableCell>
                                                <div className="flex items-center gap-2">
                                                    <Link
                                                        href={`/employes/${emp.id}`}
                                                        className="font-medium hover:underline"
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        {emp.last_name} {emp.first_name}
                                                    </Link>
                                                    {emp.matricule && (
                                                        <Badge variant="outline" className="font-mono text-[10px]">
                                                            {emp.matricule}
                                                        </Badge>
                                                    )}
                                                </div>
                                                {emp.phone && (
                                                    <p className="text-xs text-muted-foreground">{emp.phone}</p>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-sm">{emp.job_title ?? '—'}</TableCell>
                                            <TableCell>
                                                {emp.representation_name ? (
                                                    <Badge variant="secondary" className="gap-1">
                                                        <Building2 className="size-3" />
                                                        {emp.representation_name}
                                                    </Badge>
                                                ) : (
                                                    <span className="text-xs text-muted-foreground">—</span>
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant={emp.status === 'en_poste' ? 'default' : 'secondary'}>
                                                    {employeeStatusLabel(emp.status, t)}
                                                </Badge>
                                            </TableCell>
                                            <TableCell>
                                                {cur ? (
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <Badge variant="outline" className="gap-1">
                                                            <BadgeCheck className="size-3" />
                                                            {contractTypeLabel(cur.contract_type, t)}
                                                        </Badge>
                                                        {cur.end_date && (
                                                            <span
                                                                className={`text-xs ${
                                                                    exp
                                                                        ? 'font-semibold text-destructive'
                                                                        : expSoon
                                                                          ? 'font-semibold text-warning'
                                                                          : 'text-muted-foreground'
                                                                }`}
                                                            >
                                                                {t('Fin', 'Ends')} {formatDate(cur.end_date)}
                                                                {days !== null && days >= 0 ? ` (${days}j)` : ''}
                                                            </span>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="text-xs text-muted-foreground">
                                                        {t('Aucun contrat', 'No contract')}
                                                    </span>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-right text-sm font-medium tabular-nums">
                                                {cur ? formatXAF(cur.salary_xaf) : '—'}
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </div>
                )}
            </div>
        </AppShell>
    );
}

function NewEmployeeDialog() {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [file, setFile] = useState<File | null>(null);
    const [form, setForm] = useState({
        last_name: '',
        first_name: '',
        job_title: '',
        phone: '',
        email: '',
        quartier: '',
        address: '',
        hired_on: todayISO(),
        notes: '',
        contract_type: 'cdi' as EmploymentContractType,
        start_date: todayISO(),
        end_date: '',
        salary_xaf: '0',
    });

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!form.last_name.trim() || !form.first_name.trim()) {
            toast.error(t('Nom et prénom obligatoires.', 'Last and first name are required.'));
            return;
        }
        setSaving(true);
        try {
            const empRes = await apiFetch('/employes', {
                method: 'POST',
                body: JSON.stringify({
                    last_name: form.last_name.trim(),
                    first_name: form.first_name.trim(),
                    job_title: form.job_title.trim() || null,
                    phone: form.phone.trim() || null,
                    email: form.email.trim() || null,
                    quartier: form.quartier.trim() || null,
                    address: form.address.trim() || null,
                    status: 'en_poste',
                    hired_on: form.hired_on || null,
                    notes: form.notes.trim() || null,
                }),
            });
            if (!empRes.ok)
                throw new Error(await extractErrorMessage(empRes, t('Création impossible.', 'Creation failed.')));
            const empData = (await empRes.json()) as { id: string };

            let filePath: string | null = null;
            if (file) {
                const tempId = crypto.randomUUID();
                filePath = await uploadContractFile(empData.id, tempId, file);
            }

            const contractRes = await apiFetch(`/employes/${empData.id}/contracts`, {
                method: 'POST',
                body: JSON.stringify({
                    contract_type: form.contract_type,
                    start_date: form.start_date,
                    end_date: form.end_date || null,
                    salary_xaf: Math.max(0, Math.round(Number(form.salary_xaf) || 0)),
                    file_path: filePath,
                }),
            });
            if (!contractRes.ok) {
                throw new Error(
                    await extractErrorMessage(
                        contractRes,
                        t('Contrat impossible à créer.', 'Contract creation failed.'),
                    ),
                );
            }

            toast.success(t('Employé enregistré.', 'Employee saved.'));
            setOpen(false);
            router.visit(`/employes/${empData.id}`);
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
                    {t('Nouvel employé', 'New employee')}
                </Button>
            }
            title={t('Nouvel employé & contrat initial', 'New employee & initial contract')}
            description={t(
                'Crée la fiche RH avec son contrat initial et sa pièce jointe.',
                'Create HR profile with initial contract and file.',
            )}
            size="lg"
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                <FormDrawerSection
                    title={t('Identité & coordonnées', 'Identity & contact')}
                    icon={<Users className="size-4" />}
                >
                    <div className="grid gap-3 sm:grid-cols-2">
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
                            <Label className="text-xs">{t('Téléphone', 'Phone')}</Label>
                            <Input
                                value={form.phone}
                                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                                placeholder="+241..."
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
                            <Label className="text-xs">{t('Adresse', 'Address')}</Label>
                            <Input
                                value={form.address}
                                onChange={(e) => setForm({ ...form, address: e.target.value })}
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
                    </div>
                </FormDrawerSection>

                <FormDrawerSection
                    title={t('Contrat initial & document', 'Initial contract & document')}
                    icon={<BadgeCheck className="size-4" />}
                >
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div className="grid gap-1.5">
                            <Label className="text-xs">{t('Type de contrat', 'Contract type')}</Label>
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
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <Label className="text-xs">{t('Date de début *', 'Start date *')}</Label>
                            <Input
                                type="date"
                                value={form.start_date}
                                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                                required
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <Label className="text-xs">{t('Date de fin', 'End date')}</Label>
                            <Input
                                type="date"
                                value={form.end_date}
                                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-1.5 sm:col-span-2">
                            <Label className="text-xs">
                                {t('Pièce jointe contrat (PDF, JPG, PNG)', 'Contract attachment')}
                            </Label>
                            <Input
                                type="file"
                                accept={CONTRACT_ACCEPT}
                                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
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
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                            {t('Annuler', 'Cancel')}
                        </Button>
                        <Button type="submit" disabled={saving}>
                            {saving ? t('Enregistrement…', 'Saving…') : t('Enregistrer l’employé', 'Save employee')}
                        </Button>
                    </div>
                </FormDrawerSection>
            </form>
        </FormDrawer>
    );
}
