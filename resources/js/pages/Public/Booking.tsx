import { Head, usePage } from '@inertiajs/react';
import { Clock, MapPin, Phone, Siren } from 'lucide-react';
import { SiteLayout } from '@/components/site/SiteLayout';
import { AppointmentForm } from '@/components/site/AppointmentForm';
import { useI18n } from '@/lib/i18n';
import { CLINIC_HOURS, useClinic, useClinicLocations } from '@/lib/clinic';

export default function BookingPage() {
    const { t, lang } = useI18n();
    const clinic = useClinic();
    const locations = useClinicLocations();
    const { url } = usePage();
    const searchStr = url.split('?')[1] ?? '';
    const params = new URLSearchParams(searchStr);
    const urgenceParam = params.get('urgence');
    const urgence = urgenceParam === '1' || urgenceParam === 'true';

    return (
        <SiteLayout>
            <Head title={`${t('Prendre rendez-vous', 'Book an appointment')} — ${clinic.clinic_name}`} />
            <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
                <div className="mb-8 flex flex-col gap-4 border-b border-border pb-6 lg:flex-row lg:items-end lg:justify-between">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                            {t('Rendez-vous en ligne', 'Online booking')}
                        </p>
                        <h1 className="page-title mt-1">{t('Prendre rendez-vous', 'Book an appointment')}</h1>
                        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
                            {t(
                                'Sélectionnez un jour ouvré et un créneau disponible en direct, sans création de compte préalable.',
                                'Pick an open day and a live available slot without creating an account first.',
                            )}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2.5 text-xs">
                        {locations.map((loc) => (
                            <span
                                key={loc.id}
                                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-muted-foreground shadow-soft"
                            >
                                <MapPin className="size-3.5 text-primary" />
                                {loc.city} · {loc.address}
                            </span>
                        ))}
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 font-mono text-muted-foreground tabular-nums shadow-soft">
                            <Clock className="size-3.5 text-primary" />
                            {CLINIC_HOURS.map((h) => (lang === 'fr' ? h.fr : h.en)).join(' · ')}
                        </span>
                        <a
                            href={`tel:${clinic.clinic_phone.replace(/\s+/g, '')}`}
                            className="inline-flex items-center gap-1.5 rounded-full border border-destructive/25 bg-destructive/10 px-3 py-1.5 font-mono font-semibold text-destructive tabular-nums transition-colors hover:bg-destructive/15"
                        >
                            <Siren className="size-3.5" />
                            <Phone className="size-3.5" />
                            {clinic.clinic_phone}
                        </a>
                    </div>
                </div>

                <AppointmentForm defaultEmergency={urgence} />
            </div>
        </SiteLayout>
    );
}
