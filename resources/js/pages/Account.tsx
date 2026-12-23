import { useEffect, useState, type FormEvent } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import { KeyRound, Save, User } from 'lucide-react';
import { AppShell } from '@/components/app/AppShell';
import { useI18n } from '@/lib/i18n';
import { isValidGabonPhone } from '@/lib/validation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { SharedPageProps } from '@/types';

export default function AccountPage() {
    const { t } = useI18n();
    const { props } = usePage<SharedPageProps>();
    const user = props.auth?.user;
    const profile = props.auth?.profile;
    const isAdmin = props.auth?.isAdmin ?? false;
    const isStaff = props.auth?.isStaff ?? false;

    const [fullName, setFullName] = useState(profile?.full_name ?? '');
    const [phone, setPhone] = useState(profile?.phone ?? '');
    const [savingProfile, setSavingProfile] = useState(false);

    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [savingPassword, setSavingPassword] = useState(false);

    useEffect(() => {
        setFullName(profile?.full_name ?? '');
        setPhone(profile?.phone ?? '');
    }, [profile?.full_name, profile?.phone]);

    const onSaveProfile = (e: FormEvent) => {
        e.preventDefault();
        if (fullName.trim().length < 2) {
            toast.error(
                t('Indiquez votre nom complet (2 caractères minimum).', 'Enter your full name (2 chars minimum).'),
            );
            return;
        }
        if (phone.trim() && !isValidGabonPhone(phone)) {
            toast.error(t('Numéro gabonais invalide.', 'Invalid Gabon phone number.'));
            return;
        }
        setSavingProfile(true);
        router.patch(
            '/compte',
            {
                full_name: fullName.trim(),
                phone: phone.trim() || null,
            },
            {
                preserveScroll: true,
                onError: (errs) => {
                    toast.error(Object.values(errs)[0] || t('Enregistrement impossible.', 'Could not save.'));
                },
                onFinish: () => setSavingProfile(false),
            },
        );
    };

    const onChangePassword = (e: FormEvent) => {
        e.preventDefault();
        if (!currentPassword) {
            toast.error(t('Saisissez votre mot de passe actuel.', 'Enter your current password.'));
            return;
        }
        if (newPassword.length < 8) {
            toast.error(t('8 caractères minimum.', '8 characters minimum.'));
            return;
        }
        if (newPassword !== confirmPassword) {
            toast.error(t('Les mots de passe ne correspondent pas.', 'Passwords do not match.'));
            return;
        }
        setSavingPassword(true);
        router.put(
            '/compte/password',
            {
                current_password: currentPassword,
                password: newPassword,
                password_confirmation: confirmPassword,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setCurrentPassword('');
                    setNewPassword('');
                    setConfirmPassword('');
                },
                onError: (errs) => {
                    toast.error(Object.values(errs)[0] || t('Mot de passe incorrect.', 'Incorrect password.'));
                },
                onFinish: () => setSavingPassword(false),
            },
        );
    };

    const roleLabel = isAdmin
        ? t('Direction clinique', 'Clinic management')
        : isStaff
          ? t('Secrétariat', 'Front desk')
          : t('Client', 'Client');

    return (
        <AppShell
            eyebrow={t('Compte', 'Account')}
            title={t('Mon compte', 'My account')}
            description={t(
                'Gérez vos informations personnelles et votre mot de passe',
                'Manage your personal details and password',
            )}
        >
            <Head title={t('Mon compte — Cabinet Vétérinaire CIEL', 'My account — Cabinet Vétérinaire CIEL')} />
            <div className="mx-auto grid max-w-3xl gap-6">
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <User className="size-4 text-primary" />
                            {t('Informations personnelles', 'Personal information')}
                        </CardTitle>
                        <CardDescription>
                            {t('Rôle :', 'Role:')} <span className="font-medium text-foreground">{roleLabel}</span>
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={onSaveProfile} className="grid gap-4" noValidate>
                            <div className="grid gap-1.5">
                                <Label htmlFor="acc-email">{t('Adresse e-mail', 'Email address')}</Label>
                                <Input
                                    id="acc-email"
                                    type="email"
                                    value={profile?.email ?? user?.email ?? ''}
                                    disabled
                                    className="bg-muted"
                                />
                            </div>

                            <div className="grid gap-1.5">
                                <Label htmlFor="acc-name">{t('Nom complet', 'Full name')}</Label>
                                <Input
                                    id="acc-name"
                                    placeholder={t('Ex. Dr. Loïs Nontse', 'e.g. Dr. Loïs Nontse')}
                                    value={fullName}
                                    onChange={(e) => setFullName(e.target.value)}
                                />
                            </div>

                            <div className="grid gap-1.5">
                                <Label htmlFor="acc-phone">{t('Téléphone (Gabon)', 'Phone (Gabon)')}</Label>
                                <Input
                                    id="acc-phone"
                                    placeholder="+241 07 71 72 909"
                                    className="font-mono tabular-nums"
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                />
                            </div>

                            <div className="flex justify-end">
                                <Button type="submit" disabled={savingProfile} className="gap-1.5">
                                    <Save className="size-4" />
                                    {savingProfile ? t('Enregistrement...', 'Saving...') : t('Enregistrer', 'Save')}
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <KeyRound className="size-4 text-primary" />
                            {t('Sécurité', 'Security')}
                        </CardTitle>
                        <CardDescription>
                            {t('Modifiez votre mot de passe de connexion.', 'Update your sign-in password.')}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={onChangePassword} className="grid gap-4" noValidate>
                            <div className="grid gap-1.5">
                                <Label htmlFor="acc-cur-pw">{t('Mot de passe actuel', 'Current password')}</Label>
                                <Input
                                    id="acc-cur-pw"
                                    type="password"
                                    autoComplete="current-password"
                                    value={currentPassword}
                                    onChange={(e) => setCurrentPassword(e.target.value)}
                                />
                            </div>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="acc-new-pw">{t('Nouveau mot de passe', 'New password')}</Label>
                                    <Input
                                        id="acc-new-pw"
                                        type="password"
                                        autoComplete="new-password"
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                    />
                                </div>

                                <div className="grid gap-1.5">
                                    <Label htmlFor="acc-conf-pw">
                                        {t('Confirmer le mot de passe', 'Confirm password')}
                                    </Label>
                                    <Input
                                        id="acc-conf-pw"
                                        type="password"
                                        autoComplete="new-password"
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="flex justify-end">
                                <Button type="submit" variant="outline" disabled={savingPassword}>
                                    {savingPassword
                                        ? t('Modification...', 'Updating...')
                                        : t('Changer le mot de passe', 'Change password')}
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>
            </div>
        </AppShell>
    );
}
