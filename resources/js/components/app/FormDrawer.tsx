import type { ReactNode } from 'react';
import { router, usePage } from '@inertiajs/react';
import { AlertTriangle } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { SharedPageProps } from '@/types';

const GLOBAL_STAFF_PREFIXES = ['/equipe', '/representations', '/parametres', '/journal', '/compte', '/portail'];

interface FormDrawerProps {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    trigger?: ReactNode;
    title: ReactNode;
    description?: ReactNode;
    sectionTitle?: ReactNode;
    sectionIcon?: ReactNode;
    size?: 'md' | 'lg';
    children: ReactNode;
}

export function FormDrawerSection({
    title,
    icon,
    className,
    children,
}: {
    title?: ReactNode;
    icon?: ReactNode;
    className?: string;
    children: ReactNode;
}) {
    return (
        <section className={cn('space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs', className)}>
            {title ? (
                <div className="flex items-center gap-2 text-sm font-semibold text-primary">
                    {icon ? <span className="shrink-0 text-primary">{icon}</span> : null}
                    <span>{title}</span>
                </div>
            ) : null}
            {children}
        </section>
    );
}

export function FormSegmentedTabs<T extends string>({
    value,
    onChange,
    options,
}: {
    value: T;
    onChange: (value: T) => void;
    options: Array<{ value: T; label: ReactNode }>;
}) {
    return (
        <div className="inline-flex w-fit rounded-lg border border-border bg-muted/70 p-1">
            {options.map((opt) => {
                const active = value === opt.value;
                return (
                    <button
                        key={opt.value}
                        type="button"
                        onClick={() => onChange(opt.value)}
                        className={cn(
                            'rounded-md px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
                            active
                                ? 'bg-card text-foreground shadow-xs'
                                : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        {opt.label}
                    </button>
                );
            })}
        </div>
    );
}

export function FormDrawer({
    open,
    onOpenChange,
    trigger,
    title,
    description,
    sectionTitle,
    sectionIcon,
    size = 'md',
    children,
}: FormDrawerProps) {
    const { t } = useI18n();
    const { url, props } = usePage<SharedPageProps>();
    const locations = props.auth?.locations ?? [];
    const pathname = url.split('?')[0] ?? '';
    const needsBranch =
        Boolean(props.auth?.isStaff) &&
        locations.length > 1 &&
        !props.auth?.location &&
        !GLOBAL_STAFF_PREFIXES.some((prefix) => pathname.startsWith(prefix));

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            {trigger ? <SheetTrigger asChild>{trigger}</SheetTrigger> : null}
            <SheetContent
                side="right"
                className={cn(
                    'flex max-h-dvh w-full flex-col gap-0 overflow-hidden p-0',
                    size === 'lg' ? 'sm:max-w-[640px]' : 'sm:max-w-[520px]',
                )}
            >
                <SheetHeader className="shrink-0 border-b border-border bg-card px-5 py-3.5 pr-12 text-left sm:px-6 sm:py-4">
                    <SheetTitle className="font-display text-lg font-bold text-foreground">{title}</SheetTitle>
                    {description ? (
                        <SheetDescription className="text-xs text-muted-foreground">{description}</SheetDescription>
                    ) : null}
                </SheetHeader>

                <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-background p-4 sm:p-5">
                    {needsBranch ? (
                        <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-foreground">
                            <div className="flex items-start gap-2">
                                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                                <div className="min-w-0 flex-1 space-y-2">
                                    <p className="font-medium">
                                        {t(
                                            'Sélectionnez un cabinet avant d’enregistrer cette opération.',
                                            'Select a branch before saving this operation.',
                                        )}
                                    </p>
                                    <Select
                                        onValueChange={(value) =>
                                            router.post(
                                                '/representation-active',
                                                { location: value },
                                                { preserveScroll: true },
                                            )
                                        }
                                    >
                                        <SelectTrigger className="h-8 w-full bg-card text-xs">
                                            <SelectValue placeholder={t('Choisir un cabinet…', 'Choose a branch…')} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {locations.map((loc) => (
                                                <SelectItem key={loc.id} value={loc.id}>
                                                    {loc.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </div>
                    ) : null}
                    {sectionTitle ? (
                        <FormDrawerSection title={sectionTitle} icon={sectionIcon}>
                            {children}
                        </FormDrawerSection>
                    ) : (
                        <div className="space-y-4">{children}</div>
                    )}
                </div>
            </SheetContent>
        </Sheet>
    );
}
