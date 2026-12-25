import { Head, Link } from '@inertiajs/react';
import { MapPin, Phone, Clock, Stethoscope, CalendarPlus } from 'lucide-react';
import { SiteLayout } from '@/components/site/SiteLayout';
import { useI18n } from '@/lib/i18n';
import { useClinic, useClinicLocations, CLINIC_HOURS } from '@/lib/clinic';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function ContactPage() {
    const { t, lang } = useI18n();
    const clinic = useClinic();
    const locations = useClinicLocations();

    const items = [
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
            <Head title={`${t('Contact', 'Contact')} — ${clinic.clinic_name}`} />
            <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
                <div className="mb-8 border-b border-border pb-6">
                    <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                        {t('Coordonnées', 'Contact details')}
                    </p>
                    <h1 className="page-title mt-1.5">{t('Nous contacter', 'Contact us')}</h1>
                    <p className="mt-2.5 text-sm text-muted-foreground sm:text-base">
                        {t(
                            'Pour une urgence, appelez directement le cabinet. Pour un rendez-vous, choisissez votre cabinet en ligne.',
                            'For an emergency, call the clinic directly. For an appointment, select your branch online.',
                        )}
                    </p>
                </div>

                <h2 className="section-title mb-4">{t('Nos adresses', 'Our addresses')}</h2>
                <div className="grid gap-5 sm:grid-cols-2">
                    {locations.map((loc) => (
                        <Card key={loc.id}>
                            <CardHeader className="pb-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <CardTitle className="flex items-center gap-2.5 text-base">
                                        <span className="flex size-8 items-center justify-center rounded-lg bg-accent text-primary">
                                            <MapPin className="size-4" />
                                        </span>
                                        {loc.name}
                                    </CardTitle>
                                    <Badge variant="outline">
                                        {loc.city} · {loc.province}
                                    </Badge>
                                </div>
                            </CardHeader>
                            <CardContent className="space-y-2.5 text-sm leading-relaxed text-muted-foreground">
                                <p>{loc.address}</p>
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                    <a
                                        href={`tel:${loc.phone.replace(/\s+/g, '')}`}
                                        className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-primary tabular-nums hover:underline"
                                    >
                                        <Phone className="size-3.5" />
                                        {loc.phone}
                                    </a>
                                    {loc.booking_open ? (
                                        <Button asChild size="sm" variant="outline" className="h-7 gap-1 text-xs">
                                            <Link href="/rendez-vous">
                                                <CalendarPlus className="size-3.5" />
                                                {t('Prendre RDV', 'Book')}
                                            </Link>
                                        </Button>
                                    ) : null}
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>

                <div className="mt-6 grid gap-5 sm:grid-cols-3">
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
