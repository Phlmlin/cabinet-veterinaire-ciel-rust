import { useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import { Building2, KeyRound, Plus, Shield, Trash2, UserCheck, UserX } from 'lucide-react';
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
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { FormDrawer } from '@/components/app/FormDrawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useI18n } from '@/lib/i18n';
import type { Representation, SharedPageProps } from '@/types';

interface TeamMember {
    id: string;
    full_name: string;
    email: string;
    phone: string | null;
    is_active: boolean;
    roles: string[];
    representation_ids: string[];
}

interface ClientAccount {
    id: string;
    full_name: string;
    email: string;
    phone: string | null;
    email_verified: boolean;
    is_active: boolean;
    linked_clients_count: number;
}

interface TeamProps {
    members: TeamMember[];
    locations: Representation[];
    clientAccounts?: ClientAccount[];
}

export default function Team({ members, locations, clientAccounts = [] }: TeamProps) {
    const { t } = useI18n();
    const { props } = usePage<SharedPageProps>();
    const currentUserId = props.auth?.user?.id;

    function changeRole(memberId: string, role: 'admin' | 'secretaire') {
        router.patch(
            `/equipe/${memberId}/role`,
            { role },
            {
                preserveScroll: true,
                onSuccess: () => toast.success(t('Rôle mis à jour.', 'Role updated.')),
                onError: (errors) => toast.error(Object.values(errors)[0] ?? t('Action refusée.', 'Action rejected.')),
            },
        );
    }

    function toggleStatus(member: TeamMember) {
        router.patch(
            `/equipe/${member.id}/status`,
            { is_active: !member.is_active },
            {
                preserveScroll: true,
                onSuccess: () => toast.success(t('Statut mis à jour.', 'Status updated.')),
                onError: (errors) => toast.error(Object.values(errors)[0] ?? t('Action refusée.', 'Action rejected.')),
            },
        );
    }

    return (
        <AppShell title={t('Équipe & Accès', 'Team & Access')}>
            <Head title={t('Équipe & Accès', 'Team & Access')} />

            <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-muted-foreground">
                        {t(
                            'Gérez les comptes administrateurs et secrétaires. Le dernier administrateur actif ne peut pas être retiré.',
                            'Manage administrator and secretary accounts. The last active administrator is protected.',
                        )}
                    </p>
                    <NewMemberDialog locations={locations} />
                </div>

                <Card>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>{t('Membre', 'Member')}</TableHead>
                                    <TableHead>{t('Contact', 'Contact')}</TableHead>
                                    <TableHead>{t('Rôle', 'Role')}</TableHead>
                                    <TableHead>{t('Cabinets', 'Branches')}</TableHead>
                                    <TableHead>{t('Statut', 'Status')}</TableHead>
                                    <TableHead className="text-right">{t('Actions', 'Actions')}</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {members.map((m) => {
                                    const role = m.roles.includes('admin') ? 'admin' : 'secretaire';
                                    const isSelf = m.id === currentUserId;
                                    return (
                                        <TableRow key={m.id}>
                                            <TableCell>
                                                <div className="flex items-center gap-2">
                                                    <span className="font-medium">{m.full_name}</span>
                                                    {isSelf && (
                                                        <Badge variant="outline" className="text-[10px]">
                                                            {t('Vous', 'You')}
                                                        </Badge>
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-xs text-muted-foreground">
                                                <p>{m.email}</p>
                                                {m.phone && <p>{m.phone}</p>}
                                            </TableCell>
                                            <TableCell>
                                                <Select
                                                    value={role}
                                                    onValueChange={(v) => changeRole(m.id, v as 'admin' | 'secretaire')}
                                                >
                                                    <SelectTrigger className="h-8 w-40 text-xs">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="admin">
                                                            <span className="inline-flex items-center gap-1">
                                                                <Shield className="size-3" />{' '}
                                                                {t('Administrateur', 'Administrator')}
                                                            </span>
                                                        </SelectItem>
                                                        <SelectItem value="secretaire">
                                                            {t('Secrétaire', 'Secretary')}
                                                        </SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </TableCell>
                                            <TableCell>
                                                {role === 'admin' ? (
                                                    <Badge variant="outline" className="gap-1">
                                                        <Building2 className="size-3" />
                                                        {t('Tous les cabinets', 'All branches')}
                                                    </Badge>
                                                ) : (
                                                    <div className="flex flex-wrap gap-1">
                                                        {locations
                                                            .filter((l) => m.representation_ids.includes(l.id))
                                                            .map((l) => (
                                                                <Badge key={l.id} variant="secondary">
                                                                    {l.name}
                                                                </Badge>
                                                            ))}
                                                        {!locations.some((l) =>
                                                            m.representation_ids.includes(l.id),
                                                        ) && (
                                                            <Badge
                                                                variant="outline"
                                                                className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                                                            >
                                                                {t('Aucun cabinet', 'No branch')}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant={m.is_active ? 'default' : 'secondary'}>
                                                    {m.is_active ? t('Actif', 'Active') : t('Désactivé', 'Disabled')}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex justify-end gap-1.5">
                                                    {role === 'secretaire' && locations.length > 0 && (
                                                        <AssignBranchesDialog member={m} locations={locations} />
                                                    )}
                                                    <SetPasswordDialog member={m} />
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => toggleStatus(m)}
                                                        title={
                                                            m.is_active
                                                                ? t('Désactiver', 'Disable')
                                                                : t('Réactiver', 'Enable')
                                                        }
                                                    >
                                                        {m.is_active ? (
                                                            <UserX className="size-3.5" />
                                                        ) : (
                                                            <UserCheck className="size-3.5" />
                                                        )}
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base">
                            {t('Comptes clients inscrits', 'Registered client accounts')} ({clientAccounts.length})
                        </CardTitle>
                        <CardDescription>
                            {t(
                                'Supprimer une fiche client dans Clients conserve le compte de connexion ici. Vous pouvez supprimer un compte inutilisé ou le convertir directement via « Nouveau membre » avec son e-mail.',
                                'Deleting a client record in Clients keeps their login account here. You can delete an unused account or convert it via “New member” using its email.',
                            )}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="p-0">
                        {clientAccounts.length === 0 ? (
                            <p className="px-6 pb-6 text-sm text-muted-foreground">
                                {t('Aucun compte client inscrit.', 'No registered client account.')}
                            </p>
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>{t('Compte', 'Account')}</TableHead>
                                        <TableHead>{t('Contact', 'Contact')}</TableHead>
                                        <TableHead>{t('Dossiers', 'Records')}</TableHead>
                                        <TableHead>{t('Vérification', 'Verification')}</TableHead>
                                        <TableHead className="text-right">{t('Actions', 'Actions')}</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {clientAccounts.map((acc) => (
                                        <TableRow key={acc.id}>
                                            <TableCell className="font-medium">{acc.full_name}</TableCell>
                                            <TableCell className="text-xs text-muted-foreground">
                                                <p>{acc.email}</p>
                                                {acc.phone && <p>{acc.phone}</p>}
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant={acc.linked_clients_count > 0 ? 'secondary' : 'outline'}>
                                                    {acc.linked_clients_count > 0
                                                        ? t(
                                                              `${acc.linked_clients_count} dossier(s)`,
                                                              `${acc.linked_clients_count} record(s)`,
                                                          )
                                                        : t('Aucun dossier', 'No record')}
                                                </Badge>
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant={acc.email_verified ? 'default' : 'secondary'}>
                                                    {acc.email_verified
                                                        ? t('Vérifié', 'Verified')
                                                        : t('En attente OTP', 'Pending OTP')}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <DeleteClientAccountButton account={acc} />
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </CardContent>
                </Card>
            </div>
        </AppShell>
    );
}

function DeleteClientAccountButton({ account }: { account: ClientAccount }) {
    const { t } = useI18n();
    const [deleting, setDeleting] = useState(false);

    function handleDelete() {
        setDeleting(true);
        router.delete(`/equipe/clients/${account.id}`, {
            preserveScroll: true,
            onSuccess: () => toast.success(t('Compte client supprimé.', 'Client account deleted.')),
            onError: (errors) =>
                toast.error(Object.values(errors)[0] ?? t('Suppression impossible.', 'Delete failed.')),
            onFinish: () => setDeleting(false),
        });
    }

    return (
        <AlertDialog>
            <AlertDialogTrigger asChild>
                <Button
                    size="sm"
                    variant="outline"
                    className="text-destructive hover:text-destructive"
                    title={t('Supprimer le compte client', 'Delete client account')}
                >
                    <Trash2 className="size-3.5" />
                </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {t('Supprimer ce compte client ?', 'Delete this client account?')}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {t(
                            `Le compte de connexion de ${account.full_name} (${account.email}) sera définitivement supprimé et cet e-mail pourra être réutilisé.`,
                            `The login account for ${account.full_name} (${account.email}) will be permanently deleted and this email can be reused.`,
                        )}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>{t('Annuler', 'Cancel')}</AlertDialogCancel>
                    <AlertDialogAction
                        onClick={handleDelete}
                        disabled={deleting}
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                        {deleting ? t('Suppression…', 'Deleting…') : t('Supprimer', 'Delete')}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

function NewMemberDialog({ locations }: { locations: Representation[] }) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        full_name: '',
        email: '',
        phone: '',
        password: '',
        role: 'secretaire' as 'admin' | 'secretaire',
        representation_ids: locations.length === 1 ? [locations[0].id] : ([] as string[]),
    });

    function toggleLocation(locationId: string, checked: boolean) {
        setForm((prev) => ({
            ...prev,
            representation_ids: checked
                ? [...prev.representation_ids, locationId]
                : prev.representation_ids.filter((id) => id !== locationId),
        }));
    }

    function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (form.role === 'secretaire' && locations.length > 0 && form.representation_ids.length === 0) {
            toast.error(
                t('Affectez au moins un cabinet à cette secrétaire.', 'Assign at least one branch to this secretary.'),
            );
            return;
        }
        setSaving(true);
        router.post(
            '/equipe',
            {
                full_name: form.full_name.trim(),
                email: form.email.trim(),
                phone: form.phone.trim() || null,
                password: form.password,
                role: form.role,
                representation_ids: form.role === 'secretaire' ? form.representation_ids : [],
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(t('Compte équipe créé.', 'Staff account created.'));
                    setOpen(false);
                    setForm({
                        full_name: '',
                        email: '',
                        phone: '',
                        password: '',
                        role: 'secretaire',
                        representation_ids: locations.length === 1 ? [locations[0].id] : [],
                    });
                },
                onError: (errors) => {
                    toast.error(Object.values(errors)[0] ?? t('Création impossible.', 'Could not create account.'));
                },
                onFinish: () => setSaving(false),
            },
        );
    }

    return (
        <FormDrawer
            open={open}
            onOpenChange={setOpen}
            trigger={
                <Button size="sm" className="gap-1.5">
                    <Plus className="size-4" />
                    {t('Nouveau membre', 'New member')}
                </Button>
            }
            title={t('Ajouter un membre d’équipe', 'Add staff member')}
            description={t(
                'Crée un compte administrateur ou secrétaire (ou convertit un compte client existant portant le même e-mail).',
                'Create an administrator or secretary account (or convert an existing client account with the same email).',
            )}
            sectionTitle={t('Identité et accès', 'Identity and access')}
            sectionIcon={<Shield className="size-4" />}
        >
            <form onSubmit={handleSubmit} className="space-y-3">
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Nom complet *', 'Full name *')}</Label>
                    <Input
                        value={form.full_name}
                        onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                        required
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Email *', 'Email *')}</Label>
                    <Input
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        required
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
                <div className="grid gap-3 sm:grid-cols-2">
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Rôle', 'Role')}</Label>
                        <Select
                            value={form.role}
                            onValueChange={(v) => setForm({ ...form, role: v as 'admin' | 'secretaire' })}
                        >
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="secretaire">{t('Secrétaire', 'Secretary')}</SelectItem>
                                <SelectItem value="admin">{t('Administrateur', 'Administrator')}</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-1.5">
                        <Label className="text-xs">{t('Mot de passe (min 8) *', 'Password (min 8) *')}</Label>
                        <Input
                            type="password"
                            minLength={8}
                            value={form.password}
                            onChange={(e) => setForm({ ...form, password: e.target.value })}
                            required
                        />
                    </div>
                </div>
                {form.role === 'secretaire' && locations.length > 0 && (
                    <div className="grid gap-2">
                        <Label className="text-xs">{t('Cabinets affectés *', 'Assigned branches *')}</Label>
                        <div className="grid gap-2 sm:grid-cols-2">
                            {locations.map((loc) => {
                                const id = `new-member-loc-${loc.id}`;
                                const checked = form.representation_ids.includes(loc.id);
                                return (
                                    <Label
                                        key={loc.id}
                                        htmlFor={id}
                                        className="flex cursor-pointer items-center gap-2.5 rounded-[var(--control-radius)] border border-border bg-card px-3 py-2 text-sm font-normal hover:bg-accent/50"
                                    >
                                        <Checkbox
                                            id={id}
                                            checked={checked}
                                            onCheckedChange={(v) => toggleLocation(loc.id, v === true)}
                                        />
                                        <span>{loc.name}</span>
                                    </Label>
                                );
                            })}
                        </div>
                    </div>
                )}
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                        {t('Annuler', 'Cancel')}
                    </Button>
                    <Button type="submit" disabled={saving}>
                        {saving ? t('Création…', 'Creating…') : t('Créer', 'Create')}
                    </Button>
                </div>
            </form>
        </FormDrawer>
    );
}

function AssignBranchesDialog({ member, locations }: { member: TeamMember; locations: Representation[] }) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);

    function toggle(locationId: string, assigned: boolean) {
        router.put(
            `/representations/${locationId}/personnel/${member.id}`,
            { assigned },
            {
                preserveScroll: true,
                onError: (errors) => toast.error(Object.values(errors)[0] ?? t('Action refusée.', 'Action rejected.')),
            },
        );
    }

    return (
        <FormDrawer
            open={open}
            onOpenChange={setOpen}
            trigger={
                <Button size="sm" variant="outline" title={t('Affecter aux cabinets', 'Assign branches')}>
                    <Building2 className="size-3.5" />
                </Button>
            }
            title={`${t('Cabinets de', 'Branches for')} ${member.full_name}`}
            description={t(
                'Choisissez les cabinets auxquels cette secrétaire a accès.',
                'Choose which branches this secretary can access.',
            )}
            sectionTitle={t('Cabinets affectés', 'Assigned branches')}
            sectionIcon={<Building2 className="size-4" />}
        >
            <div className="space-y-2.5">
                {locations.map((loc) => {
                    const id = `assign-team-${member.id}-${loc.id}`;
                    const checked = member.representation_ids.includes(loc.id);
                    return (
                        <Label
                            key={loc.id}
                            htmlFor={id}
                            className="flex cursor-pointer items-center justify-between gap-3 rounded-[var(--control-radius)] border border-border bg-card px-3.5 py-2.5 text-sm font-normal hover:bg-accent/50"
                        >
                            <div>
                                <p className="font-medium text-foreground">{loc.name}</p>
                                <p className="text-xs text-muted-foreground">
                                    {loc.city} · {loc.province}
                                </p>
                            </div>
                            <Checkbox id={id} checked={checked} onCheckedChange={(v) => toggle(loc.id, v === true)} />
                        </Label>
                    );
                })}
            </div>
        </FormDrawer>
    );
}

function SetPasswordDialog({ member }: { member: TeamMember }) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [password, setPassword] = useState('');

    function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setSaving(true);
        router.put(
            `/equipe/${member.id}/password`,
            { password },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(t('Mot de passe mis à jour.', 'Password updated.'));
                    setOpen(false);
                    setPassword('');
                },
                onError: (errors) => toast.error(Object.values(errors)[0] ?? t('Erreur', 'Error')),
                onFinish: () => setSaving(false),
            },
        );
    }

    return (
        <FormDrawer
            open={open}
            onOpenChange={setOpen}
            trigger={
                <Button size="sm" variant="outline" title={t('Réinitialiser le mot de passe', 'Reset password')}>
                    <KeyRound className="size-3.5" />
                </Button>
            }
            title={`${t('Nouveau mot de passe pour', 'Set password for')} ${member.full_name}`}
            description={t(
                'Définit immédiatement un nouveau mot de passe pour ce membre.',
                'Immediately set a new password for this team member.',
            )}
            sectionTitle={t('Mot de passe', 'Password')}
            sectionIcon={<KeyRound className="size-4" />}
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Mot de passe (8 caractères min.)', 'Password (min 8 chars)')}</Label>
                    <Input
                        type="password"
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                    />
                </div>
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                        {t('Annuler', 'Cancel')}
                    </Button>
                    <Button type="submit" disabled={saving}>
                        {saving ? t('Mise à jour…', 'Updating…') : t('Enregistrer', 'Save')}
                    </Button>
                </div>
            </form>
        </FormDrawer>
    );
}
