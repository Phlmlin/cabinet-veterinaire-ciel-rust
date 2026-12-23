import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

import { cn } from '@/lib/utils';

interface CollapsibleSectionProps {
    title: ReactNode;
    defaultOpen?: boolean;
    className?: string;
    contentClassName?: string;
    children: ReactNode;
}

export function CollapsibleSection({
    title,
    defaultOpen = false,
    className,
    contentClassName,
    children,
}: CollapsibleSectionProps) {
    const [open, setOpen] = useState(defaultOpen);
    const panelId = useId();

    return (
        <div className={cn('rounded-[var(--control-radius)] border border-border bg-background/50', className)}>
            <button
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpen((prev) => !prev)}
                className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[var(--control-radius)] px-4 py-2.5 text-left text-sm font-medium text-foreground transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
                <span>{title}</span>
                <ChevronDown
                    className={cn(
                        'size-4 shrink-0 text-muted-foreground transition-transform duration-150',
                        open && 'rotate-180',
                    )}
                />
            </button>
            {open ? (
                <div id={panelId} className={cn('border-t border-border p-4', contentClassName)}>
                    {children}
                </div>
            ) : null}
        </div>
    );
}
