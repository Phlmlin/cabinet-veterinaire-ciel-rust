import { useEffect, useState, type ReactNode } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import { BrandLogo } from '@/components/brand/BrandLogo';
import {
    LayoutDashboard,
    CalendarDays,
    Users,
    PawPrint,
    ReceiptText,
    Wallet,
    Boxes,
    ShoppingCart,
    BarChart3,
    UserCog,
    User,
    Settings,
    ScrollText,
    FileSignature,
    LogOut,
    Menu,
    CalendarClock,
    CalendarPlus,
    BadgeCheck,
    Building2,
    ChevronRight,
    Syringe,
    MoreHorizontal,
    Plus,
    Bell,
    Search,
    X,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { TourButton } from '@/components/tour/TourButton';
import { OPEN_MENU_EVENT, TourProvider } from '@/components/tour/TourProvider';
import { toast } from 'sonner';
import type { SharedPageProps } from '@/types';

function AppShellInner({
    eyebrow,
    title,
    description,
    actions,
    children,
}: {
    eyebrow?: string;
    title: string;
    description?: string;
    actions?: ReactNode;
    children: ReactNode;
}) {
    const { t, lang, setLang } = useI18n();
    const { url, props } = usePage<SharedPageProps>();
    const isAdmin = props.auth?.isAdmin ?? false;
    const isStaff = props.auth?.isStaff ?? false;
    const user = props.auth?.user ?? null;
    const profile = props.auth?.profile ?? null;
    const status = props.status ?? null;

    const [open, setOpen] = useState(false);
    const [moreOpen, setMoreOpen] = useState(false);
    const [notifOpen, setNotifOpen] = useState(false);
    const [navFilter, setNavFilter] = useState('');
    const [searchFocused, setSearchFocused] = useState(false);

    useEffect(() => {
        if (status) toast.success(status);
    }, [status]);

    useEffect(() => {
        const openSidebar = () => setOpen(true);
        window.addEventListener(OPEN_MENU_EVENT, openSidebar);
        return () => window.removeEventListener(OPEN_MENU_EVENT, openSidebar);
    }, []);

    const [pathname, searchStr] = url.split('?');
    const searchParams = new URLSearchParams(searchStr ?? '');
    const currentVue = searchParams.get('vue') ?? undefined;

    const unseen = props.unseen ?? { agenda: 0, contrats: 0, clients: 0, vaccins: 0 };
    const badgeFor = (to: string) => {
        if (!isStaff) return 0;
        if (to === '/agenda') return unseen.agenda;
        if (to === '/contrats') return unseen.contrats;
        if (to === '/clients') return unseen.clients;
        if (to === '/vaccins') return unseen.vaccins;
        return 0;
    };
    const totalUnseen = isStaff ? unseen.agenda + unseen.contrats + unseen.clients + unseen.vaccins : 0;

    const staffGroups = [
        {
            label: t('Accueil / Agenda', 'Home / Schedule'),
            items: [
                { to: '/tableau-de-bord', icon: LayoutDashboard, label: t('Tableau de bord', 'Dashboard') },
                { to: '/agenda', icon: CalendarDays, label: t('Agenda', 'Schedule') },
                { to: '/disponibilites', icon: CalendarClock, label: t('Disponibilités', 'Availability') },
            ],
        },
        {
            label: t('Dossiers Médicaux', 'Medical Records'),
            items: [
                { to: '/clients', icon: Users, label: t('Clients', 'Clients') },
                { to: '/animaux', icon: PawPrint, label: t('Animaux', 'Animals') },
                { to: '/vaccins', icon: Syringe, label: t('Vaccins', 'Vaccines') },
                { to: '/contrats', icon: FileSignature, label: t('Contrats', 'Contracts') },
            ],
        },
        {
            label: t('Finance / Stock', 'Finance / Stock'),
            items: [
                { to: '/factures', icon: ReceiptText, label: t('Facturation', 'Invoicing') },
                { to: '/caisse', icon: Wallet, label: t('Caisse', 'Cash book') },
                { to: '/stock', icon: Boxes, label: t('Stock', 'Stock') },
                { to: '/achats', icon: ShoppingCart, label: t('Achats', 'Purchases') },
                { to: '/rapports', icon: BarChart3, label: t('Rapports', 'Reports') },
            ],
        },
        {
            label: t('Administration', 'Administration'),
            items: [
                { to: '/employes', icon: BadgeCheck, label: t('Employés', 'Employees') },
                ...(isAdmin
                    ? [
                          { to: '/equipe', icon: UserCog, label: t('Équipe', 'Team') },
                          { to: '/journal', icon: ScrollText, label: t('Journal', 'Audit log') },
                          { to: '/representations', icon: Building2, label: t('Cabinets', 'Branches') },
                          { to: '/parametres', icon: Settings, label: t('Paramètres', 'Settings') },
                      ]
                    : []),
            ],
        },
    ] as const;

    type ClientNavItem = {
        key: string;
        href: string;
        to: '/portail' | '/compte';
        vue?: 'nouveau-rdv' | 'rdv' | 'animaux' | 'factures';
        icon: typeof LayoutDashboard;
        label: string;
    };

    const clientGroups: Array<{ label: string; items: ClientNavItem[] }> = [
        {
            label: t('Mon espace', 'My space'),
            items: [
                {
                    key: '/portail',
                    href: '/portail',
                    to: '/portail',
                    icon: LayoutDashboard,
                    label: t('Tableau de bord', 'Dashboard'),
                },
                {
                    key: '/portail?vue=nouveau-rdv',
                    href: '/portail?vue=nouveau-rdv',
                    to: '/portail',
                    vue: 'nouveau-rdv',
                    icon: CalendarPlus,
                    label: t('Prendre un RDV', 'Book appointment'),
                },
            ],
        },
        {
            label: t('Suivi & Documents', 'Tracking & Documents'),
            items: [
                {
                    key: '/portail?vue=rdv',
                    href: '/portail?vue=rdv',
                    to: '/portail',
                    vue: 'rdv',
                    icon: CalendarDays,
                    label: t('Mes rendez-vous', 'My appointments'),
                },
                {
                    key: '/portail?vue=animaux',
                    href: '/portail?vue=animaux',
                    to: '/portail',
                    vue: 'animaux',
                    icon: PawPrint,
                    label: t('Animaux & Vaccins', 'Animals & Vaccines'),
                },
                {
                    key: '/portail?vue=factures',
                    href: '/portail?vue=factures',
                    to: '/portail',
                    vue: 'factures',
                    icon: ReceiptText,
                    label: t('Factures & Visites', 'Invoices & Visits'),
                },
            ],
        },
        {
            label: t('Compte', 'Account'),
            items: [
                { key: '/compte', href: '/compte', to: '/compte', icon: User, label: t('Mon compte', 'My account') },
            ],
        },
    ];

    const staffNav = staffGroups.flatMap((g) => g.items);
    const clientNav = clientGroups.flatMap((g) => g.items);

    const isStaffItemActive = (to: string) =>
        pathname === to || (to !== '/tableau-de-bord' && pathname.startsWith(`${to}/`));
    const isClientItemActive = (item: ClientNavItem) => {
        if (item.to === '/compte') return pathname === '/compte';
        if (pathname !== '/portail') return false;
        if (!item.vue) return !currentVue || currentVue === 'apercu';
        return currentVue === item.vue;
    };

    const matchingNav = navFilter.trim()
        ? staffNav.filter((n) => n.label.toLowerCase().includes(navFilter.trim().toLowerCase()))
        : [];

    const staffQuickPaths = ['/tableau-de-bord', '/agenda', '/clients', '/factures'];
    const clientQuickPaths = ['/portail', '/portail?vue=nouveau-rdv', '/compte'];

    const staffQuickNav = staffQuickPaths.map((p) => staffNav.find((n) => n.to === p)).filter(Boolean) as Array<
        (typeof staffNav)[number]
    >;
    const staffRestNav = staffNav.filter((n) => !staffQuickPaths.includes(n.to));
    const clientQuickNav = clientQuickPaths
        .map((k) => clientNav.find((n) => n.key === k))
        .filter(Boolean) as ClientNavItem[];
    const clientRestNav = clientNav.filter((n) => !clientQuickPaths.includes(n.key));
    const restUnseen = isStaff ? staffRestNav.reduce((sum, n) => sum + badgeFor(n.to), 0) : 0;

    const roleLabel = isAdmin
        ? t('Administrateur', 'Administrator')
        : isStaff
          ? t('Secrétaire', 'Secretary')
          : t('Client', 'Client');
    const displayName = profile?.full_name?.trim() || user?.email || '';
    const initials = (displayName || 'CI').slice(0, 2).toUpperCase();

    const handleNewRdv = () => {
        if (isStaff) {
            if (pathname === '/agenda') {
                window.dispatchEvent(new CustomEvent('clinic:open-new-rdv'));
            } else {
                router.visit('/agenda?nouveau=1');
            }
        } else {
            router.visit('/portail?vue=nouveau-rdv');
        }
    };

    const signOut = () => {
        router.post('/auth/logout');
    };

    const NavBadge = ({ count }: { count: number }) =>
        count > 0 ? (
            <span
                aria-label={t('Nouveaux éléments', 'New items')}
                className="ml-auto flex min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-white tabular-nums"
            >
                {count > 9 ? '9+' : count}
            </span>
        ) : null;

    const notificationItems = [
        { to: '/agenda', label: t('Nouveaux rendez-vous', 'New appointments'), count: unseen.agenda },
        { to: '/vaccins', label: t('Rappels vaccins dus', 'Vaccines due'), count: unseen.vaccins },
        { to: '/contrats', label: t('Demandes de contrat', 'Contract requests'), count: unseen.contrats },
        { to: '/clients', label: t('Nouveaux clients', 'New clients'), count: unseen.clients },
    ] as const;

    return (
        <div className="flex min-h-screen bg-background text-foreground">
            {open ? (
                <div
                    className="fixed inset-0 z-40 bg-scrim lg:hidden"
                    onClick={() => setOpen(false)}
                    aria-hidden="true"
                />
            ) : null}

            <aside
                className={cn(
                    'fixed inset-y-0 left-0 z-50 w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-transform duration-150 lg:sticky lg:top-0 lg:flex lg:h-screen lg:translate-x-0 no-print',
                    open ? 'flex translate-x-0' : 'hidden -translate-x-full',
                )}
            >
                <div className="flex items-center gap-2.5 border-b border-sidebar-border px-4 py-4">
                    <BrandLogo size={34} className="ring-1 ring-white/25" />
                    <span className="min-w-0 leading-tight">
                        <span className="block truncate text-sm font-semibold text-sidebar-foreground">
                            Cabinet CIEL
                        </span>
                        <span className="block text-[11px] text-sidebar-foreground/70">Owendo, Gabon</span>
                    </span>
                    <button
                        type="button"
                        onClick={() => setOpen(false)}
                        aria-label={t('Fermer le menu', 'Close menu')}
                        className="ml-auto rounded-lg p-1.5 text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground lg:hidden cursor-pointer"
                    >
                        <X className="size-4" />
                    </button>
                </div>

                <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
                    {isStaff
                        ? staffGroups.map((group) => (
                              <div key={group.label}>
                                  <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/55">
                                      {group.label}
                                  </p>
                                  <div className="space-y-0.5">
                                      {group.items.map((n) => {
                                          const active = isStaffItemActive(n.to);
                                          return (
                                              <Link
                                                  key={n.to}
                                                  href={n.to}
                                                  data-tour={`nav:${n.to}`}
                                                  onClick={() => setOpen(false)}
                                                  className={cn(
                                                      'flex items-center gap-2.5 rounded-lg border-l-2 px-2.5 py-2 text-[13px] font-medium transition-colors duration-150',
                                                      active
                                                          ? 'border-sky-300 bg-sidebar-primary text-sidebar-primary-foreground font-semibold shadow-soft'
                                                          : 'border-transparent text-sidebar-foreground/78 hover:bg-sidebar-accent hover:text-sidebar-foreground',
                                                  )}
                                              >
                                                  <n.icon className="size-4 shrink-0" />
                                                  <span className="flex-1 truncate">{n.label}</span>
                                                  <NavBadge count={badgeFor(n.to)} />
                                              </Link>
                                          );
                                      })}
                                  </div>
                              </div>
                          ))
                        : clientGroups.map((group) => (
                              <div key={group.label}>
                                  <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/55">
                                      {group.label}
                                  </p>
                                  <div className="space-y-0.5">
                                      {group.items.map((n) => {
                                          const active = isClientItemActive(n);
                                          return (
                                              <Link
                                                  key={n.key}
                                                  href={n.href}
                                                  data-tour={`nav:${n.key}`}
                                                  onClick={() => setOpen(false)}
                                                  className={cn(
                                                      'flex items-center gap-2.5 rounded-lg border-l-2 px-2.5 py-2 text-[13px] font-medium transition-colors duration-150',
                                                      active
                                                          ? 'border-sky-300 bg-sidebar-primary text-sidebar-primary-foreground font-semibold shadow-soft'
                                                          : 'border-transparent text-sidebar-foreground/78 hover:bg-sidebar-accent hover:text-sidebar-foreground',
                                                  )}
                                              >
                                                  <n.icon className="size-4 shrink-0" />
                                                  <span className="flex-1 truncate">{n.label}</span>
                                              </Link>
                                          );
                                      })}
                                  </div>
                              </div>
                          ))}
                </nav>

                <div className="border-t border-sidebar-border p-3">
                    <Link
                        href="/compte"
                        onClick={() => setOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-sidebar-accent"
                    >
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/15 text-xs font-bold text-white">
                            {initials}
                        </span>
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-sidebar-foreground">
                                {displayName || user?.email}
                            </p>
                            <p className="text-[11px] text-sidebar-foreground/70">
                                {roleLabel} · {t('Mon compte', 'My account')}
                            </p>
                        </div>
                    </Link>
                    <button
                        type="button"
                        onClick={signOut}
                        className="mt-2 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-sidebar-foreground/80 transition-colors duration-150 hover:bg-sidebar-accent hover:text-sidebar-foreground cursor-pointer"
                    >
                        <LogOut className="size-3.5" />
                        {t('Se déconnecter', 'Sign out')}
                    </button>
                </div>
            </aside>

            <div className="flex min-w-0 flex-1 flex-col">
                <header className="sticky top-0 z-30 border-b border-border bg-card px-4 py-2.5 no-print md:px-8">
                    <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                            <Button
                                variant="outline"
                                size="icon"
                                className="relative hidden h-8 w-8 shrink-0 md:inline-flex lg:hidden"
                                onClick={() => setOpen((v) => !v)}
                                aria-label={t('Ouvrir le menu', 'Open menu')}
                            >
                                <Menu className="size-4" />
                                {totalUnseen > 0 ? (
                                    <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-destructive ring-2 ring-card" />
                                ) : null}
                            </Button>
                            <nav
                                aria-label="Breadcrumb"
                                className="flex items-center gap-1.5 text-xs text-muted-foreground"
                            >
                                <span className="font-medium text-foreground/75">CIEL</span>
                                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                                {eyebrow && eyebrow !== title ? (
                                    <>
                                        <span className="font-medium text-primary">{eyebrow}</span>
                                        <ChevronRight
                                            className="size-3.5 shrink-0 text-muted-foreground"
                                            aria-hidden="true"
                                        />
                                        <span className="font-medium text-primary">{title}</span>
                                    </>
                                ) : (
                                    <span className="font-medium text-primary">{title}</span>
                                )}
                            </nav>
                        </div>

                        <div className="flex max-w-full flex-wrap items-center gap-2">
                            {isStaff ? (
                                <div className="relative hidden lg:block">
                                    <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                                    <Input
                                        type="search"
                                        value={navFilter}
                                        onChange={(e) => setNavFilter(e.target.value)}
                                        onFocus={() => setSearchFocused(true)}
                                        onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
                                        placeholder={t('Aller à une rubrique...', 'Jump to section...')}
                                        aria-label={t('Aller à une rubrique', 'Jump to section')}
                                        className="h-9 w-48 bg-background pl-8 pr-3 text-xs md:text-xs"
                                    />
                                    {searchFocused && matchingNav.length > 0 ? (
                                        <div className="absolute right-0 top-10 z-50 w-56 rounded-xl border border-border bg-card p-1.5 shadow-card">
                                            {matchingNav.slice(0, 6).map((item) => (
                                                <button
                                                    key={item.to}
                                                    type="button"
                                                    onMouseDown={(e) => {
                                                        e.preventDefault();
                                                        setNavFilter('');
                                                        router.visit(item.to);
                                                    }}
                                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-foreground hover:bg-accent cursor-pointer"
                                                >
                                                    <item.icon className="size-3.5 text-primary" />
                                                    <span className="truncate">{item.label}</span>
                                                </button>
                                            ))}
                                        </div>
                                    ) : null}
                                </div>
                            ) : null}

                            {isStaff ? (
                                <Popover open={notifOpen} onOpenChange={setNotifOpen}>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant="outline"
                                            size="icon"
                                            className="relative size-9"
                                            aria-label={t('Notifications', 'Notifications')}
                                        >
                                            <Bell className="size-4" />
                                            {totalUnseen > 0 ? (
                                                <span className="absolute -right-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-4 text-white tabular-nums">
                                                    {totalUnseen > 9 ? '9+' : totalUnseen}
                                                </span>
                                            ) : null}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent align="end" className="w-72 p-2">
                                        <p className="px-2 py-1.5 text-xs font-semibold text-foreground">
                                            {t('À traiter', 'Needs attention')}
                                        </p>
                                        <div className="mt-1 space-y-0.5">
                                            {notificationItems.map((item) => (
                                                <Link
                                                    key={item.to}
                                                    href={item.to}
                                                    onClick={() => setNotifOpen(false)}
                                                    className="flex items-center justify-between rounded-lg px-2.5 py-2 text-xs transition-colors hover:bg-accent"
                                                >
                                                    <span className="text-foreground">{item.label}</span>
                                                    <span
                                                        className={cn(
                                                            'rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums',
                                                            item.count > 0
                                                                ? 'bg-destructive/10 text-destructive'
                                                                : 'bg-secondary text-muted-foreground',
                                                        )}
                                                    >
                                                        {item.count}
                                                    </span>
                                                </Link>
                                            ))}
                                        </div>
                                    </PopoverContent>
                                </Popover>
                            ) : null}

                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={handleNewRdv}
                                className="hidden h-9 gap-1.5 sm:inline-flex"
                            >
                                <Plus className="size-3.5" />
                                {t('Nouveau RDV', 'New appt')}
                            </Button>

                            <div className="flex items-center rounded-lg border border-border bg-secondary p-0.5 text-xs font-semibold">
                                {(['fr', 'en'] as const).map((l) => (
                                    <button
                                        key={l}
                                        type="button"
                                        onClick={() => setLang(l)}
                                        className={cn(
                                            'rounded-md px-2 py-1 uppercase transition-colors duration-150 cursor-pointer',
                                            lang === l
                                                ? 'bg-card text-foreground shadow-soft'
                                                : 'text-muted-foreground hover:text-foreground',
                                        )}
                                    >
                                        {l}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                </header>
                <main className="mx-auto w-full max-w-7xl min-w-0 flex-1 space-y-5 p-4 pb-24 md:px-8 md:py-6 md:pb-10">
                    {isStaff && !!props.auth.locations?.length && (
                        <div className="no-print flex flex-wrap items-center gap-3">
                            <Label htmlFor="active-representation-select">{t('Cabinet', 'Branch')}</Label>
                            <Select
                                value={props.auth.location ?? '__all__'}
                                onValueChange={(value) =>
                                    router.post('/representation-active', {
                                        location: value === '__all__' ? null : value,
                                    })
                                }
                            >
                                <SelectTrigger id="active-representation-select" className="w-full max-w-xs sm:w-64">
                                    <SelectValue placeholder={t('Choisir un cabinet', 'Select a branch')} />
                                </SelectTrigger>
                                <SelectContent>
                                    {isAdmin && props.auth.locations.length > 1 && (
                                        <SelectItem value="__all__">
                                            {t('Tous les cabinets', 'All branches')}
                                        </SelectItem>
                                    )}
                                    {props.auth.locations.map((l) => (
                                        <SelectItem key={l.id} value={l.id}>
                                            {l.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {isAdmin && !props.auth.location && props.auth.locations.length > 1 && (
                                <span className="rounded-md border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-800 dark:text-amber-300">
                                    {t(
                                        'Lecture globale — sélectionnez un cabinet pour créer ou modifier.',
                                        'Global view — select a branch to create or edit records.',
                                    )}
                                </span>
                            )}
                        </div>
                    )}
                    <div className="no-print flex flex-wrap items-start justify-between gap-4" data-tour="page-header">
                        <div className="min-w-0">
                            <h1 className="break-words font-display text-2xl font-bold tracking-tight text-primary md:text-3xl">
                                {title}
                            </h1>
                            {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
                        </div>
                        {actions ? (
                            <div className="flex flex-wrap items-center gap-2" data-tour="page-actions">
                                {actions}
                            </div>
                        ) : null}
                    </div>
                    {children}
                </main>
                <TourButton />
            </div>

            <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-flow-col border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur no-print md:hidden">
                {isStaff
                    ? staffQuickNav.map((n) => (
                          <Link
                              key={n.to}
                              href={n.to}
                              className={cn(
                                  'relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium',
                                  isStaffItemActive(n.to) ? 'text-primary font-semibold' : 'text-muted-foreground',
                              )}
                          >
                              <n.icon className="size-5" />
                              <span className="max-w-full truncate">{n.label}</span>
                              {badgeFor(n.to) > 0 ? (
                                  <span className="absolute right-[22%] top-1.5 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-bold leading-4 text-destructive-foreground">
                                      {badgeFor(n.to) > 9 ? '9+' : badgeFor(n.to)}
                                  </span>
                              ) : null}
                          </Link>
                      ))
                    : clientQuickNav.map((n) => (
                          <Link
                              key={n.key}
                              href={n.href}
                              className={cn(
                                  'relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium',
                                  isClientItemActive(n) ? 'text-primary font-semibold' : 'text-muted-foreground',
                              )}
                          >
                              <n.icon className="size-5" />
                              <span className="max-w-full truncate">{n.label}</span>
                          </Link>
                      ))}
                {(isStaff ? staffRestNav.length : clientRestNav.length) > 0 ? (
                    <button
                        type="button"
                        onClick={() => setMoreOpen(true)}
                        className="relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium text-muted-foreground cursor-pointer"
                        aria-label={t('Plus', 'More')}
                    >
                        <MoreHorizontal className="size-5" />
                        <span>{t('Plus', 'More')}</span>
                        {restUnseen > 0 ? (
                            <span className="absolute right-[22%] top-1.5 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-bold leading-4 text-destructive-foreground">
                                {restUnseen > 9 ? '9+' : restUnseen}
                            </span>
                        ) : null}
                    </button>
                ) : null}
            </nav>

            <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
                <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-2xl md:hidden">
                    <SheetHeader className="text-left">
                        <SheetTitle>{t('Toutes les rubriques', 'All sections')}</SheetTitle>
                    </SheetHeader>
                    <div className="grid grid-cols-2 gap-2 py-2">
                        {isStaff
                            ? staffRestNav.map((n) => (
                                  <Link
                                      key={n.to}
                                      href={n.to}
                                      onClick={() => setMoreOpen(false)}
                                      className={cn(
                                          'flex min-h-[52px] items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium',
                                          isStaffItemActive(n.to)
                                              ? 'border-primary bg-accent text-primary'
                                              : 'border-border bg-card text-foreground',
                                      )}
                                  >
                                      <n.icon className="size-4 shrink-0" />
                                      <span className="min-w-0 flex-1 truncate">{n.label}</span>
                                      <NavBadge count={badgeFor(n.to)} />
                                  </Link>
                              ))
                            : clientRestNav.map((n) => (
                                  <Link
                                      key={n.key}
                                      href={n.href}
                                      onClick={() => setMoreOpen(false)}
                                      className={cn(
                                          'flex min-h-[52px] items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium',
                                          isClientItemActive(n)
                                              ? 'border-primary bg-accent text-primary'
                                              : 'border-border bg-card text-foreground',
                                      )}
                                  >
                                      <n.icon className="size-4 shrink-0" />
                                      <span className="min-w-0 flex-1 truncate">{n.label}</span>
                                  </Link>
                              ))}
                    </div>
                    <div className="border-t border-border pt-3">
                        <p className="truncate text-xs font-medium text-foreground">{displayName || user?.email}</p>
                        <p className="text-xs text-muted-foreground">{roleLabel}</p>
                        <div className="mt-2 grid grid-cols-2 gap-2">
                            <Button variant="outline" asChild onClick={() => setMoreOpen(false)}>
                                <Link href="/compte">
                                    <User className="size-4" />
                                    {t('Mon compte', 'My account')}
                                </Link>
                            </Button>
                            <Button variant="outline" onClick={signOut}>
                                <LogOut className="size-4" />
                                {t('Se déconnecter', 'Sign out')}
                            </Button>
                        </div>
                    </div>
                </SheetContent>
            </Sheet>
        </div>
    );
}

export function AppShell(props: {
    eyebrow?: string;
    title: string;
    description?: string;
    actions?: ReactNode;
    children: ReactNode;
}) {
    return (
        <TourProvider>
            <AppShellInner {...props} />
        </TourProvider>
    );
}

export function EmptyState({
    title,
    description,
    action,
}: {
    title: string;
    description?: string;
    action?: ReactNode;
}) {
    return (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-input bg-secondary/40 px-6 py-10 text-center">
            <span className="flex size-10 items-center justify-center rounded-lg border border-border bg-card text-primary shadow-soft">
                <PawPrint className="size-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-foreground">{title}</p>
            {description ? <p className="mt-1 max-w-md text-xs text-muted-foreground">{description}</p> : null}
            {action ? <div className="mt-4">{action}</div> : null}
        </div>
    );
}
