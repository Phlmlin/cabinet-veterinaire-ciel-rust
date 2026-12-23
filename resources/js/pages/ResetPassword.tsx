import { useEffect, useState, type FormEvent } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { useI18n } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { SharedPageProps } from '@/types';

export default function ResetPasswordPage() {
    const { t } = useI18n();
    const { props } = usePage<SharedPageProps>();
    const [email, setEmail] = useState('');
    const [otp, setOtp] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            setEmail(sessionStorage.getItem('clinic-reset-email') || '');
        }
    }, []);

    useEffect(() => {
        if (props.status) toast.info(props.status);
    }, [props.status]);

    const onSubmit = (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        router.post(
            '/reinitialiser-mot-de-passe',
            {
                email: email.trim(),
                code: otp.trim(),
                password,
            },
            {
                onSuccess: () => {
                    if (typeof window !== 'undefined') sessionStorage.removeItem('clinic-reset-email');
                },
                onError: (errs) => {
                    const msg = Object.values(errs)[0];
                    toast.error(
                        msg ||
                            t(
                                'Code invalide ou expiré. Vérifiez le code reçu par e-mail.',
                                'Invalid or expired code. Check your email.',
                            ),
                    );
                },
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <main className="flex min-h-screen items-center justify-center auth-surface px-4 py-10">
            <Head
                title={t('Nouveau mot de passe — Cabinet Vétérinaire CIEL', 'New password — Cabinet Vétérinaire CIEL')}
            />
            <div className="w-full max-w-md">
                <Link href="/" className="mb-6 flex items-center justify-center gap-2.5">
                    <BrandLogo size={38} />
                    <span className="text-base font-semibold text-foreground">Cabinet Vétérinaire CIEL</span>
                </Link>
                <Card>
                    <CardHeader>
                        <CardTitle>{t('Nouveau mot de passe', 'New password')}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <form className="grid gap-4" onSubmit={onSubmit}>
                            <div className="grid gap-1.5">
                                <Label htmlFor="email">E-mail</Label>
                                <Input
                                    id="email"
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="otp">{t('Code reçu par e-mail', 'Code sent by email')}</Label>
                                <Input
                                    id="otp"
                                    autoComplete="one-time-code"
                                    inputMode="numeric"
                                    required
                                    value={otp}
                                    onChange={(e) => setOtp(e.target.value.trim())}
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="newpwd">{t('Nouveau mot de passe', 'New password')}</Label>
                                <Input
                                    id="newpwd"
                                    type="password"
                                    autoComplete="new-password"
                                    minLength={8}
                                    required
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                />
                            </div>
                            <Button disabled={busy}>{t('Enregistrer', 'Save password')}</Button>
                            <Link href="/auth" className="text-center text-xs font-medium text-primary hover:underline">
                                {t('Retour à la connexion', 'Back to sign-in')}
                            </Link>
                        </form>
                    </CardContent>
                </Card>
            </div>
        </main>
    );
}
