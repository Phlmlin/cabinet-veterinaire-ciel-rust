import { Link, usePage } from '@inertiajs/react';
import { Menu, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useI18n } from '@/lib/i18n';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { useClinic, useClinicLocations, CLINIC_HOURS } from '@/lib/clinic';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { SharedPageProps } from '@/types';

function LangSwitch({ landing = false }: { landing?: boolean }) {
    const { lang, setLang } = useI18n();
    return (
        <div
            className={cn(
                'flex items-center rounded-lg border p-0.5 text-xs font-semibold',
                landing ? 'border-white/25 bg-white/10 text-white' : 'border-border bg-secondary text-muted-foreground',
            )}
        >
            {(['fr', 'en'] as const).map((l) => (
                <button
                    key={l}
                    type="button"
                    onClick={() => setLang(l)}
                    className={cn(
                        'rounded-md px-2 py-1 uppercase transition-colors duration-150 cursor-pointer',
                        lang === l
                            ? landing
                                ? 'bg-white text-[var(--brand-ink)]'
                                : 'bg-card text-foreground shadow-soft'
                            : landing
                              ? 'text-white/75 hover:text-white'
                              : 'text-muted-foreground hover:text-foreground',
                    )}
                >
                    {l}
                </button>
            ))}
        </div>
    );
}

