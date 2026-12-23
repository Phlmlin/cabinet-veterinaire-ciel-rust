import { Head } from '@inertiajs/react';
import { ClipboardCheck, HeartHandshake, ShieldCheck, Stethoscope } from 'lucide-react';
import { SiteLayout } from '@/components/site/SiteLayout';
import { useI18n } from '@/lib/i18n';
import { useClinic } from '@/lib/clinic';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function AboutPage() {
    const { t } = useI18n();
    const clinic = useClinic();

    const values = [
        {
            icon: ShieldCheck,
            title: t('Transparence des tarifs', 'Transparent pricing'),
            desc: t(
                'Les tarifs en francs CFA sont annoncés clairement avant chaque acte.',
                'Pricing in CFA francs is communicated clearly before every procedure.',
            ),
        },
        {
            icon: Stethoscope,
            title: t('Disponibilité urgences', 'Emergency availability'),
            desc: t(
                'Prise en charge prioritaire des urgences, y compris hors créneau habituel.',
                'Priority handling for emergencies, including outside regular slots.',
            ),
        },
        {
            icon: HeartHandshake,
            title: t('Bien-être & pédagogie', 'Welfare & education'),
            desc: t(
                'Respect du bien-être animal et conseils clairs pour accompagner les propriétaires.',
                'Respect for animal welfare and clear guidance to support pet owners.',
            ),
        },
    ];

    return (
        <SiteLayout>
            <Head title="À propos — Cabinet Vétérinaire CIEL, Owendo" />
            <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
                <div className="mb-8 border-b border-border pb-6">
                    <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                        {t('Le cabinet', 'The clinic')}
                    </p>
                    <h1 className="page-title mt-1.5">{t('À propos du cabinet', 'About the clinic')}</h1>
                    <p className="mt-2.5 text-sm font-medium text-primary italic">« {clinic.clinic_tagline} »</p>
                </div>

                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2.5 text-base">
                            <span className="flex size-8 items-center justify-center rounded-lg bg-accent text-primary">
                                <ClipboardCheck className="size-4" />
                            </span>
                            {t('Notre approche vétérinaire', 'Our veterinary approach')}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
                        <p>
                            {t(
                                `Installé à ${clinic.clinic_address}${clinic.clinic_landmark ? ` (${clinic.clinic_landmark})` : ''} (${clinic.clinic_city}), le ${clinic.clinic_name} accompagne les familles de l'Estuaire. Les consultations sont assurées par le ${clinic.clinic_vet} : toilettage, suivi sanitaire, hospitalisation, chirurgie générale et vente d'accessoires.`,
                                `Located at ${clinic.clinic_address}${clinic.clinic_landmark ? ` (${clinic.clinic_landmark})` : ''} (${clinic.clinic_city}), ${clinic.clinic_name} supports families across the Estuaire province. Consultations are led by ${clinic.clinic_vet}: grooming, health follow-up, hospitalisation, general surgery and accessory sales.`,
                            )}
                        </p>
                        <p>
                            {t(
                                "Nous croyons qu'un bon suivi commence par un dossier clair : à chaque visite, les constantes de l'animal — poids, température, régime — sont relevées et conservées pour mesurer son évolution.",
                                "We believe good care starts with a clear record: at every visit the animal's vitals — weight, temperature, diet — are recorded and kept to track progress.",
                            )}
                        </p>
                        <p>
                            {t(
                                "Le cabinet propose également trois formules de contrat (Ferme, Particulier, Toilettage) pour lisser les coûts et planifier les interventions sur l'année.",
                                'The clinic also offers three contract plans (Farm, Household, Grooming) to spread costs and plan interventions across the year.',
                            )}
                        </p>
                    </CardContent>
                </Card>

                <h2 className="section-title mt-10">{t('Nos valeurs', 'Our values')}</h2>
                <div className="mt-5 grid gap-5 sm:grid-cols-3">
                    {values.map((v) => (
                        <Card key={v.title}>
                            <CardHeader className="pb-2">
                                <span className="flex size-9 items-center justify-center rounded-lg bg-accent text-primary">
                                    <v.icon className="size-4" />
                                </span>
                                <CardTitle className="mt-2.5 text-base">{v.title}</CardTitle>
                            </CardHeader>
                            <CardContent className="text-sm leading-relaxed text-muted-foreground">
                                {v.desc}
                            </CardContent>
                        </Card>
                    ))}
                </div>
            </div>
        </SiteLayout>
    );
}
