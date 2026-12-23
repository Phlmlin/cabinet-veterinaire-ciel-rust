import { useEffect, useState, type FormEvent } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { PENDING_LINK_STORAGE_KEY } from '@/lib/pending-link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useI18n } from '@/lib/i18n';
import type { SharedPageProps } from '@/types';

type Props = SharedPageProps & { email?: string };

export default function VerifyEmail() {
    const { t } = useI18n();
    const { url, props } = usePage<Props>();
    const queryEmail = new URLSearchParams(url.split('?')[1] ?? '').get('email') ?? '';
    const [email, setEmail] = useState(props.email || queryEmail || '');
    const [otp, setOtp] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (props.status) toast.success(props.status);
    }, [props.status]);

    const readPendingToken = () => {
        if (typeof window === 'undefined') return null;
        try {
            const raw = localStorage.getItem(PENDING_LINK_STORAGE_KEY);
            return raw ? ((JSON.parse(raw) as { token?: string })?.token ?? null) : null;
        } catch {
            return null;
        }
    };

    const onSubmit = (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        router.post(
            '/verifier-email',
            {
                email: email.trim(),
                code: otp.trim(),
                link_token: readPendingToken(),
            },
            {
                onSuccess: () => {
                    if (typeof window !== 'undefined') localStorage.removeItem(PENDING_LINK_STORAGE_KEY);
                },
                onError: (errs) => {
                    const msg = Object.values(errs)[0];
                    toast.error(msg || t('Code invalide ou expiré.', 'The code is invalid or expired.'));
                },
                onFinish: () => setBusy(false),
            },
        );
    };

    const resend = () => {
        if (!email.trim()) return;
        setBusy(true);
        router.post(
            '/verifier-email/resend',
            { email: email.trim() },
            {
                onFinish: () => setBusy(false),
            },
        );
    };

    return (
        <main className="flex min-h-screen items-center justify-center auth-surface px-4 py-10">
            <Head
                title={t('Vérifiez votre e-mail — Cabinet Vétérinaire CIEL', 'Verify email — Cabinet Vétérinaire CIEL')}
            />
            <div className="w-full max-w-md">
                <Link href="/" className="mb-6 flex items-center justify-center gap-2.5">
                    <BrandLogo size={38} />
                    <span className="text-base font-semibold text-foreground">Cabinet Vétérinaire CIEL</span>
                </Link>
                <Card>
                    <CardHeader>
                        <CardTitle>{t('Vérifiez votre adresse e-mail', 'Verify your email address')}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <form className="grid gap-4" onSubmit={onSubmit}>
                            <div className="grid gap-1.5">
                                <Label htmlFor="address">E-mail</Label>
                                <Input
                                    id="address"
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="code">{t('Code reçu par e-mail', 'Code sent by email')}</Label>
                                <Input
                                    id="code"
                                    autoComplete="one-time-code"
                                    inputMode="numeric"
                                    required
                                    value={otp}
                                    onChange={(e) => setOtp(e.target.value.trim())}
                                />
                            </div>
                            <Button disabled={busy}>{t('Vérifier', 'Verify')}</Button>
                            <Button type="button" variant="outline" disabled={busy || !email} onClick={resend}>
                                {t('Renvoyer le code', 'Resend code')}
                            </Button>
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
