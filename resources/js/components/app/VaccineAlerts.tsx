import { Link } from '@inertiajs/react';
import { Syringe, Phone } from 'lucide-react';
import { EmptyState } from '@/components/app/AppShell';
import { useI18n } from '@/lib/i18n';
import { formatDate, todayISO } from '@/lib/format';
import { URGENCY_DOT, diffDaysISO, vaccineUrgency, type VaccinationRow } from '@/lib/vaccines';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export function VaccineAlerts({ reminders = [], className }: { reminders?: VaccinationRow[]; className?: string }) {
    const { t } = useI18n();
    const today = todayISO();

    const upcoming = reminders.filter((r) => r.next_due && diffDaysISO(today, r.next_due) <= 7);

    const groups: { key: string; label: string; items: VaccinationRow[] }[] = [];
    const push = (key: string, label: string, items: VaccinationRow[]) => {
        if (items.length > 0) groups.push({ key, label, items });
    };
    push(
        'late',
        t('En retard', 'Overdue'),
        upcoming.filter((r) => diffDaysISO(today, r.next_due!) < 0),
    );
    push(
        'today',
        t("Aujourd'hui", 'Today'),
        upcoming.filter((r) => diffDaysISO(today, r.next_due!) === 0),
    );
    push(
        'tomorrow',
        t('Demain', 'Tomorrow'),
        upcoming.filter((r) => diffDaysISO(today, r.next_due!) === 1),
    );
    const laterDates = Array.from(
        new Set(upcoming.filter((r) => diffDaysISO(today, r.next_due!) >= 2).map((r) => r.next_due!)),
    ).sort();
    for (const d of laterDates) {
        push(
            d,
            formatDate(d),
            upcoming.filter((r) => r.next_due === d),
        );
    }

    return (
        <Card className={cn('mt-6', className)}>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                    <Syringe className="size-4 text-primary" />
                    {t('Alertes vaccins', 'Vaccine alerts')}
                </CardTitle>
                <Link href="/vaccins" className="text-xs font-medium text-primary hover:underline">
                    {t('Voir tous les vaccins', 'See all vaccines')}
                </Link>
            </CardHeader>
            <CardContent>
                {groups.length === 0 ? (
                    <EmptyState
                        title={t('Aucun rappel de vaccin', 'No vaccine reminder')}
                        description={t(
                            'Rien à renouveler dans les 7 prochains jours.',
                            'Nothing due in the next 7 days.',
                        )}
                    />
                ) : (
                    <div className="grid gap-4">
                        {groups.map((g) => (
                            <div key={g.key}>
                                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                    {g.label}
                                </p>
                                <div className="grid gap-1.5">
                                    {g.items.map((r) => {
                                        const u = vaccineUrgency(r.next_due!, today);
                                        const animalId = r.animals?.id ?? r.animal_id;
                                        const animalName = r.animals?.name ?? r.animal_name ?? '—';
                                        const species = r.animals?.species ?? r.species ?? '';
                                        const clientName = r.animals?.clients?.full_name ?? r.client_name ?? '—';
                                        const clientPhone = r.animals?.clients?.phone ?? r.client_phone ?? '';
                                        return (
                                            <div
                                                key={r.id}
                                                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border px-3 py-2 text-sm"
                                            >
                                                <span
                                                    className={cn('size-2.5 shrink-0 rounded-full', URGENCY_DOT[u])}
                                                />
                                                {animalId ? (
                                                    <Link
                                                        href={`/animaux/${animalId}`}
                                                        className="font-medium text-primary hover:underline"
                                                    >
                                                        {animalName}
                                                    </Link>
                                                ) : (
                                                    <span>—</span>
                                                )}
                                                {species ? (
                                                    <span className="text-xs text-muted-foreground">{species}</span>
                                                ) : null}
                                                <span className="text-xs text-muted-foreground">· {r.vaccine}</span>
                                                <span className="ml-auto flex items-center gap-3">
                                                    <span className="text-xs text-muted-foreground">{clientName}</span>
                                                    {clientPhone ? (
                                                        <a
                                                            href={`tel:${clientPhone}`}
                                                            className="flex items-center gap-1 font-medium text-primary hover:underline"
                                                        >
                                                            <Phone className="size-3.5" />
                                                            {clientPhone}
                                                        </a>
                                                    ) : null}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
