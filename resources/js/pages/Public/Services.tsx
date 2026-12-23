import { Head } from '@inertiajs/react';
import { Scissors, ShieldPlus, BedDouble, Slice, ShoppingBag } from 'lucide-react';
import { SiteLayout } from '@/components/site/SiteLayout';
import { useI18n } from '@/lib/i18n';
import { useClinic } from '@/lib/clinic';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function ServicesPage() {
    const { t } = useI18n();
    const clinic = useClinic();

    const services = [
        {
            icon: Scissors,
            title: t('Toilettage', 'Grooming'),
            desc: t(
                'Bain traitant, tonte, coupe des griffes et contrôle de la peau et du pelage.',
                'Medicated bath, clipping, nail trimming and skin and coat check.',
            ),
        },
        {
            icon: ShieldPlus,
            title: t('Suivi sanitaire', 'Health follow-up'),
            desc: t(
                'Vaccinations, déparasitage, visites de contrôle et carnet de santé tenu à jour.',
                'Vaccinations, deworming, check-up visits and an up-to-date health record.',
            ),
        },
        {
            icon: BedDouble,
            title: t('Hospitalisation', 'Hospitalisation'),
            desc: t(
                'Surveillance et soins continus de votre animal au cabinet le temps nécessaire.',
                'Continuous monitoring and care for your animal at the clinic for as long as needed.',
            ),
        },
        {
            icon: Slice,
            title: t('Chirurgie générale', 'General surgery'),
            desc: t(
                'Stérilisations, sutures et interventions chirurgicales courantes en salle propre.',
                'Sterilisations, sutures and routine surgical procedures in a clean room.',
            ),
        },
        {
            icon: ShoppingBag,
            title: t("Vente d'accessoires", 'Accessory sales'),
            desc: t(
                'Colliers, laisses, alimentation, antiparasitaires et accessoires pour vos animaux.',
                'Collars, leashes, food, antiparasitics and accessories for your animals.',
            ),
        },
    ];

    return (
        <SiteLayout>
            <Head title="Services vétérinaires — Cabinet Vétérinaire CIEL Owendo" />
            <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
                <div className="mb-10 border-b border-border pb-6">
                    <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                        {t('Soins & prestations', 'Care & services')}
                    </p>
                    <h1 className="page-title mt-1.5">{t('Nos services', 'Our services')}</h1>
                    <p className="mt-2.5 max-w-2xl text-sm text-muted-foreground sm:text-base">
                        {t(
                            'Une prise en charge complète pour vos animaux de compagnie à Owendo.',
                            'Complete care for your pets in Owendo.',
                        )}
                    </p>
                    <p className="mt-3 max-w-2xl text-sm font-medium text-primary italic">
                        « {clinic.clinic_tagline} »
                    </p>
                </div>

                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                    {services.map((s) => (
                        <Card key={s.title} className="flex flex-col transition-shadow duration-150 hover:shadow-md">
                            <CardHeader>
                                <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-primary">
                                    <s.icon className="size-5" />
                                </span>
                                <CardTitle className="mt-3 text-base">{s.title}</CardTitle>
                            </CardHeader>
                            <CardContent className="text-sm leading-relaxed text-muted-foreground">
                                {s.desc}
                            </CardContent>
                        </Card>
                    ))}
                </div>
            </div>
        </SiteLayout>
    );
}
