import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useI18n } from '@/lib/i18n';
import { formatXAF } from '@/lib/format';
import { cn } from '@/lib/utils';

export type PayMode = 'rien' | 'avance' | 'tout';

export function settledAmount(mode: PayMode, amount: string, total: number): number {
    if (mode === 'rien') return 0;
    if (mode === 'tout') return Math.round(total);
    const n = Math.round(Number(amount || 0));
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(n, Math.round(total));
}

export function PaymentBlock({
    total,
    mode,
    onModeChange,
    amount,
    onAmountChange,
}: {
    total: number;
    mode: PayMode;
    onModeChange: (m: PayMode) => void;
    amount: string;
    onAmountChange: (v: string) => void;
}) {
    const { t } = useI18n();
    const paid = settledAmount(mode, amount, total);
    const rest = Math.max(Math.round(total) - paid, 0);

    const modes: { key: PayMode; label: string }[] = [
        { key: 'rien', label: t('Rien payé', 'Nothing paid') },
        { key: 'avance', label: t('Avance', 'Deposit') },
        { key: 'tout', label: t('Tout payé', 'Paid in full') },
    ];

    const shortcuts = [
        { label: t('Moitié', 'Half'), value: Math.round(total / 2) },
        { label: '5 000', value: 5000 },
        { label: '10 000', value: 10000 },
        { label: '25 000', value: 25000 },
    ].filter((s) => s.value > 0 && s.value <= Math.round(total));

    return (
        <div className="grid gap-3 rounded-lg border border-border bg-muted/30 p-3">
            <p className="text-sm font-medium">{t('Règlement (espèces)', 'Payment (cash)')}</p>
            <div className="flex flex-wrap gap-2">
                {modes.map((m) => (
                    <Button
                        key={m.key}
                        type="button"
                        size="sm"
                        variant={mode === m.key ? 'default' : 'outline'}
                        onClick={() => onModeChange(m.key)}
                    >
                        {m.label}
                    </Button>
                ))}
            </div>

            {mode === 'avance' ? (
                <div className="grid gap-2">
                    <Label className="text-xs">{t('Montant versé (XAF)', 'Amount paid (XAF)')}</Label>
                    <Input
                        type="number"
                        min={0}
                        max={Math.round(total)}
                        value={amount}
                        onChange={(e) => onAmountChange(e.target.value)}
                    />
                    <div className="flex flex-wrap gap-2">
                        {shortcuts.map((s) => (
                            <Button
                                key={s.label}
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => onAmountChange(String(s.value))}
                            >
                                {s.label}
                            </Button>
                        ))}
                    </div>
                </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-2 text-sm">
                <span className="font-semibold">
                    {t('Total', 'Total')} {formatXAF(total)}
                </span>
                <span className="text-muted-foreground">·</span>
                <span>
                    {t('Versé', 'Paid')} <strong>{formatXAF(paid)}</strong>
                </span>
                <span className="text-muted-foreground">·</span>
                <span className={cn(rest > 0 ? 'text-destructive font-medium' : 'text-muted-foreground')}>
                    {t('Reste', 'Balance')} {formatXAF(rest)}
                </span>
            </div>
        </div>
    );
}
