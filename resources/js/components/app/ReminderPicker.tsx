import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useI18n } from '@/lib/i18n';
import { reminderShortcuts } from '@/lib/vaccines';
import { cn } from '@/lib/utils';

export function ReminderPicker({
    given,
    value,
    onChange,
}: {
    given: string;
    value: string;
    onChange: (v: string) => void;
}) {
    const { t, lang } = useI18n();
    return (
        <div className="grid gap-1.5">
            <Label className="text-xs">{t('Prochain rappel', 'Next reminder')}</Label>
            <div className="flex flex-wrap gap-1.5">
                {reminderShortcuts(given).map((s) => (
                    <button
                        key={s.key}
                        type="button"
                        onClick={() => onChange(s.value)}
                        className={cn(
                            'rounded-full border px-3 py-1 text-xs font-medium cursor-pointer',
                            value === s.value
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'border-border text-muted-foreground hover:bg-secondary',
                        )}
                    >
                        {lang === 'fr' ? s.fr : s.en}
                    </button>
                ))}
                <button
                    type="button"
                    onClick={() => onChange('')}
                    className={cn(
                        'rounded-full border px-3 py-1 text-xs font-medium cursor-pointer',
                        value === ''
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border text-muted-foreground hover:bg-secondary',
                    )}
                >
                    {t('Pas de rappel', 'No reminder')}
                </button>
            </div>
            <Input type="date" value={value} onChange={(e) => onChange(e.target.value)} />
        </div>
    );
}
