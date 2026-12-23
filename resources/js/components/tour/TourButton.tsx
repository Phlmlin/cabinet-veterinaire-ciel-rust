import { Compass } from 'lucide-react';
import { usePage } from '@inertiajs/react';
import { useI18n } from '@/lib/i18n';
import { useTour } from './TourProvider';

export function TourButton() {
    const { t } = useI18n();
    const { sections, openMenu, startSection, running } = useTour();
    const { url } = usePage();
    const pathname = url.split('?')[0] ?? '/';

    const handleClick = () => {
        const current = sections.find((s) => s.to === pathname);
        if (current) startSection(current.id);
        else openMenu();
    };

    if (running) return null;

    return (
        <button
            type="button"
            data-tour="tour-button"
            onClick={handleClick}
            aria-label={t('Visite guidée', 'Guided tour')}
            title={t('Lancer la visite guidée', 'Start the guided tour')}
            className="no-print fixed bottom-[4.5rem] right-4 z-40 flex items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-lg transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:bottom-5 md:right-5 cursor-pointer"
        >
            <Compass className="size-5" />
            <span className="hidden sm:inline">{t('Visite guidée', 'Guided tour')}</span>
        </button>
    );
}
