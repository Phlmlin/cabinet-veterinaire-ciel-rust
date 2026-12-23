import { useState } from 'react';
import { Head, router } from '@inertiajs/react';
import { toast } from 'sonner';
import { AlertTriangle, RotateCcw, Save, Trash2, Upload } from 'lucide-react';
import { AppShell } from '@/components/app/AppShell';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { apiFetch, extractErrorMessage } from '@/lib/http';
import { useI18n } from '@/lib/i18n';
import type { ClinicInfo } from '@/types';

interface SettingsProps {
    settings: ClinicInfo;
    defaults: Record<string, string>;
    meta: {
        demo_data_cleared: boolean;
        cash_last_reset_at: string | null;
    };
}

export default function Settings({ settings, meta }: SettingsProps) {
    const { t } = useI18n();
    const [saving, setSaving] = useState(false);
    const [uploadingLogo, setUploadingLogo] = useState(false);
    const [form, setForm] = useState<ClinicInfo>({ ...settings });

    const [demoDialogOpen, setDemoDialogOpen] = useState(false);
    const [clearingDemo, setClearingDemo] = useState(false);

    const [resetDialogOpen, setResetDialogOpen] = useState(false);
    const [resetReason, setResetReason] = useState('');
    const [resetConfirm, setResetConfirm] = useState('');
    const [resettingAll, setResettingAll] = useState(false);

    async function handleSave(e: React.FormEvent) {
        e.preventDefault();
        setSaving(true);
        try {
            const res = await apiFetch('/parametres', {
                method: 'PATCH',
                body: JSON.stringify(form),
            });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Enregistrement impossible.', 'Save failed.')));
            toast.success(t('Paramètres du cabinet enregistrés.', 'Clinic settings saved.'));
            router.reload();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        } finally {
            setSaving(false);
        }
    }

    async function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 300 * 1024) {
            toast.error(t('Logo trop lourd (300 Ko max).', 'Logo exceeds 300 KB limit.'));
            return;
        }
        setUploadingLogo(true);
        try {
            const res = await apiFetch('/parametres/logo', {
                method: 'PUT',
                headers: { 'Content-Type': file.type },
                body: file,
            });
            if (!res.ok) throw new Error(await extractErrorMessage(res, t('Upload impossible.', 'Upload failed.')));
            const data = (await res.json()) as { clinic_logo_url?: string };
            if (data.clinic_logo_url) {
                setForm((prev) => ({ ...prev, clinic_logo_url: data.clinic_logo_url! }));
            }
            toast.success(t('Logo mis à jour.', 'Logo updated.'));
            router.reload();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        } finally {
            setUploadingLogo(false);
        }
    }

    async function handlePurgeDemo() {
        setClearingDemo(true);
        try {
            const res = await apiFetch('/parametres/reset-demo', {
                method: 'POST',
                body: JSON.stringify({ reason: 'Nettoyage des données de démonstration' }),
            });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Opération impossible.', 'Operation failed.')));
            toast.success(t('Données de démonstration supprimées.', 'Demo data cleared.'));
            setDemoDialogOpen(false);
            router.reload();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        } finally {
            setClearingDemo(false);
        }
    }

    async function handleResetAll() {
        setResettingAll(true);
        try {
            const res = await apiFetch('/parametres/reset-all', {
                method: 'POST',
                body: JSON.stringify({ reason: resetReason.trim(), confirm: resetConfirm.trim() }),
            });
            if (!res.ok)
                throw new Error(await extractErrorMessage(res, t('Réinitialisation impossible.', 'Reset failed.')));
            toast.success(t('Base métier réinitialisée.', 'Clinic data reset.'));
            setResetDialogOpen(false);
            setResetReason('');
            setResetConfirm('');
            router.reload();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('Erreur', 'Error'));
        } finally {
            setResettingAll(false);
        }
    }

    const resetValid = resetReason.trim().length >= 2 && resetConfirm.trim().toUpperCase() === 'REINITIALISER';

    return (
        <AppShell title={t('Paramètres du cabinet', 'Clinic settings')}>
            <Head title={t('Paramètres du cabinet', 'Clinic settings')} />

            <div className="mx-auto max-w-4xl space-y-6">
                <Card>
                    <CardHeader>
                        <CardTitle>{t('Identité & Coordonnées', 'Clinic identity & contact')}</CardTitle>
                        <CardDescription>
                            {t(
                                'Ces informations apparaissent sur le site public, les factures, les proformas et les ordonnances.',
                                'Displayed on the public website, invoices, proformas, and prescriptions.',
                            )}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <div className="flex flex-wrap items-center gap-4 rounded-lg border p-4">
                            {form.clinic_logo_url ? (
                                <img
                                    src={form.clinic_logo_url}
                                    alt={form.clinic_name}
                                    className="size-16 rounded-lg border object-contain p-1"
                                />
                            ) : (
                                <div className="flex size-16 items-center justify-center rounded-lg border bg-muted text-xs text-muted-foreground">
                                    Logo
                                </div>
                            )}
                            <div className="space-y-1">
                                <Label htmlFor="logo-upload" className="text-xs font-medium">
                                    {t(
                                        'Logo du cabinet (PNG, JPG, WebP, SVG · 300 Ko max)',
                                        'Clinic logo (300 KB max)',
                                    )}
                                </Label>
                                <div className="flex items-center gap-2">
                                    <Input
                                        id="logo-upload"
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                        onChange={handleLogoChange}
                                        disabled={uploadingLogo}
                                        className="max-w-xs"
                                    />
                                    {uploadingLogo && <Upload className="size-4 animate-pulse text-primary" />}
                                </div>
                            </div>
                        </div>

                        <form onSubmit={handleSave} className="grid gap-4 sm:grid-cols-2">
                            <div className="grid gap-1.5">
                                <Label className="text-xs">{t('Nom du cabinet', 'Clinic name')}</Label>
                                <Input
                                    value={form.clinic_name}
                                    onChange={(e) => setForm({ ...form, clinic_name: e.target.value })}
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label className="text-xs">{t('Vétérinaire responsable', 'Lead veterinarian')}</Label>
                                <Input
                                    value={form.clinic_vet}
                                    onChange={(e) => setForm({ ...form, clinic_vet: e.target.value })}
                                />
                            </div>
                            <div className="grid gap-1.5 sm:col-span-2">
                                <Label className="text-xs">{t('Adresse', 'Address')}</Label>
                                <Input
                                    value={form.clinic_address}
                                    onChange={(e) => setForm({ ...form, clinic_address: e.target.value })}
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label className="text-xs">{t('Repère d’accès', 'Landmark')}</Label>
                                <Input
                                    value={form.clinic_landmark}
                                    onChange={(e) => setForm({ ...form, clinic_landmark: e.target.value })}
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label className="text-xs">{t('Ville', 'City')}</Label>
                                <Input
                                    value={form.clinic_city}
                                    onChange={(e) => setForm({ ...form, clinic_city: e.target.value })}
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label className="text-xs">{t('Téléphone principal', 'Primary phone')}</Label>
                                <Input
                                    value={form.clinic_phone}
                                    onChange={(e) => setForm({ ...form, clinic_phone: e.target.value })}
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label className="text-xs">{t('Téléphone secondaire', 'Secondary phone')}</Label>
                                <Input
                                    value={form.clinic_phone2}
                                    onChange={(e) => setForm({ ...form, clinic_phone2: e.target.value })}
                                />
                            </div>
                            <div className="grid gap-1.5 sm:col-span-2">
                                <Label className="text-xs">{t('Email de contact', 'Contact email')}</Label>
                                <Input
                                    type="email"
                                    value={form.clinic_email}
                                    onChange={(e) => setForm({ ...form, clinic_email: e.target.value })}
                                />
                            </div>
                            <div className="grid gap-1.5 sm:col-span-2">
                                <Label className="text-xs">{t('Devise / Slogan', 'Tagline')}</Label>
                                <Textarea
                                    rows={2}
                                    value={form.clinic_tagline}
                                    onChange={(e) => setForm({ ...form, clinic_tagline: e.target.value })}
                                />
                            </div>
                            <div className="flex justify-end sm:col-span-2">
                                <Button type="submit" disabled={saving} className="gap-1.5">
                                    <Save className="size-4" />
                                    {saving
                                        ? t('Enregistrement…', 'Saving…')
                                        : t('Enregistrer les paramètres', 'Save settings')}
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>

                <Card className="border-destructive/40">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-destructive">
                            <AlertTriangle className="size-5" />
                            {t('Zone sensible — Réinitialisation', 'Danger zone — Data reset')}
                        </CardTitle>
                        <CardDescription>
                            {t(
                                'Opérations réservées aux administrateurs pour nettoyer le jeu de démonstration ou repartir à zéro.',
                                'Administrator-only operations to clear demo records or reset clinical/financial records.',
                            )}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {meta.demo_data_cleared && (
                            <Alert>
                                <AlertTitle>
                                    {t('Données de démonstration déjà nettoyées', 'Demo data already cleared')}
                                </AlertTitle>
                                <AlertDescription>
                                    {t(
                                        'Le jeu de démonstration initial a été purgé.',
                                        'The initial demo seed has been cleared.',
                                    )}
                                </AlertDescription>
                            </Alert>
                        )}
                        <div className="flex flex-wrap gap-3">
                            <Button variant="outline" onClick={() => setDemoDialogOpen(true)} className="gap-1.5">
                                <Trash2 className="size-4" />
                                {t('Purger les données de démo', 'Purge demo data')}
                            </Button>
                            <Button variant="destructive" onClick={() => setResetDialogOpen(true)} className="gap-1.5">
                                <RotateCcw className="size-4" />
                                {t('Réinitialiser toutes les données métier', 'Reset all clinic data')}
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            </div>

            <AlertDialog open={demoDialogOpen} onOpenChange={setDemoDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {t('Purger les données de démonstration ?', 'Purge demo data?')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {t(
                                'Supprime les enregistrements de démonstration initiaux tout en conservant votre configuration et les comptes.',
                                'Removes initial demo seed records while keeping clinic configuration and staff accounts.',
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{t('Annuler', 'Cancel')}</AlertDialogCancel>
                        <AlertDialogAction onClick={() => void handlePurgeDemo()} disabled={clearingDemo}>
                            {clearingDemo ? t('Nettoyage…', 'Clearing…') : t('Confirmer', 'Confirm')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {t('Réinitialiser toute la base métier ?', 'Reset all clinic data?')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {t(
                                'Supprime définitivement clients, animaux, rendez-vous, consultations, factures, caisse, stock et achats. Les paramètres et les comptes restent intacts.',
                                'Permanently deletes clients, animals, appointments, consultations, invoices, cash entries, inventory, and purchases. Settings and accounts remain intact.',
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <div className="space-y-3">
                        <div className="grid gap-1.5">
                            <Label className="text-xs">{t('Motif (obligatoire)', 'Reason (required)')}</Label>
                            <Textarea rows={2} value={resetReason} onChange={(e) => setResetReason(e.target.value)} />
                        </div>
                        <div className="grid gap-1.5">
                            <Label className="text-xs">
                                {t('Saisissez REINITIALISER pour confirmer', 'Type REINITIALISER to confirm')}
                            </Label>
                            <Input value={resetConfirm} onChange={(e) => setResetConfirm(e.target.value)} />
                        </div>
                    </div>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{t('Annuler', 'Cancel')}</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={!resetValid || resettingAll}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            onClick={(e) => {
                                e.preventDefault();
                                void handleResetAll();
                            }}
                        >
                            {resettingAll ? t('Réinitialisation…', 'Resetting…') : t('Réinitialiser', 'Reset all')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AppShell>
    );
}
