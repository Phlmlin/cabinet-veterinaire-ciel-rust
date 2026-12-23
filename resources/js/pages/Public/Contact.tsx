import { Head } from '@inertiajs/react';
import { MapPin, Phone, Clock, Stethoscope } from 'lucide-react';
import { SiteLayout } from '@/components/site/SiteLayout';
import { useI18n } from '@/lib/i18n';
import { useClinic, CLINIC_HOURS } from '@/lib/clinic';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function ContactPage() {
    const { t, lang } = useI18n();
    const clinic = useClinic();

    const items = [
        {
            icon: MapPin,
            title: t('Adresse', 'Address'),
            value: `${clinic.clinic_address}${clinic.clinic_landmark ? ` — ${clinic.clinic_landmark}` : ''}. ${clinic.clinic_city}`,
        },
        {
            icon: Phone,
            title: t('Téléphones', 'Phone'),
            value: `${clinic.clinic_phone} · ${clinic.clinic_phone2}`,
        },
        { icon: Stethoscope, title: t('Vétérinaire', 'Veterinarian'), value: clinic.clinic_vet },
        {
            icon: Clock,
            title: t('Horaires', 'Opening hours'),
            value: CLINIC_HOURS.map((h) => (lang === 'fr' ? h.fr : h.en)).join(' · '),
        },
    ];

    return (
        <SiteLayout>
            <Head title="Contact — Cabinet Vétérinaire CIEL, Owendo" />
            <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
                <div className="mb-8 border-b border-border pb-6">
                    <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                        {t('Coordonnées', 'Contact details')}
                    </p>
                    <h1 className="page-title mt-1.5">{t('Nous contacter', 'Contact us')}</h1>
                    <p className="mt-2.5 text-sm text-muted-foreground sm:text-base">
                        {t(
                            "Pour une urgence, appelez directement le cabinet. Pour un rendez-vous, utilisez le formulaire de la page d'accueil.",
                            'For an emergency, call the clinic directly. For an appointment, use the form on the home page.',
                        )}
                    </p>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                    {items.map((i) => (
                        <Card key={i.title}>
                            <CardHeader className="pb-2">
                                <CardTitle className="flex items-center gap-2.5 text-base">
                                    <span className="flex size-8 items-center justify-center rounded-lg bg-accent text-primary">
                                        <i.icon className="size-4" />
                                    </span>
                                    {i.title}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="text-sm leading-relaxed text-muted-foreground">
                                {i.value}
                            </CardContent>
                        </Card>
                    ))}
                </div>
                <p className="mt-8 rounded-[var(--panel-radius)] border border-primary/20 bg-accent/60 px-5 py-4 text-sm font-medium text-accent-foreground italic">
                    « {clinic.clinic_tagline} »
                </p>
            </div>
        </SiteLayout>
    );
}
