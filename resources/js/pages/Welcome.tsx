import { Head, Link } from '@inertiajs/react';
import {
    ArrowRight,
    BedDouble,
    CalendarCheck,
    Clock,
    MapPin,
    Phone,
    Scissors,
    ShieldCheck,
    ShieldPlus,
    Siren,
    Stethoscope,
} from 'lucide-react';
import heroImg from '@/assets/hero-clinic.jpg';
import { SiteLayout } from '@/components/site/SiteLayout';
import { AppointmentForm } from '@/components/site/AppointmentForm';
import { ContractCards } from '@/components/site/ContractCards';
import { useI18n } from '@/lib/i18n';
import { CLINIC_HOURS, useClinic, useClinicLocations } from '@/lib/clinic';
import { Button } from '@/components/ui/button';

export default function Welcome() {
    const { t, lang } = useI18n();
    const clinic = useClinic();
    const locations = useClinicLocations();
    const branchSummary = locations.map((l) => `${l.city} · ${l.address}`).join(' | ');

    const heroCards = [
        {
            icon: ShieldCheck,
            title: t('Confirmation humaine', 'Human confirmation'),
            desc: t('Chaque créneau est validé par notre secrétariat.', 'Every slot is validated by our front desk.'),
        },
        {
            icon: CalendarCheck,
            title: t('Sans création de compte', 'No account required'),
            desc: t(
                'Prenez rendez-vous en 3 étapes avec créneaux en direct.',
                'Book in 3 steps with live available slots.',
            ),
        },
        {
            icon: Clock,
            title: t('Horaires & urgences', 'Hours & emergencies'),
            desc: `${t('Lun–Ven 08h–17h · Sam 09h–16h', 'Mon–Fri 8am–5pm · Sat 9am–4pm')} · ${clinic.clinic_phone}`,
        },
    ];

    const services = [
        {
            icon: ShieldPlus,
            label: t('Suivi sanitaire', 'Health follow-up'),
            sub: t('Vaccins, déparasitage & bilans', 'Vaccines, deworming & check-ups'),
        },
        {
            icon: BedDouble,
            label: t('Hospitalisation & chirurgie', 'Hospitalisation & surgery'),
            sub: t('Surveillance continue & bloc', 'Continuous monitoring & theatre'),
        },
        {
            icon: Scissors,
            label: t('Toilettage & soins', 'Grooming & care'),
            sub: t('Pelage, griffes & dermatologie', 'Coat, nails & dermatology'),
        },
    ];

    return (
        <SiteLayout landing>
            <Head title="Cabinet Vétérinaire CIEL — Owendo, Gabon" />

            <section className="surface-hero relative isolate overflow-hidden text-white">
                <div className="mx-auto max-w-6xl px-4 pt-28 pb-12 sm:px-6 sm:pt-32 sm:pb-16">
                    <div className="grid items-center gap-10 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12">
                        <div className="min-w-0">
                            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-medium text-white/90">
                                <span className="size-1.5 rounded-full bg-sky-300" />
                                {branchSummary}
                            </div>

                            <h1 className="mt-5 max-w-[14ch] text-[length:var(--hero-title)] leading-[1.05] font-bold tracking-tight text-white">
                                {t('Des soins vétérinaires proches de vous', 'Veterinary care close to you')}
                            </h1>

                            <p className="mt-5 max-w-lg text-base leading-relaxed text-white/80 sm:text-lg">
                                {clinic.clinic_tagline}
                            </p>

                            <div className="mt-8 flex flex-wrap items-center gap-4">
                                <Button
                                    asChild
                                    size="lg"
                                    className="h-12 rounded-xl bg-primary px-6 text-sm font-semibold text-white shadow-lg shadow-black/20 hover:bg-primary/90"
                                >
                                    <a href="#rendez-vous">
                                        {t('Prendre rendez-vous', 'Book an appointment')}
                                        <ArrowRight className="size-4" />
                                    </a>
                                </Button>
                                <Button
                                    asChild
                                    size="lg"
                                    variant="outline"
                                    className="h-12 rounded-xl border-white/25 bg-white/10 px-5 text-sm font-semibold text-white hover:bg-white/20 hover:text-white"
                                >
                                    <Link href="/rendez-vous?urgence=1">
                                        <Siren className="size-4 text-rose-300" />
                                        {t('Urgence', 'Emergency')}
                                    </Link>
                                </Button>
                            </div>
                        </div>

                        <div className="relative mx-auto w-full max-w-md lg:max-w-none">
                            <div className="overflow-hidden rounded-2xl border border-white/15 bg-white/10 p-2 shadow-2xl">
                                <img
                                    src={heroImg}
                                    alt={clinic.clinic_name}
                                    fetchPriority="high"
                                    className="aspect-[5/4] w-full rounded-xl object-cover object-[50%_18%]"
                                />
                            </div>
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs text-white/90 backdrop-blur-sm">
                                <span className="font-medium">{clinic.clinic_vet}</span>
                                <a
                                    href={`tel:${clinic.clinic_phone.replace(/\s+/g, '')}`}
                                    className="inline-flex items-center gap-1.5 font-mono font-semibold text-white tabular-nums hover:underline"
                                >
                                    <Phone className="size-3.5 text-sky-300" />
                                    {clinic.clinic_phone}
                                </a>
                            </div>
                        </div>
                    </div>

                    <div className="mt-12 grid gap-4 md:grid-cols-3">
                        {heroCards.map((c) => (
                            <div
                                key={c.title}
                                className="flex items-start gap-3.5 rounded-xl border border-white/15 bg-white/10 p-4.5 backdrop-blur-sm transition-colors duration-150 hover:bg-white/15"
                            >
                                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white">
                                    <c.icon className="size-5" />
                                </span>
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-white">{c.title}</p>
                                    <p className="mt-1 text-xs leading-relaxed text-white/75">{c.desc}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            <section className="mx-auto max-w-6xl px-4 pt-12 pb-4 sm:px-6">
                <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                            {t('Pôles de soins', 'Care departments')}
                        </p>
                        <h2 className="section-title mt-1">
                            {t('Un accompagnement complet à Owendo', 'Complete care in Owendo')}
                        </h2>
                    </div>
                    <Link
                        href="/services"
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                    >
                        {t('Voir tous les services', 'View all services')}
                        <ArrowRight className="size-4" />
                    </Link>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                    {services.map(({ icon: Icon, label, sub }) => (
                        <Link
                            key={label}
                            href="/services"
                            className="group flex items-center gap-4 rounded-[var(--panel-radius)] border border-border bg-card p-5 shadow-card transition-all duration-150 hover:-translate-y-0.5 hover:border-primary/40"
                        >
                            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-accent text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                                <Icon className="size-5" />
                            </span>
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-foreground group-hover:text-primary">
                                    {label}
                                </p>
                                <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>
                            </div>
                        </Link>
                    ))}
                </div>
            </section>

            <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
                <div className="mb-8 max-w-2xl">
                    <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                        {t('Rendez-vous en ligne', 'Online booking')}
                    </p>
                    <h2 className="section-title mt-1.5">
                        {t('Prenez rendez-vous, sans créer de compte', 'Book an appointment, no account required')}
                    </h2>
                    <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground sm:text-base">
                        {t(
                            "Choisissez votre créneau en 3 étapes simples. En cas d'urgence, activez le signalement prioritaire.",
                            'Pick your slot in 3 simple steps. In case of emergency, enable the priority flag.',
                        )}
                    </p>
                </div>

                <AppointmentForm />
            </section>

            <section className="border-y border-border bg-secondary/45">
                <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                        <div className="max-w-2xl">
                            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                                {t('Accompagnement annuel', 'Annual care')}
                            </p>
                            <h2 className="section-title mt-1.5">
                                {t('Nos contrats de suivi', 'Our follow-up contracts')}
                            </h2>
                            <p className="mt-2.5 text-sm text-muted-foreground sm:text-base">
                                {t(
                                    'Trois formules adaptées aux éleveurs, aux familles et aux animaux nécessitant un entretien régulier.',
                                    'Three plans designed for farmers, families and animals needing regular care.',
                                )}
                            </p>
                        </div>
                        <Link
                            href="/contrats-suivi"
                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                        >
                            {t('Détails des contrats', 'Contract details')}
                            <ArrowRight className="size-4" />
                        </Link>
                    </div>
                    <div className="mt-8">
                        <ContractCards />
                    </div>
                </div>
            </section>

            <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
                <div className="surface-banner overflow-hidden rounded-[var(--panel-radius)] p-6 text-white shadow-card sm:p-8">
                    <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-center">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wider text-sky-200">
                                {t('Informations pratiques', 'Clinic information')}
                            </p>
                            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                                {clinic.clinic_name}
                            </h2>
                            <div className="mt-2 max-w-xl space-y-1 text-sm text-white/85">
                                {locations.map((loc) => (
                                    <p key={loc.id}>
                                        <span className="font-semibold text-white">{loc.city} :</span> {loc.address} (
                                        {loc.phone})
                                    </p>
                                ))}
                            </div>

                            <div className="mt-6 flex flex-wrap gap-3">
                                <Button
                                    asChild
                                    size="sm"
                                    className="rounded-xl bg-white text-[var(--brand-ink)] hover:bg-white/90"
                                >
                                    <a href={`tel:${clinic.clinic_phone.replace(/\s+/g, '')}`}>
                                        <Phone className="size-4" />
                                        {clinic.clinic_phone}
                                    </a>
                                </Button>
                                <Button
                                    asChild
                                    size="sm"
                                    variant="outline"
                                    className="rounded-xl border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                                >
                                    <Link href="/contact">
                                        <MapPin className="size-4" />
                                        {t('Nous localiser', 'Find us')}
                                    </Link>
                                </Button>
                            </div>
                        </div>

                        <div className="grid gap-3 rounded-xl border border-white/15 bg-white/10 p-5 backdrop-blur-sm">
                            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-200">
                                <Clock className="size-4" />
                                {t("Horaires d'ouverture", 'Opening hours')}
                            </div>
                            <div className="space-y-1.5 text-sm text-white/90">
                                {CLINIC_HOURS.map((h) => (
                                    <p key={h.fr} className="font-mono text-xs sm:text-sm tabular-nums">
                                        {lang === 'fr' ? h.fr : h.en}
                                    </p>
                                ))}
                            </div>
                            <div className="mt-1 flex items-center gap-2 border-t border-white/15 pt-3 text-xs text-white/85">
                                <Stethoscope className="size-4 shrink-0 text-sky-300" />
                                <span>{clinic.clinic_vet}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </section>
        </SiteLayout>
    );
}
