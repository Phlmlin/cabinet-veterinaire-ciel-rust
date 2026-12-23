import { useEffect, useState } from 'react';
import { ChevronRight, Compass } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { getTourAutoDisabled, setTourAutoDisabled } from './tour-preferences';
import type { TourSection } from './tour-steps';

export function TourMenu({
    open,
    onOpenChange,
    sections,
    onPick,
}: {
    open: boolean;
    onOpenChange: (v: boolean) => void;
    sections: TourSection[];
    onPick: (id: string) => void;
}) {
    const { t } = useI18n();
    const [noAuto, setNoAuto] = useState(false);

    useEffect(() => {
        if (open) setNoAuto(getTourAutoDisabled());
    }, [open]);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Compass className="size-5 text-primary" />
                        {t('Visite guidée', 'Guided tour')}
                    </DialogTitle>
                    <DialogDescription>
                        {t(
                            'Choisissez une section : nous ouvrons la page et expliquons chaque élément important.',
                            'Pick a section: we open the page and explain each important element.',
                        )}
                    </DialogDescription>
                </DialogHeader>

                <ul className="space-y-2">
                    {sections.map((s) => (
                        <li key={s.id}>
                            <button
                                type="button"
                                onClick={() => onPick(s.id)}
                                className="flex w-full items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-left transition-colors hover:bg-secondary cursor-pointer"
                            >
                                <span>
                                    <span className="block text-sm font-medium text-foreground">{s.label}</span>
                                    <span className="block text-xs text-muted-foreground">{s.description}</span>
                                </span>
                                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                            </button>
                        </li>
                    ))}
                </ul>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                    <div className="flex items-center gap-2">
                        <Checkbox
                            id="tour-no-auto"
                            checked={noAuto}
                            onCheckedChange={(v) => {
                                const next = v === true;
                                setNoAuto(next);
                                setTourAutoDisabled(next);
                            }}
                        />
                        <Label htmlFor="tour-no-auto" className="text-xs text-muted-foreground">
                            {t('Ne plus afficher automatiquement', "Don't show automatically again")}
                        </Label>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
                        {t('Fermer', 'Close')}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
