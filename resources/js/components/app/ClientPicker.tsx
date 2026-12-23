import { useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export type PickerClient = { id: string; full_name: string; phone: string | null };

export function ClientPicker({
    clients,
    value,
    onChange,
}: {
    clients: PickerClient[];
    value: string;
    onChange: (id: string) => void;
}) {
    const { t } = useI18n();
    const [q, setQ] = useState('');

    const selected = clients.find((c) => c.id === value) ?? null;

    const results = useMemo(() => {
        const term = q.trim().toLowerCase();
        if (!term) return clients.slice(0, 6);
        return clients
            .filter((c) => c.full_name.toLowerCase().includes(term) || (c.phone ?? '').toLowerCase().includes(term))
            .slice(0, 8);
    }, [clients, q]);

    if (selected) {
        return (
            <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-sm">
                    <div className="min-w-0">
                        <p className="truncate font-semibold text-foreground">{selected.full_name}</p>
                        {selected.phone ? <p className="text-xs text-muted-foreground">{selected.phone}</p> : null}
                    </div>
                    <div className="flex items-center gap-2">
                        <Check className="size-4 shrink-0 text-primary" />
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs"
                            onClick={() => onChange('')}
                        >
                            {t('Changer', 'Change')}
                        </Button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="grid gap-2">
            <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                    className="pl-9"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder={t('Rechercher par nom ou téléphone…', 'Search by name or phone…')}
                />
            </div>
            <div className="max-h-44 overflow-y-auto rounded-lg border border-border bg-card divide-y divide-border/70">
                {!q.trim() ? (
                    <p className="bg-muted/40 px-3 py-1.5 text-[11px] font-medium text-muted-foreground">
                        {t('Clients récents', 'Recent clients')}
                    </p>
                ) : null}
                {results.length === 0 ? (
                    <p className="px-3 py-2 text-sm text-muted-foreground">
                        {t('Aucun client trouvé', 'No client found')}
                    </p>
                ) : (
                    results.map((c) => (
                        <button
                            key={c.id}
                            type="button"
                            onClick={() => onChange(c.id)}
                            className={cn(
                                'flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-accent cursor-pointer',
                                value === c.id && 'bg-sky-50/70 font-medium',
                            )}
                        >
                            <div className="min-w-0">
                                <p className="truncate font-medium text-foreground">{c.full_name}</p>
                                {c.phone ? <p className="text-xs text-muted-foreground">{c.phone}</p> : null}
                            </div>
                            {value === c.id ? <Check className="size-4 shrink-0 text-primary" /> : null}
                        </button>
                    ))
                )}
            </div>
        </div>
    );
}
