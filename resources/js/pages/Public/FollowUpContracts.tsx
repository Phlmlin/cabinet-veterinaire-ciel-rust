import { Head } from '@inertiajs/react';
import { SiteLayout } from '@/components/site/SiteLayout';
import { ContractCards } from '@/components/site/ContractCards';
import { useI18n } from '@/lib/i18n';

export default function FollowUpContractsPage() {
    const { t } = useI18n();

    return (
        <SiteLayout>
            <Head title="Contrats de suivi — Cabinet Vétérinaire CIEL Owendo" />
            <div className="mx-auto max-w-6xl px-4 py-10">
                <div className="mb-8 border-b border-border pb-6">
                    <h1 className="page-title">{t('Contrats de suivi sanitaire', 'Health follow-up contracts')}</h1>
                    <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
                        {t(
                            "Des formules adaptées aux élevages et fermes, aux particuliers et au toilettage régulier à Owendo et dans l'Estuaire.",
                            'Plans tailored for farms and livestock, private owners, and regular grooming in Owendo and Estuaire.',
                        )}
                    </p>
                </div>

                <ContractCards />
            </div>
        </SiteLayout>
    );
}
