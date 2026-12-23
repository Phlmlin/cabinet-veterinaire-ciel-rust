import type { ReactNode } from 'react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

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
    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            {trigger ? <SheetTrigger asChild>{trigger}</SheetTrigger> : null}
            <SheetContent
                side="right"
                className={cn(
                    'flex w-full flex-col gap-0 overflow-hidden p-0',
                    size === 'lg' ? 'sm:max-w-[660px]' : 'sm:max-w-[540px]',
                )}
            >
                <SheetHeader className="shrink-0 border-b border-border bg-card px-6 py-4 pr-12 text-left">
                    <SheetTitle className="font-display text-lg font-bold text-foreground">{title}</SheetTitle>
                    {description ? (
                        <SheetDescription className="text-xs text-muted-foreground">{description}</SheetDescription>
                    ) : null}
                </SheetHeader>

                <div className="flex-1 overflow-y-auto bg-background p-5 sm:p-6">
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
