import { Head, Link } from '@inertiajs/react';
import { useI18n } from '@/lib/i18n';

export default function ErrorPage({ status }: { status?: number }) {
    const { t } = useI18n();
    const code = status ?? 500;
    const is404 = code === 404;

    return (
        <div className="flex min-h-screen items-center justify-center auth-surface px-4">
            <Head title={`${code} — Cabinet Vétérinaire CIEL`} />
            <div className="clinic-panel w-full max-w-md p-6 text-center">
                <h1 className="font-mono text-6xl font-bold text-foreground">{code}</h1>
                <h2 className="mt-4 text-xl font-semibold text-foreground">
                    {is404
                        ? t('Page introuvable', 'Page not found')
                        : t('Cette page n’a pas pu se charger', 'Something went wrong')}
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                    {is404
                        ? t("Cette page n'existe pas ou a été déplacée.", 'This page does not exist or has been moved.')
                        : t(
                              'Une erreur est survenue. Vous pouvez réessayer ou revenir à l’accueil.',
                              'An error occurred. You can try again or go back home.',
                          )}
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                    <Link
                        href="/"
                        className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                    >
                        {t("Retour à l'accueil", 'Back home')}
                    </Link>
                </div>
            </div>
        </div>
    );
}
