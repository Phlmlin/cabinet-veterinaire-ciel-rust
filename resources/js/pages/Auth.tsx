import { useEffect, useState, type FormEvent } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import { Eye, EyeOff } from 'lucide-react';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { PENDING_LINK_STORAGE_KEY } from '@/lib/pending-link';
import { useI18n } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import type { SharedPageProps } from '@/types';

function PasswordInput({
    id,
    value,
    onChange,
    minLength,
    label,
}: {
    id: string;
    value: string;
    onChange: (v: string) => void;
    minLength?: number;
    label: { show: string; hide: string };
}) {
    const [show, setShow] = useState(false);
    return (
        <div className="relative">
            <Input
                id={id}
                type={show ? 'text' : 'password'}
                required
                minLength={minLength}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="pr-10"
            />
            <button
                type="button"
                onClick={() => setShow((s) => !s)}
                aria-label={show ? label.hide : label.show}
                title={show ? label.hide : label.show}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
            >
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
        </div>
    );
}

function readPendingLinkToken(): string | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = localStorage.getItem(PENDING_LINK_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as { token?: string } | null;
        return parsed?.token ?? null;
    } catch {
        return null;
    }
}

export default function AuthPage() {
    const { t } = useI18n();
    const { props } = usePage<SharedPageProps>();
    const status = props.status ?? null;
    const serverErrors = props.errors ?? {};

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [fullName, setFullName] = useState('');
    const [busy, setBusy] = useState(false);
    const [forgotOpen, setForgotOpen] = useState(false);
    const [forgotEmail, setForgotEmail] = useState('');

    useEffect(() => {
        if (status) toast.info(status);
    }, [status]);

    const signIn = (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        router.post(
            '/auth/sign-in',
            {
                email: email.trim(),
                password,
                link_token: readPendingLinkToken(),
            },
            {
                onFinish: () => setBusy(false),
                onError: (errs) => {
                    const msg = Object.values(errs)[0];
                    if (msg) toast.error(msg);
                },
            },
        );
    };

    const signUp = (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        router.post(
            '/auth/sign-up',
            {
                name: fullName.trim(),
                email: email.trim(),
                password,
            },
            {
                onFinish: () => setBusy(false),
                onError: (errs) => {
                    const msg = Object.values(errs)[0];
                    if (msg) toast.error(msg);
                },
            },
        );
    };

    const sendReset = () => {
        const clean = forgotEmail.trim();
        if (!clean) return;
        setBusy(true);
        router.post(
            '/auth/forgot-password',
            { email: clean },
            {
                onSuccess: () => {
                    if (typeof window !== 'undefined') sessionStorage.setItem('clinic-reset-email', clean);
                    setForgotOpen(false);
                },
                onFinish: () => setBusy(false),
            },
        );
    };

    const authError = serverErrors.email || serverErrors.password || serverErrors.name || null;

    return (
        <div className="flex min-h-screen items-center justify-center auth-surface px-4 py-10">
            <Head title={t('Connexion — Cabinet Vétérinaire CIEL', 'Sign in — Cabinet Vétérinaire CIEL')} />
            <div className="w-full max-w-md">
                <Link href="/" className="mb-6 flex items-center justify-center gap-2.5">
                    <BrandLogo size={38} />
                    <span className="text-base font-semibold text-foreground">Cabinet Vétérinaire CIEL</span>
                </Link>
                <Card>
                    <CardHeader>
                        <CardTitle>{t('Espace personnel', 'Personal area')}</CardTitle>
                        <CardDescription>
                            {t(
                                "Personnel du cabinet et clients disposant d'un compte.",
                                'Clinic staff and clients with an account.',
                            )}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Tabs defaultValue="signin">
                            <TabsList className="grid w-full grid-cols-2">
                                <TabsTrigger value="signin">{t('Connexion', 'Sign in')}</TabsTrigger>
                                <TabsTrigger value="signup">{t('Créer un compte', 'Sign up')}</TabsTrigger>
                            </TabsList>
                            <TabsContent value="signin">
                                <form className="grid gap-4 pt-4" onSubmit={signIn}>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="email">{t('E-mail', 'Email')}</Label>
                                        <Input
                                            id="email"
                                            type="email"
                                            required
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="pwd">{t('Mot de passe', 'Password')}</Label>
                                        <PasswordInput
                                            id="pwd"
                                            value={password}
                                            onChange={setPassword}
                                            label={{
                                                show: t('Afficher le mot de passe', 'Show password'),
                                                hide: t('Masquer le mot de passe', 'Hide password'),
                                            }}
                                        />
                                    </div>
                                    <Button type="submit" disabled={busy}>
                                        {busy ? t('Connexion...', 'Signing in...') : t('Se connecter', 'Sign in')}
                                    </Button>
                                    {authError ? (
                                        <p
                                            role="alert"
                                            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
                                        >
                                            {authError}
                                        </p>
                                    ) : null}
                                </form>
                                <button
                                    type="button"
                                    className="mt-3 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground cursor-pointer"
                                    onClick={() => {
                                        setForgotEmail(email);
                                        setForgotOpen(true);
                                    }}
                                >
                                    {t('Mot de passe oublié ?', 'Forgot password?')}
                                </button>
                            </TabsContent>

                            <TabsContent value="signup">
                                <form className="grid gap-4 pt-4" onSubmit={signUp}>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="nom">{t('Nom complet', 'Full name')}</Label>
                                        <Input
                                            id="nom"
                                            required
                                            value={fullName}
                                            onChange={(e) => setFullName(e.target.value)}
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="email2">{t('E-mail', 'Email')}</Label>
                                        <Input
                                            id="email2"
                                            type="email"
                                            required
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="pwd2">{t('Mot de passe', 'Password')}</Label>
                                        <PasswordInput
                                            id="pwd2"
                                            value={password}
                                            onChange={setPassword}
                                            minLength={8}
                                            label={{
                                                show: t('Afficher le mot de passe', 'Show password'),
                                                hide: t('Masquer le mot de passe', 'Hide password'),
                                            }}
                                        />
                                    </div>
                                    <Button type="submit" disabled={busy}>
                                        {t('Créer mon compte', 'Create account')}
                                    </Button>
                                </form>
                            </TabsContent>
                        </Tabs>

                        <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
                            <span className="h-px flex-1 bg-border" />
                            {t('ou', 'or')}
                            <span className="h-px flex-1 bg-border" />
                        </div>
                        <Button variant="outline" className="w-full" asChild>
                            <a href="/auth/google/redirect">{t('Continuer avec Google', 'Continue with Google')}</a>
                        </Button>
                    </CardContent>
                </Card>
                <p className="mt-4 text-center text-xs text-muted-foreground">
                    {t(
                        "Un client n'a pas besoin de compte pour prendre rendez-vous.",
                        'Clients do not need an account to book.',
                    )}
                </p>
            </div>

            <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{t('Mot de passe oublié', 'Forgot password')}</DialogTitle>
                        <DialogDescription>
                            {t(
                                'Indiquez votre e-mail : vous recevrez un code pour choisir un nouveau mot de passe.',
                                'Enter your email: you will receive a code to choose a new password.',
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-1.5">
                        <Label htmlFor="forgot-email">{t('E-mail', 'Email')}</Label>
                        <Input
                            id="forgot-email"
                            type="email"
                            value={forgotEmail}
                            onChange={(e) => setForgotEmail(e.target.value)}
                        />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setForgotOpen(false)}>
                            {t('Annuler', 'Cancel')}
                        </Button>
                        <Button type="button" disabled={busy} onClick={sendReset}>
                            {t('Envoyer le code', 'Send code')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