export function SiteLayout({ children, landing = false }: { children: ReactNode; landing?: boolean }) {
    const { t, lang } = useI18n();
    const clinic = useClinic();
    const locations = useClinicLocations();
    const headerSubtitle = locations.length > 1 ? locations.map((l) => l.city).join(' · ') : clinic.clinic_city;
    const { url, props } = usePage<SharedPageProps>();
    const [open, setOpen] = useState(false);

    const pathname = url.split('?')[0] ?? '/';
    const user = props.auth?.user ?? null;
    const isStaff = props.auth?.isStaff ?? false;
    const accountHref = user ? (isStaff ? '/tableau-de-bord' : '/portail') : '/auth';
    const accountLabel = user
        ? isStaff
            ? t('Espace pro', 'Staff space')
            : t('Mon espace', 'My portal')
        : t('Connexion', 'Sign in');

    const nav = [
        { to: '/', label: t('Accueil', 'Home') },
        { to: '/services', label: t('Services', 'Services') },
        { to: '/rendez-vous', label: t('Rendez-vous', 'Appointments') },
        { to: '/contrats-suivi', label: t('Contrats', 'Contracts') },
        { to: '/a-propos', label: t('À propos', 'About') },
        { to: '/contact', label: t('Contact', 'Contact') },
    ] as const;

    return (
        <div className={cn('relative flex min-h-screen flex-col bg-background', landing && 'clinic-landing')}>
            <header className="sticky top-0 z-40 border-b border-border bg-card/95 shadow-soft backdrop-blur">
                <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
                    <Link href="/" className="flex items-center gap-2.5">
                        <BrandLogo size={38} className={landing ? 'ring-2 ring-white/25' : ''} />
                        <span className="leading-tight">
                            <span className="site-brand-title block text-sm font-semibold text-foreground sm:text-base">
                                {clinic.clinic_name}
                            </span>
                            <span className="site-brand-sub block text-xs text-muted-foreground">{headerSubtitle}</span>
                        </span>
                    </Link>

                    <nav className="hidden items-center gap-1 lg:flex">
                        {nav.map((n) => {
                            const active = n.to === '/' ? pathname === '/' : pathname === n.to;
                            return (
                                <Link
                                    key={n.to}
                                    href={n.to}
                                    aria-current={active ? 'page' : undefined}
                                    className={cn(
                                        'site-nav-link rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150',
                                        landing
                                            ? active
                                                ? 'bg-white/15 text-white font-semibold'
                                                : 'text-white/85 hover:bg-white/10 hover:text-white'
                                            : active
                                              ? 'bg-secondary text-foreground font-semibold'
                                              : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                                    )}
                                >
                                    {n.label}
                                </Link>
                            );
                        })}
                    </nav>

                    <div className="flex items-center gap-2.5">
                        <LangSwitch landing={landing} />
                        <Button asChild size="sm" variant="outline" className="site-login-btn hidden sm:inline-flex">
                            <Link href={accountHref}>{accountLabel}</Link>
                        </Button>
                        <Button
                            variant="outline"
                            size="icon"
                            className={cn(
                                'lg:hidden',
                                landing && 'border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white',
                            )}
                            onClick={() => setOpen((v) => !v)}
                            aria-label={t('Menu', 'Menu')}
                        >
                            {open ? <X className="size-4" /> : <Menu className="size-4" />}
                        </Button>
                    </div>
                </div>
                {open ? (
                    <nav className="max-h-[75dvh] overflow-y-auto border-t border-border bg-card px-4 py-3 shadow-card lg:hidden">
                        {nav.map((n) => (
                            <Link
                                key={n.to}
                                href={n.to}
                                onClick={() => setOpen(false)}
                                className="block rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
                            >
                                {n.label}
                            </Link>
                        ))}
                        <Link
                            href={accountHref}
                            onClick={() => setOpen(false)}
                            className="mt-1 block rounded-lg bg-primary px-3 py-2.5 text-center text-sm font-semibold text-primary-foreground"
                        >
                            {accountLabel}
                        </Link>
                    </nav>
                ) : null}
            </header>

            <main className="flex-1">{children}</main>

            <footer className="clinic-footer border-t border-border">
                <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 text-sm sm:px-6 md:grid-cols-3">
                    <div>
                        <div className="flex items-center gap-2.5">
                            <BrandLogo size={34} className="ring-1 ring-white/25" />
                            <p className="font-semibold text-foreground">{clinic.clinic_name}</p>
                        </div>
                        <div className="mt-3 space-y-2 text-muted-foreground">
                            {locations.map((loc) => (
                                <p key={loc.id}>
                                    <span className="font-medium text-foreground">{loc.city} :</span> {loc.address} (
                                    {loc.phone})
                                </p>
                            ))}
                        </div>
                        <p className="mt-2 font-mono text-xs text-muted-foreground tabular-nums">
                            {clinic.clinic_phone} · {clinic.clinic_phone2}
                        </p>
                        <p className="mt-1 text-muted-foreground">{clinic.clinic_vet}</p>
                    </div>
                    <div>
                        <p className="font-semibold text-foreground">{t('Horaires', 'Opening hours')}</p>
                        {CLINIC_HOURS.map((h) => (
                            <p key={h.fr} className="mt-1.5 text-muted-foreground">
                                {lang === 'fr' ? h.fr : h.en}
                            </p>
                        ))}
                    </div>

                    <div>
                        <p className="font-semibold text-foreground">{t('Navigation', 'Navigation')}</p>
                        <ul className="mt-1.5 space-y-1.5">
                            {nav.map((n) => (
                                <li key={n.to}>
                                    <Link
                                        href={n.to}
                                        className="text-muted-foreground transition-colors hover:text-foreground"
                                    >
                                        {n.label}
                                    </Link>
                                </li>
                            ))}
                            <li>
                                <Link
                                    href="/mentions-legales"
                                    className="text-muted-foreground transition-colors hover:text-foreground"
                                >
                                    {t('Mentions légales', 'Legal')}
                                </Link>
                            </li>
                        </ul>
                    </div>
                </div>
                <div className="border-t border-border px-4 py-5 text-center text-xs text-muted-foreground">
                    <p className="italic">« {clinic.clinic_tagline} »</p>
                    <p className="mt-2">
                        © {new Date().getFullYear()} {clinic.clinic_name} —{' '}
                        {t('Tous droits réservés', 'All rights reserved')}
                    </p>
                </div>
            </footer>
        </div>
    );
}
