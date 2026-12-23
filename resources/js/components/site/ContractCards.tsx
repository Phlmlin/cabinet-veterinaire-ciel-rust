import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { ArrowRight, Home, Scissors, Tractor } from 'lucide-react';
import { apiFetch } from '@/lib/http';
import { isValidGabonPhone } from '@/lib/validation';
import { useI18n } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type ContractType = 'ferme' | 'particulier' | 'toilettage';

export function ContractCards() {
    const { t } = useI18n();
    const [open, setOpen] = useState<ContractType | null>(null);
    const [fullName, setFullName] = useState('');
    const [phone, setPhone] = useState('');
    const [quartier, setQuartier] = useState('');
    const [message, setMessage] = useState('');
    const [website, setWebsite] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [errors, setErrors] = useState<{ fullName?: string; phone?: string }>({});

    const openContract = (type: ContractType) => {
        setFullName('');
        setPhone('');
        setQuartier('');
        setMessage('');
        setWebsite('');
        setErrors({});
        setOpen(type);
    };

    const contracts = [
        {
            key: 'ferme' as const,
            icon: Tractor,
            tag: t('Élevage', 'Livestock'),
            title: t('Contrat Ferme', 'Farm contract'),
            desc: t(
                'Suivi sanitaire des élevages : visites planifiées, vaccination du cheptel, déparasitage et conseils zootechniques.',
                'Livestock health follow-up: scheduled visits, herd vaccination, deworming and husbandry advice.',
            ),
        },
        {
            key: 'particulier' as const,
            icon: Home,
            tag: t('Famille', 'Household'),
            title: t('Contrat Particulier', 'Household contract'),
            desc: t(
                'Formule familiale : consultations de routine, rappels de vaccins, bilan annuel et tarif préférentiel sur les soins.',
                'Family plan: routine consultations, vaccine reminders, annual check-up and preferential care pricing.',
            ),
        },
        {
            key: 'toilettage' as const,
            icon: Scissors,
            tag: t('Hygiène & pelage', 'Coat care'),
            title: t('Contrat Toilettage', 'Grooming contract'),
            desc: t(
                "Séances régulières de toilettage, bain traitant, coupe des griffes et contrôle dermatologique de l'animal.",
                'Regular grooming sessions, medicated bath, nail trimming and skin check-ups.',
            ),
        },
    ];

    const onSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (!open) return;
        const nextErrors: { fullName?: string; phone?: string } = {};
        if (fullName.trim().length < 2) {
            nextErrors.fullName = t(
                'Indiquez votre nom complet (2 caractères minimum).',
                'Enter your full name (2 characters minimum).',
            );
        }
        if (!isValidGabonPhone(phone)) {
            nextErrors.phone = t(
                'Format gabonais attendu : +241 XX XX XX XX ou 0X XX XX XX.',
                'Expected Gabon format: +241 XX XX XX XX or 0X XX XX XX.',
            );
        }
        setErrors(nextErrors);
        if (nextErrors.fullName || nextErrors.phone) return;

        setSubmitting(true);
        try {
            const res = await apiFetch('/contrats-suivi', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({
                    contract_type: open,
                    full_name: fullName.trim(),
                    phone: phone.trim(),
                    quartier: quartier.trim(),
                    message: message.trim(),
                    website,
                }),
            });
            if (!res.ok) {
                const payload = (await res.json().catch(() => null)) as { code?: string; message?: string } | null;
                if (res.status === 429 || payload?.code === 'TROP_DE_DEMANDES') {
                    toast.error(
                        t(
                            'Trop de demandes pour ce numéro. Réessayez plus tard.',
                            'Too many requests for this number.',
                        ),
                    );
                } else {
                    toast.error(t('Vérifiez les informations saisies.', 'Please check the information entered.'));
                }
                return;
            }
            toast.success(t('Demande de contrat envoyée.', 'Contract request sent.'));
            setOpen(null);
        } catch {
            toast.error(t('Vérifiez les informations saisies.', 'Please check the information entered.'));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <>
            <div className="grid gap-5 md:grid-cols-3">
                {contracts.map((c) => (
                    <Card
                        key={c.key}
                        className="group flex flex-col transition-all duration-150 hover:-translate-y-0.5 hover:border-primary/40"
                    >
                        <CardHeader className="pb-4">
                            <div className="flex items-center justify-between gap-3">
                                <span className="flex size-11 items-center justify-center rounded-xl border border-primary/15 bg-accent text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                                    <c.icon className="size-5" />
                                </span>
                                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                                    {c.tag}
                                </span>
                            </div>
                            <CardTitle className="mt-4 text-lg font-semibold">{c.title}</CardTitle>
                            <CardDescription className="mt-1.5 leading-relaxed">{c.desc}</CardDescription>
                        </CardHeader>
                        <CardContent className="mt-auto pt-2">
                            <Button
                                variant="outline"
                                className="w-full justify-between rounded-xl border-border transition-colors duration-150 group-hover:border-primary/40 group-hover:bg-accent/50"
                                onClick={() => openContract(c.key)}
                            >
                                <span>{t('Demander ce contrat', 'Request this contract')}</span>
                                <ArrowRight className="size-4 text-primary" />
                            </Button>
                        </CardContent>
                    </Card>
                ))}
            </div>

            <Dialog open={open !== null} onOpenChange={(v) => !v && setOpen(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {t('Demande de contrat', 'Contract request')} —{' '}
                            {contracts.find((c) => c.key === open)?.title}
                        </DialogTitle>
                        <DialogDescription>
                            {t(
                                'Nous vous rappelons pour finaliser votre contrat.',
                                'We will call you back to finalise your contract.',
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    <form className="grid gap-4" onSubmit={(e) => void onSubmit(e)} noValidate>
                        <input
                            tabIndex={-1}
                            autoComplete="off"
                            aria-hidden="true"
                            className="hidden"
                            value={website}
                            onChange={(e) => setWebsite(e.target.value)}
                        />
                        <div className="grid gap-1.5">
                            <Label htmlFor="ct-nom">{t('Nom complet', 'Full name')}</Label>
                            <Input
                                id="ct-nom"
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                aria-invalid={!!errors.fullName}
                            />
                            {errors.fullName ? <p className="text-xs text-destructive">{errors.fullName}</p> : null}
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="ct-tel">{t('Téléphone (Gabon)', 'Phone (Gabon)')}</Label>
                            <Input
                                id="ct-tel"
                                placeholder="+241 07 71 72 909"
                                className="font-mono tabular-nums"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                aria-invalid={!!errors.phone}
                            />
                            {errors.phone ? <p className="text-xs text-destructive">{errors.phone}</p> : null}
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="ct-q">{t('Quartier', 'Neighbourhood')}</Label>
                            <Input
                                id="ct-q"
                                placeholder="Owendo, Akournam..."
                                value={quartier}
                                onChange={(e) => setQuartier(e.target.value)}
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="ct-msg">{t('Message', 'Message')}</Label>
                            <Textarea
                                id="ct-msg"
                                rows={3}
                                value={message}
                                onChange={(e) => setMessage(e.target.value)}
                            />
                        </div>
                        <Button
                            type="submit"
                            disabled={submitting}
                            className="rounded-xl transition-colors duration-150"
                        >
                            {submitting ? t('Envoi...', 'Sending...') : t('Envoyer', 'Send')}
                        </Button>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
