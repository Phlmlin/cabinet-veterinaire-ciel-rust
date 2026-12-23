import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { router, usePage } from '@inertiajs/react';
import { useI18n } from '@/lib/i18n';
import type { SharedPageProps } from '@/types';
import { buildTourSections, type TourSection } from './tour-steps';
import { TourOverlay } from './TourOverlay';
import { TourMenu } from './TourMenu';
import { TOUR_AUTO_KEY, TOUR_SEEN_KEY } from './tour-preferences';

export const OPEN_MENU_EVENT = 'ciel-tour-open-sidebar';
const TOUR_ACTIVE_KEY = 'ciel-tour-active';

type TourValue = {
    sections: TourSection[];
    openMenu: () => void;
    startSection: (id: string) => void;
    stop: () => void;
    running: boolean;
};

const TourContext = createContext<TourValue>({
    sections: [],
    openMenu: () => {},
    startSection: () => {},
    stop: () => {},
    running: false,
});

export function useTour() {
    return useContext(TourContext);
}

export function TourProvider({ children }: { children: ReactNode }) {
    const { t } = useI18n();
    const { url, props } = usePage<SharedPageProps>();
    const pathname = url.split('?')[0] ?? '/';
    const user = props.auth?.user ?? null;
    const isStaff = props.auth?.isStaff ?? false;
    const isAdmin = props.auth?.isAdmin ?? false;

    const sections = useMemo(() => buildTourSections(t, { isStaff, isAdmin }), [t, isStaff, isAdmin]);

    const [menuOpen, setMenuOpen] = useState(false);
    const [sectionId, setSectionId] = useState<string | null>(() => {
        if (typeof window === 'undefined') return null;
        return window.sessionStorage.getItem(TOUR_ACTIVE_KEY);
    });
    const [index, setIndex] = useState(0);
    const [rect, setRect] = useState<DOMRect | null>(null);
    const direction = useRef(1);

    const section = sections.find((s) => s.id === sectionId) ?? null;
    const step = section?.steps[index] ?? null;

    const stop = useCallback(() => {
        setSectionId(null);
        setIndex(0);
        setRect(null);
        if (typeof window !== 'undefined') window.sessionStorage.removeItem(TOUR_ACTIVE_KEY);
    }, []);

    const startSection = useCallback(
        (id: string) => {
            const target = sections.find((s) => s.id === id);
            if (!target) return;
            setMenuOpen(false);
            direction.current = 1;
            setRect(null);
            setIndex(0);
            setSectionId(id);
            if (typeof window !== 'undefined') window.sessionStorage.setItem(TOUR_ACTIVE_KEY, id);
            if (pathname !== target.to) router.visit(target.to);
        },
        [pathname, sections],
    );

    const openMenu = useCallback(() => {
        stop();
        setMenuOpen(true);
    }, [stop]);

    const move = useCallback(
        (delta: number) => {
            if (!section) return;
            const next = index + delta;
            direction.current = delta >= 0 ? 1 : -1;
            if (next < 0) return;
            if (next >= section.steps.length) {
                stop();
                setMenuOpen(true);
                return;
            }
            setRect(null);
            setIndex(next);
        },
        [index, section, stop],
    );

    useEffect(() => {
        if (!section || !step) return;
        if (pathname !== section.to) return;
        if (!step.target) {
            setRect(null);
            return;
        }
        let cancelled = false;
        let timer: ReturnType<typeof setTimeout>;
        let follow: ReturnType<typeof setInterval>;
        const started = Date.now();

        if (step.target.includes('data-tour="nav:') && window.innerWidth < 1024) {
            window.dispatchEvent(new CustomEvent(OPEN_MENU_EVENT));
        }

        const tick = () => {
            if (cancelled) return;
            const el = document.querySelector<HTMLElement>(step.target!);
            if (el && el.offsetParent !== null) {
                el.scrollIntoView({ block: 'center', behavior: 'smooth' });
                setRect(el.getBoundingClientRect());
                follow = setInterval(() => {
                    if (!document.body.contains(el)) return;
                    setRect(el.getBoundingClientRect());
                }, 200);
                return;
            }
            if (Date.now() - started > 2500) {
                move(direction.current);
                return;
            }
            timer = setTimeout(tick, 120);
        };
        tick();

        return () => {
            cancelled = true;
            clearTimeout(timer);
            clearInterval(follow);
        };
    }, [section, step, pathname, move]);

    useEffect(() => {
        if (!user || !isStaff) return;
        if (pathname !== '/tableau-de-bord') return;
        if (typeof window === 'undefined') return;
        if (window.localStorage.getItem(TOUR_AUTO_KEY) === 'off') return;
        if (window.localStorage.getItem(TOUR_SEEN_KEY) === '1') return;
        window.localStorage.setItem(TOUR_SEEN_KEY, '1');
        setMenuOpen(true);
    }, [pathname, user, isStaff]);

    const value = useMemo<TourValue>(
        () => ({ sections, openMenu, startSection, stop, running: !!section }),
        [sections, openMenu, startSection, stop, section],
    );

    return (
        <TourContext.Provider value={value}>
            {children}
            <TourMenu open={menuOpen} onOpenChange={setMenuOpen} sections={sections} onPick={startSection} />
            {section && step && pathname === section.to ? (
                <TourOverlay
                    step={step}
                    rect={rect}
                    index={index}
                    total={section.steps.length}
                    sectionLabel={section.label}
                    onPrev={() => move(-1)}
                    onNext={() => move(1)}
                    onExit={stop}
                />
            ) : null}
        </TourContext.Provider>
    );
}
