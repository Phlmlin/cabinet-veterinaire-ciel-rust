import { Head } from '@inertiajs/react';
import { SiteLayout } from '@/components/site/SiteLayout';
import { useI18n } from '@/lib/i18n';
import { useClinic, useClinicLocations } from '@/lib/clinic';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function LegalPage() {
    const { t } = useI18n();
    const clinic = useClinic();
    const locations = useClinicLocations();
    const addressesText = locations.map((l) => `${l.name} (${l.address}, ${l.city}, Tél. ${l.phone})`).join(' · ');
    const sections = [
        {
            title: t('Éditeur', 'Publisher'),
            body: `${clinic.clinic_name} — ${addressesText}. Tél. ${clinic.clinic_phone} / ${clinic.clinic_phone2}. ${t('Vétérinaire', 'Veterinarian')} : ${clinic.clinic_vet}.`,
        },
        {
            title: t('Données personnelles', 'Personal data'),
            body: t(
                "Les informations transmises via les formulaires (nom, téléphone, quartier, animal, motif) servent uniquement à la gestion des rendez-vous et du dossier médical de l'animal. Elles ne sont ni vendues ni transmises à des tiers.",
                "Information submitted through the forms (name, phone, neighbourhood, animal, reason) is used solely to manage appointments and the animal's medical record. It is never sold or shared with third parties.",
            ),
        },
        {
            title: t('Paiements', 'Payments'),
            body: t(
                "Aucun paiement n'est effectué en ligne. Les règlements se font au cabinet, en francs CFA (XAF).",
                'No payment is made online. Payments are settled at the clinic, in CFA francs (XAF).',
            ),
        },
        {
            title: t('Responsabilité', 'Liability'),
            body: t(
                'Une demande de rendez-vous envoyée depuis le site ne vaut pas confirmation. Seul le cabinet confirme le créneau.',
                'An appointment request sent from the website is not a confirmation. Only the clinic confirms the slot.',
            ),
        },
    ];

    return (
        <SiteLayout>
            <Head title="Mentions légales — Cabinet Vétérinaire CIEL" />
            <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
                <div className="mb-8 border-b border-border pb-6">
                    <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                        {t('Informations réglementaires', 'Regulatory information')}
                    </p>
                    <h1 className="page-title mt-1.5">{t('Mentions légales', 'Legal notice')}</h1>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                    {sections.map((s) => (
                        <Card key={s.title}>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-base">{s.title}</CardTitle>
                            </CardHeader>
                            <CardContent className="text-sm leading-relaxed text-muted-foreground">
                                {s.body}
                            </CardContent>
                        </Card>
                    ))}
                </div>
            </div>
        </SiteLayout>
    );
}
