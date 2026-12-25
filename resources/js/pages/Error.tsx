import { Head, Link, router, usePage } from '@inertiajs/react';
import { useI18n } from '@/lib/i18n';
import type { SharedPageProps } from '@/types';

type ErrorPageProps = Partial<SharedPageProps> & {
    status?: number;
    error?: {
        status?: number;
        message?: string;
    };
};

export default function ErrorPage({ status, error }: ErrorPageProps) {
    const { t } = useI18n();
    const { props } = usePage<ErrorPageProps>();
    const code = error?.status ?? status ?? 500;
    const is404 = code === 404;
    const is403 = code === 403;
    const isAuthenticated = Boolean(props.auth?.user);

    const heading = is404
        ? t('Page introuvable', 'Page not found')
        : is403
          ? t('Accès refusé', 'Access denied')
          : t('Cette page n’a pas pu se charger', 'Something went wrong');

    const customMessage = error?.message?.trim();
    const defaultMessage = is404
        ? t("Cette page n'existe pas ou a été déplacée.", 'This page does not exist or has been moved.')
        : is403
          ? t(
                "Vous n'avez pas les autorisations nécessaires pour accéder à cette ressource.",
                'You do not have permission to access this resource.',
            )
          : t(
                'Une erreur est survenue. Vous pouvez réessayer ou revenir à l’accueil.',
                'An error occurred. You can try again or go back home.',
            );
    const description = is403 && customMessage && !/^forbidden$/i.test(customMessage) ? customMessage : defaultMessage;

    return (
        <div className="flex min-h-screen items-center justify-center auth-surface px-4">
            <Head title={`${code} — Cabinet Vétérinaire CIEL`} />
            <div className="clinic-panel w-full max-w-md p-6 text-center">
                <h1 className="font-mono text-6xl font-bold text-foreground">{code}</h1>
                <h2 className="mt-4 text-xl font-semibold text-foreground">{heading}</h2>
                <p className="mt-2 text-sm text-muted-foreground">{description}</p>
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                    <Link
                        href="/"
                        className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                    >
                        {t("Retour à l'accueil", 'Back home')}
                    </Link>
                    {isAuthenticated ? (
                        <button
                            type="button"
                            onClick={() => router.post('/auth/logout')}
                            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
                        >
                            {t('Se déconnecter', 'Sign out')}
                        </button>
                    ) : null}
                </div>
            </div>
        </div>
    );
}
