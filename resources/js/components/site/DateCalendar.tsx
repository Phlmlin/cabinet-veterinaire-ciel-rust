import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { todayISO } from '@/lib/format';

function isoOf(year: number, month: number, day: number): string {
    return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function DateCalendar({
    selectedISO,
    onSelect,
    isDisabled,
    lang = 'fr',
}: {
    selectedISO: string;
    onSelect: (iso: string) => void;
    isDisabled?: (iso: string) => boolean;
    lang?: 'fr' | 'en';
}) {
    const today = todayISO();
    const init = selectedISO || today;
    const [cursor, setCursor] = useState(() => ({
        y: Number(init.slice(0, 4)),
        m: Number(init.slice(5, 7)) - 1,
    }));

    const monthLabel = useMemo(() => {
        const d = new Date(Date.UTC(cursor.y, cursor.m, 1));
        return new Intl.DateTimeFormat(lang === 'fr' ? 'fr-FR' : 'en-GB', {
            month: 'long',
            year: 'numeric',
            timeZone: 'UTC',
        }).format(d);
    }, [cursor, lang]);

    const weekdayHeaders =
        lang === 'fr'
            ? ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
            : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    const cells = useMemo(() => {
        const first = new Date(Date.UTC(cursor.y, cursor.m, 1));
        const offset = (first.getUTCDay() + 6) % 7;
        const daysInMonth = new Date(Date.UTC(cursor.y, cursor.m + 1, 0)).getUTCDate();
        const out: Array<string | null> = Array.from({ length: offset }, () => null);
        for (let day = 1; day <= daysInMonth; day++) {
            out.push(isoOf(cursor.y, cursor.m, day));
        }
        return out;
    }, [cursor]);

    const shiftMonth = (delta: number) => {
        setCursor((c) => {
            const d = new Date(Date.UTC(c.y, c.m + delta, 1));
            return { y: d.getUTCFullYear(), m: d.getUTCMonth() };
        });
    };

    return (
        <div className="w-[272px] select-none p-1">
            <div className="mb-3 flex items-center justify-between gap-2">
                <button
                    type="button"
                    onClick={() => shiftMonth(-1)}
                    aria-label={lang === 'fr' ? 'Mois précédent' : 'Previous month'}
                    className="flex size-8 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-accent cursor-pointer"
                >
                    <ChevronLeft className="size-4" />
                </button>
                <span className="text-sm font-semibold capitalize text-foreground">{monthLabel}</span>
                <button
                    type="button"
                    onClick={() => shiftMonth(1)}
                    aria-label={lang === 'fr' ? 'Mois suivant' : 'Next month'}
                    className="flex size-8 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-accent cursor-pointer"
                >
                    <ChevronRight className="size-4" />
                </button>
            </div>

            <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">
                {weekdayHeaders.map((w) => (
                    <span key={w} className="py-1">
                        {w}
                    </span>
                ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
                {cells.map((iso, idx) => {
                    if (!iso) return <span key={`empty-${idx}`} />;
                    const disabled = isDisabled ? isDisabled(iso) : false;
                    const selected = selectedISO === iso;
                    const isToday = iso === today;
                    const dayNum = Number(iso.slice(8, 10));
                    return (
                        <button
                            key={iso}
                            type="button"
                            disabled={disabled}
                            onClick={() => onSelect(iso)}
                            aria-pressed={selected}
                            aria-label={iso}
                            className={cn(
                                'flex h-9 w-9 items-center justify-center rounded-lg font-mono text-xs font-medium tabular-nums transition-colors',
                                disabled
                                    ? 'cursor-not-allowed text-muted-foreground/35 line-through'
                                    : selected
                                      ? 'bg-primary text-primary-foreground font-semibold shadow-soft cursor-pointer'
                                      : isToday
                                        ? 'border border-primary/50 bg-accent text-foreground font-semibold hover:bg-primary/15 cursor-pointer'
                                        : 'text-foreground hover:bg-accent cursor-pointer',
                            )}
                        >
                            {dayNum}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
