import type { ReactNode } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

export type DataColumn<T> = {
    id: string;
    header: ReactNode;
    cell: (row: T) => ReactNode;
    className?: string;
    headClassName?: string;
    mobile?: 'title' | 'subtitle' | 'meta' | 'amount' | 'hidden';
    mobileLabel?: ReactNode;
};

export function DataList<T>({
    rows,
    columns,
    rowKey,
    onRowClick,
    footer,
    empty,
    className,
}: {
    rows: T[];
    columns: DataColumn<T>[];
    rowKey: (row: T) => string;
    onRowClick?: (row: T) => void;
    footer?: ReactNode;
    empty?: ReactNode;
    className?: string;
}) {
    if (rows.length === 0 && empty) return <>{empty}</>;

    const title = columns.find((c) => c.mobile === 'title') ?? columns[0];
    if (!title) return null;
    const subtitle = columns.find((c) => c.mobile === 'subtitle');
    const amounts = columns.filter((c) => c.mobile === 'amount');
    const metas = columns.filter((c) => c !== title && c !== subtitle && !amounts.includes(c) && c.mobile !== 'hidden');

    return (
        <div className={className}>
            <div className="hidden overflow-x-auto rounded-[var(--panel-radius)] border border-border md:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            {columns.map((c) => (
                                <TableHead key={c.id} className={c.headClassName ?? c.className}>
                                    {c.header}
                                </TableHead>
                            ))}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.map((row) => (
                            <TableRow
                                key={rowKey(row)}
                                className={onRowClick ? 'cursor-pointer' : undefined}
                                onClick={onRowClick ? () => onRowClick(row) : undefined}
                            >
                                {columns.map((c) => (
                                    <TableCell key={c.id} className={c.className}>
                                        {c.cell(row)}
                                    </TableCell>
                                ))}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
                {footer}
            </div>

            <div className="space-y-2 md:hidden">
                {rows.map((row) => (
                    <div
                        key={rowKey(row)}
                        role={onRowClick ? 'button' : undefined}
                        tabIndex={onRowClick ? 0 : undefined}
                        onClick={onRowClick ? () => onRowClick(row) : undefined}
                        onKeyDown={
                            onRowClick
                                ? (e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                          e.preventDefault();
                                          onRowClick(row);
                                      }
                                  }
                                : undefined
                        }
                        className={cn('clinic-panel p-4 text-sm', onRowClick && 'cursor-pointer active:bg-accent/40')}
                    >
                        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                            <div className="min-w-0">
                                <div className="truncate font-medium text-foreground">{title.cell(row)}</div>
                                {subtitle ? (
                                    <div className="mt-0.5 truncate text-xs text-muted-foreground">
                                        {subtitle.cell(row)}
                                    </div>
                                ) : null}
                            </div>
                            {amounts.length > 0 ? (
                                <div className="shrink-0 text-right">
                                    {amounts.map((c) => (
                                        <div key={c.id} className="text-sm font-semibold text-foreground">
                                            {c.cell(row)}
                                        </div>
                                    ))}
                                </div>
                            ) : null}
                        </div>
                        {metas.length > 0 ? (
                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                {metas.map((c) => (
                                    <span key={c.id} className="flex min-w-0 items-center gap-1">
                                        {c.mobileLabel ? <span className="opacity-70">{c.mobileLabel}</span> : null}
                                        <span className="min-w-0 truncate text-foreground/80">{c.cell(row)}</span>
                                    </span>
                                ))}
                            </div>
                        ) : null}
                    </div>
                ))}
                {footer}
            </div>
        </div>
    );
}
