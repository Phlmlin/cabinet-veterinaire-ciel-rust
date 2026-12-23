import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import {
    CalendarClock,
    CalendarDays,
    Check,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    PawPrint,
    Plus,
    Siren,
    User,
} from 'lucide-react';
import { apiFetch } from '@/lib/http';
import { consumePendingClientLink, savePendingClientLink } from '@/lib/pending-link';
import { isNonSundayISODate, isValidGabonPhone } from '@/lib/validation';
import { useI18n } from '@/lib/i18n';
import { addDaysISO, formatDate, todayISO } from '@/lib/format';
import { fetchAvailabilityRange, fetchSlots, slotHHMM, type DayAvailability, type Slot } from '@/lib/availability';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DateCalendar } from '@/components/site/DateCalendar';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { SharedPageProps } from '@/types';

type Step = 1 | 2 | 3;

export interface AppointmentFormProps {
    defaultEmergency?: boolean;
    initialClient?: {
        fullName: string;
        phone: string;
        email?: string;
        quartier?: string;
    };
    animals?: Array<{ id: string; name: string; species: string }>;
    embedded?: boolean;
    onBooked?: (result?: { linkToken: string | null; fullName: string; phone: string }) => void;
}

export function AppointmentForm({
    defaultEmergency = false,
    initialClient,
    animals = [],
    embedded = false,
    onBooked,
}: AppointmentFormProps) {
    const { t, lang } = useI18n();
    const { props } = usePage<SharedPageProps>();
    const locations = props.bookingLocations;
    const [locationId, setLocationId] = useState(locations.length === 1 ? locations[0].id : '');
    const location = locations.find((item) => item.id === locationId);
    const currentUser = props.auth?.user ?? null;

    const [step, setStep] = useState<Step>(1);
    const [done, setDone] = useState(false);

    const [fullName, setFullName] = useState(initialClient?.fullName ?? '');
    const [phone, setPhone] = useState(initialClient?.phone ?? '');
    const [email, setEmail] = useState(initialClient?.email ?? '');
    const [quartier, setQuartier] = useState(initialClient?.quartier ?? '');
    const [animalName, setAnimalName] = useState('');
    const [species, setSpecies] = useState('');
    const [reason, setReason] = useState('');
    const [date, setDate] = useState('');
    const [time, setTime] = useState('');
    const [isEmergency, setIsEmergency] = useState(defaultEmergency);
    const [website, setWebsite] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const [after, setAfter] = useState<{
        email: string;
        fullName: string;
        phone: string;
        linkToken: string | null;
        hasAccount: boolean;
    } | null>(null);
    const [signupName, setSignupName] = useState('');
    const [signupPhone, setSignupPhone] = useState('');
    const [signupEmail, setSignupEmail] = useState('');
    const [loginEmail, setLoginEmail] = useState('');
    const [loginPassword, setLoginPassword] = useState('');
    const [loggingIn, setLoggingIn] = useState(false);
    const [loginError, setLoginError] = useState<string | null>(null);
    const [password, setPassword] = useState('');
    const [creating, setCreating] = useState(false);
    const [accountReady, setAccountReady] = useState(false);

    useEffect(() => {
        if (!initialClient) return;
        if (initialClient.fullName && !fullName) setFullName(initialClient.fullName);
        if (initialClient.phone && !phone) setPhone(initialClient.phone);
        if (initialClient.email && !email) setEmail(initialClient.email);
        if (initialClient.quartier && !quartier) setQuartier(initialClient.quartier);
    }, [initialClient, fullName, phone, email, quartier]);

    const today = todayISO();
    const rangeEnd = addDaysISO(today, 60);

    const [days, setDays] = useState<DayAvailability[]>([]);
    const [slots, setSlots] = useState<Slot[]>([]);
    const [loadingSlots, setLoadingSlots] = useState(false);

    const [refresh, setRefresh] = useState(0);
    const loadRange = () => setRefresh((n) => n + 1);

    useEffect(() => {
        let active = true;
        setDays([]);
        if (locationId)
            fetchAvailabilityRange(today, rangeEnd, locationId)
                .then((rows) => {
                    if (active) setDays(rows);
                })
                .catch(() => {});
        return () => {
            active = false;
        };
    }, [today, rangeEnd, locationId, refresh]);

    useEffect(() => {
        if (!date || !locationId) {
            setSlots([]);
            return;
        }
        let cancelled = false;
        setLoadingSlots(true);
        fetchSlots(date, locationId)
            .then((res) => {
                if (!cancelled) setSlots(res);
            })
            .catch(() => {
                if (!cancelled) setSlots([]);
            })
            .finally(() => {
                if (!cancelled) setLoadingSlots(false);
            });
        return () => {
            cancelled = true;
        };
    }, [date, locationId, refresh]);

    const closedDays = useMemo(() => new Set(days.filter((d) => !d.is_open).map((d) => d.day)), [days]);
    const closedOrFull = useMemo(() => new Set(days.filter((d) => d.free_slots === 0).map((d) => d.day)), [days]);
    const nextFree = useMemo(() => days.find((d) => d.free_slots > 0)?.day ?? null, [days]);
    const todayClosedOrFull = useMemo(() => {
        const entry = days.find((d) => d.day === today);
        return entry !== undefined && entry.free_slots === 0;
    }, [days, today]);

    useEffect(() => {
        if (date || isEmergency || !todayClosedOrFull || !nextFree || nextFree === today) return;
        setDate(nextFree);
    }, [date, isEmergency, todayClosedOrFull, nextFree, today]);

    const hasSelectableSlot = useMemo(() => slots.some((s) => s.remaining > 0 || isEmergency), [slots, isEmergency]);

    useEffect(() => {
        if (!time || isEmergency) return;
        const current = slots.find((s) => slotHHMM(s.slot_time) === time);
        if (current && current.remaining <= 0) {
            setTime('');
        }
    }, [isEmergency, slots, time]);

    const validateStep1 = (): boolean => {
        const next: Record<string, string> = {};
        if (!date || !isNonSundayISODate(date)) {
            next.date = t('Choisissez une date ouverte.', 'Choose an open date.');
        }
        if (!/^\d{2}:\d{2}$/.test(time)) {
            next.time = t('Choisissez un créneau disponible.', 'Choose an available slot.');
        }
        setErrors((prev) => ({ ...prev, date: next.date ?? '', time: next.time ?? '' }));
        if (next.date || next.time) {
            toast.error(t('Sélectionnez une date et un créneau disponible.', 'Select an available date and slot.'));
            return false;
        }
        return true;
    };

    const validateStep2 = (): boolean => {
        const next: Record<string, string> = {};
        if (fullName.trim().length < 2) {
            next.fullName = t(
                'Indiquez votre nom complet (2 caractères minimum).',
                'Enter your full name (2 characters minimum).',
            );
        }
        if (!isValidGabonPhone(phone)) {
            next.phone = t(
                'Format gabonais attendu : +241 XX XX XX XX ou 0X XX XX XX.',
                'Expected Gabon format: +241 XX XX XX XX or 0X XX XX XX.',
            );
        }
        if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            next.email = t('Adresse e-mail invalide.', 'Invalid email address.');
        }
        if (!animalName.trim()) {
            next.animalName = t("Indiquez le nom de l'animal.", "Enter the animal's name.");
        }
        if (species.trim().length < 2) {
            next.species = t("Indiquez l'espèce (chien, chat, caprin…).", 'Enter the species (dog, cat, goat…).');
        }
        if (reason.trim().length < 2) {
            next.reason = t('Précisez le motif de la visite.', 'Specify the reason for visit.');
        }
        setErrors(next);
        if (Object.keys(next).length > 0) {
            toast.error(t('Vérifiez les champs obligatoires.', 'Please check the required fields.'));
            return false;
        }
        return true;
    };

    const goStep2 = () => {
        if (validateStep1()) setStep(2);
    };

    const goStep3 = () => {
        if (validateStep2()) setStep(3);
    };

    const handleSubmit = async () => {
        if (!validateStep1() || !validateStep2()) return;
        setSubmitting(true);
        try {
            const endpoint = embedded ? '/portail/appointments' : '/rendez-vous';
            const res = await apiFetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({
                    representation_id: locationId,
                    full_name: fullName.trim(),
                    phone: phone.trim(),
                    quartier: quartier.trim(),
                    email: email.trim(),
                    animal_name: animalName.trim(),
                    species: species.trim(),
                    reason: reason.trim(),
                    date,
                    time,
                    is_emergency: isEmergency,
                    website,
                }),
            });

            if (!res.ok) {
                const payload = (await res.json().catch(() => null)) as {
                    code?: string;
                    message?: string;
                    errors?: Record<string, string[]>;
                } | null;
                if (res.status === 429 || payload?.code === 'TROP_DE_DEMANDES') {
                    toast.error(
                        t(
                            'Trop de demandes pour ce numéro. Réessayez dans une heure.',
                            'Too many requests for this number. Try again in an hour.',
                        ),
                    );
                } else {
                    const firstErr = payload?.errors ? Object.values(payload.errors).flat()[0] : payload?.message;
                    toast.error(
                        firstErr ||
                            t(
                                'Ce créneau vient d’être réservé. Choisissez un autre.',
                                'This slot is unavailable. Pick another.',
                            ),
                    );
                    setTime('');
                    setStep(1);
                    loadRange();
                }
                return;
            }

            const data = (await res.json()) as {
                ok: boolean;
                appointmentId?: string;
                linkToken?: string | null;
                hasAccount?: boolean;
            };

            const trimmedEmail = email.trim();
            const trimmedName = fullName.trim();
            const trimmedPhone = phone.trim();
            setAfter({
                email: trimmedEmail,
                fullName: trimmedName,
                phone: trimmedPhone,
                linkToken: data.linkToken ?? null,
                hasAccount: data.hasAccount === true,
            });
            setSignupName(trimmedName);
            setSignupPhone(trimmedPhone);
            setSignupEmail(trimmedEmail);
            setLoginEmail(trimmedEmail);
            setLoginPassword('');
            setLoginError(null);
            setPassword('');
            setAccountReady(false);
            setDone(true);

            setAnimalName('');
            setSpecies('');
            setReason('');
            setDate('');
            setTime('');
            setIsEmergency(defaultEmergency);
            setStep(1);
            loadRange();

            onBooked?.({
                linkToken: data.linkToken ?? null,
                fullName: trimmedName,
                phone: trimmedPhone,
            });
            toast.success(
                t('Demande envoyée — la secrétaire vous confirmera.', 'Request sent — the front desk will confirm.'),
            );
        } catch {
            toast.error(t('Envoi impossible pour le moment.', 'Could not send request right now.'));
        } finally {
            setSubmitting(false);
        }
    };

    const createAccount = async () => {
        const cleanEmail = signupEmail.trim();
        const cleanName = signupName.trim();
        const cleanPhone = signupPhone.trim();
        if (!cleanName || cleanName.length < 2) {
            toast.error(t('Indiquez votre nom complet.', 'Enter your full name.'));
            return;
        }
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            toast.error(t('Indiquez une adresse e-mail valide.', 'Enter a valid email address.'));
            return;
        }
        if (password.length < 8) {
            toast.error(t('Mot de passe : 8 caractères minimum.', 'Password: 8 characters minimum.'));
            return;
        }
        setCreating(true);
        try {
            if (after?.linkToken) {
                savePendingClientLink({
                    token: after.linkToken,
                    fullName: cleanName,
                    phone: cleanPhone,
                });
            }
            const res = await apiFetch('/auth/sign-up', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({
                    name: cleanName,
                    email: cleanEmail,
                    phone: cleanPhone,
                    password,
                }),
            });
            if (!res.ok) {
                const body = (await res.json().catch(() => null)) as {
                    message?: string;
                    errors?: Record<string, string[]>;
                } | null;
                const msg = body?.errors ? Object.values(body.errors).flat()[0] : (body?.message ?? '');
                if (/utilisé|already|registered|exist/i.test(msg)) {
                    setAfter((prev) => (prev ? { ...prev, hasAccount: true, email: cleanEmail } : prev));
                    setLoginEmail(cleanEmail);
                    toast.info(
                        t(
                            'Un compte existe déjà avec cet e-mail. Connectez-vous.',
                            'An account already exists. Please sign in.',
                        ),
                    );
                } else {
                    toast.error(msg || t('Création du compte impossible.', 'Could not create account.'));
                }
                return;
            }
            setAccountReady(true);
            setPassword('');
            router.visit(`/verifier-email?email=${encodeURIComponent(cleanEmail)}`);
        } finally {
            setCreating(false);
        }
    };

    const signInAfterBooking = async () => {
        const cleanEmail = loginEmail.trim();
        if (!cleanEmail || !loginPassword) return;
        setLoginError(null);
        setLoggingIn(true);
        try {
            if (after?.linkToken) {
                savePendingClientLink({
                    token: after.linkToken,
                    fullName: after.fullName,
                    phone: after.phone,
                });
            }
            const res = await apiFetch('/auth/sign-in', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({
                    email: cleanEmail,
                    password: loginPassword,
                }),
            });
            if (!res.ok) {
                const body = (await res.json().catch(() => null)) as { code?: string; message?: string } | null;
                if (body?.code === 'EMAIL_NOT_VERIFIED') {
                    router.visit(`/verifier-email?email=${encodeURIComponent(cleanEmail)}`);
                    return;
                }
                setLoginError(t('E-mail ou mot de passe incorrect.', 'Incorrect email or password.'));
                return;
            }
            await consumePendingClientLink();
            router.visit('/portail');
        } catch {
            setLoginError(t('Connexion impossible pour le moment.', 'Could not sign in right now.'));
        } finally {
            setLoggingIn(false);
        }
    };

    const steps: { id: Step; label: string }[] = [
        { id: 1, label: t('Créneau', 'Slot') },
        { id: 2, label: t('Coordonnées', 'Details') },
        { id: 3, label: t('Confirmation', 'Confirmation') },
    ];

    return (
        <Card id={embedded ? undefined : 'rendez-vous'} className="overflow-x-clip border-border shadow-card">
            <CardHeader className="rounded-t-[calc(var(--panel-radius)-1px)] border-b border-border bg-secondary/35 pb-5">
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <div className="flex items-start gap-3.5">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-accent text-primary">
                            <CalendarClock className="size-5" />
                        </span>
                        <div>
                            <CardTitle className="text-lg font-semibold">
                                {t('Demander un rendez-vous', 'Request an appointment')}
                            </CardTitle>
                            <CardDescription className="mt-1 text-xs sm:text-sm">
                                {embedded
                                    ? t(
                                          'Choisissez un créneau ouvert, puis sélectionnez votre animal.',
                                          'Pick an open slot, then select your animal.',
                                      )
                                    : t(
                                          'Sans compte : choisissez un créneau ouvert, puis laissez vos coordonnées.',
                                          'No account needed: pick an open slot, then leave your details.',
                                      )}
                            </CardDescription>
                        </div>
                    </div>

                    {!done ? (
                        <ol className="flex items-center gap-1.5 rounded-full border border-border bg-card p-1 text-xs shadow-soft">
                            {steps.map((s) => {
                                const active = step === s.id;
                                const completed = step > s.id;
                                return (
                                    <li
                                        key={s.id}
                                        className={cn(
                                            'flex items-center gap-1.5 rounded-full px-3 py-1.5 transition-colors duration-150',
                                            active
                                                ? 'bg-primary text-primary-foreground font-semibold'
                                                : completed
                                                  ? 'bg-accent text-primary font-medium'
                                                  : 'text-muted-foreground',
                                        )}
                                    >
                                        <span className="font-mono text-[11px] tabular-nums">
                                            {completed ? <Check className="size-3.5" /> : `${s.id}.`}
                                        </span>
                                        <span className={cn(!active && 'hidden sm:inline')}>{s.label}</span>
                                    </li>
                                );
                            })}
                        </ol>
                    ) : null}
                </div>
            </CardHeader>

            <CardContent className="p-5 sm:p-7">
                {done ? (
                    <div className="mx-auto grid max-w-2xl gap-5 py-2">
                        <div className="rounded-xl border border-primary/25 bg-accent/60 p-6">
                            <div className="flex items-start gap-3.5">
                                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                                    <CheckCircle2 className="size-5" />
                                </span>
                                <div>
                                    <p className="text-base font-semibold text-foreground">
                                        {t('Merci, demande bien reçue.', 'Thank you, request received.')}
                                        <br />
                                        {location?.name} · {location?.address} · {location?.phone}
                                    </p>
                                    <p className="mt-1 text-sm text-muted-foreground">
                                        {t(
                                            'Notre secrétariat vous appelle rapidement pour confirmer votre créneau.',
                                            'Our front desk will call you shortly to confirm your slot.',
                                        )}
                                    </p>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="mt-4"
                                        onClick={() => {
                                            setDone(false);
                                            setStep(1);
                                        }}
                                    >
                                        {t('Nouvelle demande', 'New request')}
                                    </Button>
                                </div>
                            </div>
                        </div>

                        {embedded || currentUser ? (
                            currentUser && !embedded ? (
                                <div className="rounded-xl border border-primary/30 bg-accent/40 p-4 text-sm">
                                    <p className="font-medium text-foreground">
                                        {t('Vous êtes connecté(e)', 'You are signed in')}
                                    </p>
                                    <Link
                                        href="/portail"
                                        className="mt-1 inline-block font-medium text-primary hover:underline"
                                    >
                                        {t(
                                            'Suivre mes rendez-vous dans mon espace',
                                            'Track my appointments in my portal',
                                        )}
                                    </Link>
                                </div>
                            ) : null
                        ) : after?.hasAccount ? (
                            <div className="grid gap-4 rounded-xl border border-border bg-secondary/30 p-5 text-sm">
                                <div>
                                    <p className="font-semibold text-foreground">
                                        {t('Vous avez déjà un compte', 'You already have an account')}
                                    </p>
                                    <p className="mt-0.5 text-muted-foreground">
                                        {after.email
                                            ? t(
                                                  'Connectez-vous avec votre mot de passe pour suivre ce rendez-vous dans votre espace.',
                                                  'Sign in with your password to track this appointment in your portal.',
                                              )
                                            : t(
                                                  'Un compte est déjà associé à ce numéro. Saisissez votre e-mail et votre mot de passe pour vous connecter.',
                                                  'An account is already linked to this phone number. Enter your email and password to sign in.',
                                              )}
                                    </p>
                                </div>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="rv-login-email">{t('E-mail', 'Email')}</Label>
                                        <Input
                                            id="rv-login-email"
                                            type="email"
                                            value={loginEmail}
                                            onChange={(e) => setLoginEmail(e.target.value)}
                                            placeholder="nom@exemple.com"
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="rv-login-mdp">{t('Mot de passe', 'Password')}</Label>
                                        <Input
                                            id="rv-login-mdp"
                                            type="password"
                                            autoComplete="current-password"
                                            value={loginPassword}
                                            onChange={(e) => setLoginPassword(e.target.value)}
                                            placeholder={t('Votre mot de passe', 'Your password')}
                                        />
                                    </div>
                                </div>
                                {loginError ? (
                                    <p
                                        role="alert"
                                        className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
                                    >
                                        {loginError}
                                    </p>
                                ) : null}
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <Link
                                        href="/auth"
                                        className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                                    >
                                        {t('Mot de passe oublié ?', 'Forgot password?')}
                                    </Link>
                                    <Button
                                        type="button"
                                        onClick={() => void signInAfterBooking()}
                                        disabled={loggingIn || !loginEmail.trim() || !loginPassword}
                                    >
                                        {loggingIn ? t('Connexion...', 'Signing in...') : t('Se connecter', 'Sign in')}
                                    </Button>
                                </div>
                            </div>
                        ) : accountReady ? (
                            <div className="rounded-xl border border-primary/30 bg-accent/40 p-4 text-sm">
                                <p className="font-medium text-foreground">
                                    {t('Votre espace est prêt', 'Your space is ready')}
                                </p>
                                <Link
                                    href="/portail"
                                    className="mt-1 inline-block font-medium text-primary hover:underline"
                                >
                                    {t('Ouvrir mon espace personnel', 'Open my personal space')}
                                </Link>
                            </div>
                        ) : (
                            <div className="grid gap-4 rounded-xl border border-border bg-secondary/30 p-5 text-sm">
                                <div>
                                    <p className="font-semibold text-foreground">
                                        {t('Créer mon espace personnel', 'Create my personal space')}
                                    </p>
                                    <p className="mt-0.5 text-muted-foreground">
                                        {t(
                                            'Facultatif : suivez ce rendez-vous, vos animaux et vos factures en ligne. Vos coordonnées sont déjà pré-remplies.',
                                            'Optional: track this appointment, your animals and your invoices online. Your details are pre-filled.',
                                        )}
                                    </p>
                                </div>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="rv-signup-nom">{t('Nom complet', 'Full name')}</Label>
                                        <Input
                                            id="rv-signup-nom"
                                            value={signupName}
                                            onChange={(e) => setSignupName(e.target.value)}
                                            placeholder={t('Ex. Jean Nguema', 'e.g. Jean Nguema')}
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="rv-signup-tel">{t('Téléphone', 'Phone')}</Label>
                                        <Input
                                            id="rv-signup-tel"
                                            value={signupPhone}
                                            onChange={(e) => setSignupPhone(e.target.value)}
                                            className="font-mono tabular-nums"
                                            placeholder="+241 07 71 72 909"
                                        />
                                    </div>
                                </div>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="rv-signup-email">{t('E-mail', 'Email')}</Label>
                                        <Input
                                            id="rv-signup-email"
                                            type="email"
                                            value={signupEmail}
                                            onChange={(e) => setSignupEmail(e.target.value)}
                                            placeholder="nom@exemple.com"
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="rv-mdp">{t('Mot de passe', 'Password')}</Label>
                                        <Input
                                            id="rv-mdp"
                                            type="password"
                                            autoComplete="new-password"
                                            minLength={8}
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            placeholder={t('8 caractères minimum', '8 characters minimum')}
                                        />
                                    </div>
                                </div>
                                <div className="flex justify-end">
                                    <Button
                                        type="button"
                                        onClick={() => void createAccount()}
                                        disabled={creating || password.length < 8 || !signupEmail.trim()}
                                    >
                                        {creating
                                            ? t('Création...', 'Creating...')
                                            : t('Créer mon espace', 'Create my space')}
                                    </Button>
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    <form
                        onSubmit={(e: FormEvent) => {
                            e.preventDefault();
                            if (step === 1) goStep2();
                            else if (step === 2) goStep3();
                            else void handleSubmit();
                        }}
                        noValidate
                    >
                        <input
                            tabIndex={-1}
                            autoComplete="off"
                            aria-hidden="true"
                            className="hidden"
                            value={website}
                            onChange={(e) => setWebsite(e.target.value)}
                        />

                        <div className="space-y-6">
                            {step === 1 ? (
                                <div className="space-y-6">
                                    <div className="grid gap-2">
                                        <Label htmlFor="rv-location">
                                            {t(
                                                'Dans quel cabinet souhaitez-vous prendre rendez-vous ?',
                                                'Which branch would you like to visit?',
                                            )}
                                        </Label>
                                        <Select
                                            value={locationId || undefined}
                                            disabled={!locations.length}
                                            onValueChange={(value) => {
                                                setLocationId(value);
                                                setDate('');
                                                setTime('');
                                                setSlots([]);
                                            }}
                                        >
                                            <SelectTrigger id="rv-location">
                                                <SelectValue
                                                    placeholder={
                                                        locations.length
                                                            ? t('Choisissez votre cabinet', 'Choose a branch')
                                                            : t(
                                                                  'Aucun cabinet ouvert à la réservation',
                                                                  'No branch available',
                                                              )
                                                    }
                                                />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {locations.map((l) => (
                                                    <SelectItem key={l.id} value={l.id}>
                                                        {l.name} · {l.province}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    {location && (
                                        <p className="text-sm">
                                            {location.address} · {location.phone}
                                        </p>
                                    )}
                                    <div className="grid gap-2">
                                        <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                            {t('Type de demande', 'Request type')}
                                        </Label>
                                        <div className="grid gap-3 sm:grid-cols-2">
                                            <button
                                                type="button"
                                                onClick={() => setIsEmergency(false)}
                                                className={cn(
                                                    'flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all duration-150 cursor-pointer',
                                                    !isEmergency
                                                        ? 'border-primary bg-accent/70 ring-1 ring-primary/30'
                                                        : 'border-border bg-card hover:border-primary/40 hover:bg-secondary/40',
                                                )}
                                            >
                                                <span
                                                    className={cn(
                                                        'flex size-9 shrink-0 items-center justify-center rounded-lg border',
                                                        !isEmergency
                                                            ? 'border-primary/25 bg-primary text-primary-foreground'
                                                            : 'border-border bg-secondary text-muted-foreground',
                                                    )}
                                                >
                                                    <CalendarClock className="size-4" />
                                                </span>
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-foreground">
                                                        {t('Consultation standard', 'Standard consultation')}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground">
                                                        {t('Sur créneau disponible', 'On an open time slot')}
                                                    </p>
                                                </div>
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => setIsEmergency(true)}
                                                className={cn(
                                                    'flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all duration-150 cursor-pointer',
                                                    isEmergency
                                                        ? 'border-destructive bg-destructive/10 ring-1 ring-destructive/30'
                                                        : 'border-border bg-card hover:border-destructive/40 hover:bg-destructive/5',
                                                )}
                                            >
                                                <span
                                                    className={cn(
                                                        'flex size-9 shrink-0 items-center justify-center rounded-lg border',
                                                        isEmergency
                                                            ? 'border-destructive/25 bg-destructive text-white'
                                                            : 'border-border bg-secondary text-destructive',
                                                    )}
                                                >
                                                    <Siren className="size-4" />
                                                </span>
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-foreground">
                                                        {t('Urgence médicale', 'Medical emergency')}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground">
                                                        {t(
                                                            'Priorité vétérinaire · débloque les créneaux complets',
                                                            'Priority · unlocks full slots',
                                                        )}
                                                    </p>
                                                </div>
                                            </button>
                                        </div>
                                    </div>

                                    <div className="grid gap-6 md:grid-cols-[auto_minmax(0,1fr)]">
                                        <div className="grid min-w-0 content-start gap-2">
                                            <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                                {t('1. Choisir une date', '1. Pick a date')}
                                            </Label>
                                            <div className="flex justify-center rounded-xl border border-border bg-secondary/25 p-2.5">
                                                <DateCalendar
                                                    lang={lang}
                                                    selectedISO={date}
                                                    onSelect={(iso) => {
                                                        setTime('');
                                                        setDate(iso);
                                                    }}
                                                    isDisabled={(iso) => {
                                                        if (!locationId) return true;
                                                        const d = new Date(`${iso}T12:00:00Z`);
                                                        return (
                                                            d.getUTCDay() === 0 ||
                                                            iso < today ||
                                                            iso > rangeEnd ||
                                                            (isEmergency ? closedDays.has(iso) : closedOrFull.has(iso))
                                                        );
                                                    }}
                                                />
                                            </div>
                                            {errors.date ? (
                                                <p className="text-xs text-destructive">{errors.date}</p>
                                            ) : (
                                                <div className="space-y-1 text-xs text-muted-foreground">
                                                    <p>
                                                        {t(
                                                            'Dimanches et jours complets désactivés.',
                                                            'Sundays and full days are disabled.',
                                                        )}
                                                    </p>
                                                    {todayClosedOrFull ? (
                                                        <p className="font-medium text-foreground/80">
                                                            {t(
                                                                "Plus de créneau aujourd'hui — voici les prochaines disponibilités.",
                                                                'No more slots today — showing the next available dates.',
                                                            )}
                                                            {location?.phone
                                                                ? ` ${t(
                                                                      `Urgence immédiate : ${location.phone}.`,
                                                                      `Immediate emergency: ${location.phone}.`,
                                                                  )}`
                                                                : ''}
                                                        </p>
                                                    ) : null}
                                                </div>
                                            )}
                                        </div>

                                        <div className="grid min-w-0 content-start gap-2">
                                            <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                                {t('2. Choisir un créneau', '2. Pick a time slot')}
                                            </Label>
                                            <div className="min-h-48 rounded-xl border border-border bg-secondary/25 p-4">
                                                {!date ? (
                                                    <div className="flex h-40 flex-col items-center justify-center text-center">
                                                        <CalendarDays className="size-6 text-primary/50" />
                                                        <p className="mt-2 text-sm font-medium text-foreground">
                                                            {t('Sélectionnez un jour', 'Select a day')}
                                                        </p>
                                                        <p className="mt-0.5 text-xs text-muted-foreground">
                                                            {t(
                                                                "Les horaires disponibles s'afficheront ici.",
                                                                'Available times will appear here.',
                                                            )}
                                                        </p>
                                                    </div>
                                                ) : loadingSlots ? (
                                                    <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
                                                        {t('Chargement des créneaux...', 'Loading slots...')}
                                                    </div>
                                                ) : slots.length === 0 ? (
                                                    <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
                                                        <p className="font-medium text-foreground">
                                                            {date === today
                                                                ? t(
                                                                      "Plus de créneau disponible aujourd'hui (délai minimum de 30 min avant un rendez-vous).",
                                                                      'No more slots available today (30 min minimum notice before an appointment).',
                                                                  )
                                                                : t(
                                                                      'Aucun créneau libre à cette date.',
                                                                      'No slot available on this date.',
                                                                  )}
                                                        </p>
                                                        {date === today && location?.phone ? (
                                                            <p className="mt-1.5 text-xs text-muted-foreground">
                                                                {t(
                                                                    `Pour une urgence immédiate, appelez le cabinet : ${location.phone}.`,
                                                                    `For an immediate emergency, call the clinic: ${location.phone}.`,
                                                                )}
                                                            </p>
                                                        ) : null}
                                                        {nextFree ? (
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="outline"
                                                                className="mt-3"
                                                                onClick={() => {
                                                                    setTime('');
                                                                    setDate(nextFree);
                                                                }}
                                                            >
                                                                {t('Prochaine date libre', 'Next open date')} :{' '}
                                                                {formatDate(nextFree)}
                                                            </Button>
                                                        ) : null}
                                                    </div>
                                                ) : (
                                                    <div className="space-y-3">
                                                        <div className="flex flex-wrap gap-2.5">
                                                            {slots.map((s) => {
                                                                const hhmm = slotHHMM(s.slot_time);
                                                                const isFull = s.remaining <= 0;
                                                                const isDisabled = isFull && !isEmergency;
                                                                const selected = time === hhmm && !isDisabled;
                                                                return (
                                                                    <button
                                                                        key={s.slot_time}
                                                                        type="button"
                                                                        disabled={isDisabled}
                                                                        onClick={() => {
                                                                            if (!isDisabled) setTime(hhmm);
                                                                        }}
                                                                        className={cn(
                                                                            'inline-flex items-center gap-2 rounded-full border px-4 py-2 font-mono text-xs font-semibold tabular-nums transition-all duration-150',
                                                                            isDisabled
                                                                                ? 'border-border bg-muted text-muted-foreground opacity-45 cursor-not-allowed line-through'
                                                                                : selected
                                                                                  ? 'border-primary bg-primary text-primary-foreground shadow-sm cursor-pointer'
                                                                                  : 'border-border bg-card text-foreground hover:border-primary/50 hover:bg-accent cursor-pointer',
                                                                        )}
                                                                    >
                                                                        <span>{hhmm}</span>
                                                                        <span
                                                                            className={cn(
                                                                                'text-[10px] font-normal',
                                                                                selected
                                                                                    ? 'text-primary-foreground/80'
                                                                                    : 'text-muted-foreground',
                                                                            )}
                                                                        >
                                                                            {isFull
                                                                                ? isEmergency
                                                                                    ? `· ${t('Urgence', 'Emergency')}`
                                                                                    : `· ${t('Complet', 'Full')}`
                                                                                : `· ${s.remaining}`}
                                                                        </span>
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                        {!hasSelectableSlot && nextFree ? (
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="outline"
                                                                onClick={() => {
                                                                    setTime('');
                                                                    setDate(nextFree);
                                                                }}
                                                            >
                                                                {t('Prochaine date libre', 'Next open date')} :{' '}
                                                                {formatDate(nextFree)}
                                                            </Button>
                                                        ) : null}
                                                    </div>
                                                )}
                                            </div>
                                            {errors.time ? (
                                                <p className="text-xs text-destructive">{errors.time}</p>
                                            ) : null}

                                            {date && time ? (
                                                <div className="mt-1 flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-accent/60 px-4 py-2.5 text-sm">
                                                    <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                                                        {t('Créneau choisi', 'Selected slot')}
                                                    </p>
                                                    <p className="font-mono text-xs font-semibold text-foreground tabular-nums">
                                                        {formatDate(date)} · {time}
                                                    </p>
                                                </div>
                                            ) : null}
                                        </div>
                                    </div>
                                </div>
                            ) : null}

                            {step === 2 ? (
                                <div className="grid gap-6 md:grid-cols-2">
                                    <section className="space-y-4">
                                        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                                            <User className="size-4 text-primary" />
                                            <h3>{t('Vos coordonnées', 'Your details')}</h3>
                                        </div>
                                        <div className="grid gap-3.5">
                                            <div className="grid gap-1.5">
                                                <Label htmlFor="rv-nom">{t('Nom complet', 'Full name')}</Label>
                                                <Input
                                                    id="rv-nom"
                                                    placeholder={t('Ex. Jean Nguema', 'e.g. Jean Nguema')}
                                                    value={fullName}
                                                    onChange={(e) => setFullName(e.target.value)}
                                                    aria-invalid={!!errors.fullName}
                                                />
                                                {errors.fullName ? (
                                                    <p className="text-xs text-destructive">{errors.fullName}</p>
                                                ) : null}
                                            </div>
                                            <div className="grid gap-1.5">
                                                <Label htmlFor="rv-tel">
                                                    {t('Téléphone (Gabon)', 'Phone (Gabon)')}
                                                </Label>
                                                <Input
                                                    id="rv-tel"
                                                    placeholder="+241 07 71 72 909"
                                                    className="font-mono tabular-nums"
                                                    value={phone}
                                                    onChange={(e) => setPhone(e.target.value)}
                                                    aria-invalid={!!errors.phone}
                                                />
                                                {errors.phone ? (
                                                    <p className="text-xs text-destructive">{errors.phone}</p>
                                                ) : (
                                                    <p className="text-xs text-muted-foreground">
                                                        {t(
                                                            'Utilisez le même numéro si vous êtes déjà client.',
                                                            'Use the same number if you are an existing client.',
                                                        )}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="grid gap-1.5">
                                                <Label htmlFor="rv-quartier">{t('Quartier', 'Neighbourhood')}</Label>
                                                <Input
                                                    id="rv-quartier"
                                                    placeholder="Owendo, Akournam..."
                                                    value={quartier}
                                                    onChange={(e) => setQuartier(e.target.value)}
                                                />
                                            </div>
                                            <div className="grid gap-1.5">
                                                <Label htmlFor="rv-email">
                                                    {t('E-mail (facultatif)', 'Email (optional)')}
                                                </Label>
                                                <Input
                                                    id="rv-email"
                                                    type="email"
                                                    placeholder="nom@exemple.com"
                                                    value={email}
                                                    onChange={(e) => setEmail(e.target.value)}
                                                    aria-invalid={!!errors.email}
                                                />
                                                {errors.email ? (
                                                    <p className="text-xs text-destructive">{errors.email}</p>
                                                ) : null}
                                            </div>
                                        </div>
                                    </section>

                                    <section className="space-y-4">
                                        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                                            <PawPrint className="size-4 text-primary" />
                                            <h3>{t("L'animal", 'The animal')}</h3>
                                        </div>
                                        {animals.length > 0 ? (
                                            <div className="space-y-2">
                                                <p className="text-xs text-muted-foreground">
                                                    {t(
                                                        'Sélectionnez un de vos animaux ou saisissez-en un nouveau :',
                                                        'Select one of your animals or enter a new one:',
                                                    )}
                                                </p>
                                                <div className="flex flex-wrap gap-2">
                                                    {animals.map((a) => {
                                                        const selected =
                                                            animalName.trim().toLowerCase() ===
                                                                a.name.trim().toLowerCase() &&
                                                            species.trim().toLowerCase() ===
                                                                a.species.trim().toLowerCase();
                                                        return (
                                                            <button
                                                                key={a.id}
                                                                type="button"
                                                                onClick={() => {
                                                                    setAnimalName(a.name);
                                                                    setSpecies(a.species);
                                                                }}
                                                                className={cn(
                                                                    'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                                                                    selected
                                                                        ? 'border-primary bg-primary text-primary-foreground'
                                                                        : 'border-border bg-card text-foreground hover:border-primary/50 hover:bg-accent',
                                                                )}
                                                            >
                                                                <PawPrint className="size-3" />
                                                                <span>{a.name}</span>
                                                                <span
                                                                    className={cn(
                                                                        'text-[11px]',
                                                                        selected
                                                                            ? 'text-primary-foreground/80'
                                                                            : 'text-muted-foreground',
                                                                    )}
                                                                >
                                                                    · {a.species}
                                                                </span>
                                                            </button>
                                                        );
                                                    })}
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setAnimalName('');
                                                            setSpecies('');
                                                        }}
                                                        className="inline-flex items-center gap-1 rounded-full border border-dashed border-border bg-secondary/40 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground cursor-pointer"
                                                    >
                                                        <Plus className="size-3.5" />
                                                        {t('Nouvel animal', 'New animal')}
                                                    </button>
                                                </div>
                                            </div>
                                        ) : null}
                                        <div className="grid gap-3.5">
                                            <div className="grid gap-1.5">
                                                <Label htmlFor="rv-animal">{t("Nom de l'animal", 'Animal name')}</Label>
                                                <Input
                                                    id="rv-animal"
                                                    placeholder={t('Ex. Rex, Minou...', 'e.g. Rex, Bella...')}
                                                    value={animalName}
                                                    onChange={(e) => setAnimalName(e.target.value)}
                                                    aria-invalid={!!errors.animalName}
                                                />
                                                {errors.animalName ? (
                                                    <p className="text-xs text-destructive">{errors.animalName}</p>
                                                ) : null}
                                            </div>
                                            <div className="grid gap-1.5">
                                                <Label htmlFor="rv-espece">{t('Espèce', 'Species')}</Label>
                                                <Input
                                                    id="rv-espece"
                                                    placeholder={t('Chien, chat, caprin...', 'Dog, cat, goat...')}
                                                    value={species}
                                                    onChange={(e) => setSpecies(e.target.value)}
                                                    aria-invalid={!!errors.species}
                                                />
                                                {errors.species ? (
                                                    <p className="text-xs text-destructive">{errors.species}</p>
                                                ) : null}
                                            </div>
                                            <div className="grid gap-1.5">
                                                <Label htmlFor="rv-motif">{t('Motif de consultation', 'Reason')}</Label>
                                                <Textarea
                                                    id="rv-motif"
                                                    rows={3}
                                                    placeholder={t(
                                                        'Vaccination, contrôle, symptôme...',
                                                        'Vaccination, check-up, symptom...',
                                                    )}
                                                    value={reason}
                                                    onChange={(e) => setReason(e.target.value)}
                                                    aria-invalid={!!errors.reason}
                                                />
                                                {errors.reason ? (
                                                    <p className="text-xs text-destructive">{errors.reason}</p>
                                                ) : null}
                                            </div>
                                        </div>
                                    </section>
                                </div>
                            ) : null}

                            {step === 3 ? (
                                <div className="rounded-xl border border-border bg-secondary/35 p-5 text-sm">
                                    <h3 className="text-base font-semibold text-foreground">
                                        {t('Vérification avant envoi', 'Review before sending')}
                                    </h3>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        {t(
                                            'Votre demande sera transmise immédiatement à notre secrétariat.',
                                            'Your request will be sent immediately to our front desk.',
                                        )}
                                    </p>
                                    <dl className="mt-5 grid gap-4 sm:grid-cols-2">
                                        <div className="rounded-lg border border-border bg-card p-3.5">
                                            <dt className="text-xs text-muted-foreground">
                                                {t('Date & créneau', 'Date & slot')}
                                            </dt>
                                            <dd className="mt-1 font-mono text-sm font-semibold text-foreground tabular-nums">
                                                {date ? formatDate(date) : '—'} · {time || '—'}
                                            </dd>
                                        </div>
                                        <div className="rounded-lg border border-border bg-card p-3.5">
                                            <dt className="text-xs text-muted-foreground">
                                                {t('Priorité', 'Priority')}
                                            </dt>
                                            <dd className="mt-1">
                                                {isEmergency ? (
                                                    <Badge variant="destructive">
                                                        {t('Urgence médicale', 'Medical emergency')}
                                                    </Badge>
                                                ) : (
                                                    <Badge variant="secondary">
                                                        {t('Consultation standard', 'Standard appointment')}
                                                    </Badge>
                                                )}
                                            </dd>
                                        </div>
                                        <div className="rounded-lg border border-border bg-card p-3.5">
                                            <dt className="text-xs text-muted-foreground">
                                                {t('Propriétaire', 'Owner')}
                                            </dt>
                                            <dd className="mt-1 font-semibold text-foreground">{fullName || '—'}</dd>
                                            <dd className="mt-0.5 font-mono text-xs text-muted-foreground tabular-nums">
                                                {phone || '—'} {quartier ? `· ${quartier}` : ''}
                                            </dd>
                                            {email ? (
                                                <dd className="mt-0.5 text-xs text-muted-foreground">{email}</dd>
                                            ) : null}
                                        </div>
                                        <div className="rounded-lg border border-border bg-card p-3.5">
                                            <dt className="text-xs text-muted-foreground">
                                                {t('Animal & motif', 'Animal & reason')}
                                            </dt>
                                            <dd className="mt-1 font-semibold text-foreground">
                                                {animalName || '—'} ({species || '—'})
                                            </dd>
                                            <dd className="mt-0.5 text-xs text-muted-foreground">{reason || '—'}</dd>
                                        </div>
                                    </dl>
                                </div>
                            ) : null}
                        </div>

                        <div
                            className={cn(
                                'sticky z-20 -mx-5 -mb-5 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-b-[calc(var(--panel-radius)-1px)] border-t border-border bg-card/95 px-5 py-3.5 backdrop-blur sm:-mx-7 sm:-mb-7 sm:px-7 md:static md:mx-0 md:mb-0 md:rounded-none md:bg-transparent md:px-0 md:pb-0 md:pt-5 md:backdrop-blur-none',
                                embedded
                                    ? 'bottom-[calc(3.5rem+env(safe-area-inset-bottom))] md:bottom-auto'
                                    : 'bottom-0 md:bottom-auto',
                            )}
                        >
                            <div className="flex min-w-0 items-center gap-3">
                                {step === 2 ? (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setStep(1)}
                                        className="rounded-xl"
                                    >
                                        <ChevronLeft className="mr-1 size-4" />
                                        {t('Retour', 'Back')}
                                    </Button>
                                ) : step === 3 ? (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setStep(2)}
                                        className="rounded-xl"
                                    >
                                        <ChevronLeft className="mr-1 size-4" />
                                        {t('Modifier', 'Edit')}
                                    </Button>
                                ) : null}

                                <div className="min-w-0">
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                        {step === 1
                                            ? t('Votre sélection', 'Your selection')
                                            : step === 2
                                              ? t('Étape 2 / 3 · Coordonnées', 'Step 2 / 3 · Details')
                                              : t('Étape 3 / 3 · Confirmation', 'Step 3 / 3 · Confirmation')}
                                    </p>
                                    <p className="truncate font-mono text-xs font-semibold text-foreground tabular-nums">
                                        {date && time
                                            ? `${formatDate(date)} · ${time}${isEmergency ? ` · ${t('Urgence', 'Emergency')}` : ''}`
                                            : t('Choisissez une date et un créneau', 'Pick a date and time slot')}
                                    </p>
                                </div>
                            </div>

                            {step === 1 ? (
                                <Button
                                    key="btn-step-1"
                                    type="button"
                                    size="lg"
                                    onClick={goStep2}
                                    disabled={!date || !time}
                                    className="shrink-0 rounded-xl px-6"
                                >
                                    {t('Continuer', 'Continue')}
                                    <ChevronRight className="ml-1 size-4" />
                                </Button>
                            ) : step === 2 ? (
                                <Button
                                    key="btn-step-2"
                                    type="button"
                                    size="lg"
                                    onClick={goStep3}
                                    className="shrink-0 rounded-xl px-6"
                                >
                                    {t('Vérifier ma demande', 'Review request')}
                                    <ChevronRight className="ml-1 size-4" />
                                </Button>
                            ) : (
                                <Button
                                    key="btn-step-3"
                                    type="button"
                                    size="lg"
                                    onClick={() => void handleSubmit()}
                                    disabled={submitting}
                                    className="shrink-0 rounded-xl px-6"
                                >
                                    {submitting
                                        ? t('Envoi...', 'Sending...')
                                        : t('Confirmer le rendez-vous', 'Confirm appointment')}
                                </Button>
                            )}
                        </div>
                    </form>
                )}
            </CardContent>
        </Card>
    );
}
