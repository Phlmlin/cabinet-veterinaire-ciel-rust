import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { TourStep } from './tour-steps';

const PAD = 8;

export function TourOverlay({
    step,
    rect,
    index,
    total,
    sectionLabel,
    onPrev,
    onNext,
    onExit,
}: {
    step: TourStep;
    rect: DOMRect | null;
    index: number;
    total: number;
    sectionLabel: string;
    onPrev: () => void;
    onNext: () => void;
    onExit: () => void;
}) {
    const { t } = useI18n();
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onExit();
            if (e.key === 'ArrowRight') onNext();
            if (e.key === 'ArrowLeft') onPrev();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onExit, onNext, onPrev]);

    if (!mounted) return null;

    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const spotlight = rect
        ? {
              top: Math.max(rect.top - PAD, 4),
              left: Math.max(rect.left - PAD, 4),
              width: Math.min(rect.width + PAD * 2, window.innerWidth - 8),
              height: rect.height + PAD * 2,
          }
        : null;

    let bubbleStyle: React.CSSProperties = {};
    if (!spotlight || isMobile) {
        bubbleStyle = spotlight
            ? { left: 12, right: 12, bottom: 16 }
            : { left: '50%', top: '50%', transform: 'translate(-50%, -50%)', width: 'min(92vw, 26rem)' };
    } else {
        const width = 360;
        const below = spotlight.top + spotlight.height + 12;
        const fitsBelow = below + 200 < window.innerHeight;
        bubbleStyle = {
            width,
            left: Math.min(Math.max(spotlight.left, 12), window.innerWidth - width - 12),
            top: fitsBelow ? below : undefined,
            bottom: fitsBelow ? undefined : window.innerHeight - spotlight.top + 12,
        };
    }

    return createPortal(
        <div
            className="fixed inset-0 z-[100]"
            role="dialog"
            aria-modal="true"
            aria-label={t('Visite guidée', 'Guided tour')}
        >
            {spotlight ? (
                <div
                    className="pointer-events-none absolute rounded-xl ring-2 ring-primary transition-all duration-200"
                    style={{
                        ...spotlight,
                        boxShadow: '0 0 0 9999px var(--tour-scrim)',
                    }}
                />
            ) : (
                <div className="absolute inset-0 bg-scrim" onClick={onExit} />
            )}

            <div
                className={cn('absolute clinic-panel p-4', !spotlight || isMobile ? '' : 'max-w-[92vw]')}
                style={bubbleStyle}
            >
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">{sectionLabel}</p>
                        <p className="mt-0.5 font-semibold">{step.title}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onExit}
                        aria-label={t('Quitter la visite', 'Exit tour')}
                        className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
                    >
                        <X className="size-4" />
                    </button>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">{step.body}</p>
                <div className="mt-4 flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">
                        {index + 1} / {total}
                    </span>
                    <div className="flex gap-2">
                        <Button size="sm" variant="ghost" onClick={onExit}>
                            {t('Quitter', 'Exit')}
                        </Button>
                        <Button size="sm" variant="outline" onClick={onPrev} disabled={index === 0}>
                            {t('Précédent', 'Back')}
                        </Button>
                        <Button size="sm" onClick={onNext}>
                            {index + 1 === total ? t('Terminer', 'Finish') : t('Suivant', 'Next')}
                        </Button>
                    </div>
                </div>
            </div>
        </div>,
        document.body,
    );
}
