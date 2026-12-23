import { useEffect, useState } from 'react';
import { usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/http';
import { useI18n } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import type { SharedPageProps } from '@/types';

export type DeletionKind = 'client' | 'animal' | 'employee';

type Impact = Record<string, number | string[] | undefined>;

const DESTROYED_KEYS = [
    'animals',
    'consultations',
    'vaccinations',
    'prescriptions',
    'appointments',
    'contracts',
] as const;
const KEPT_KEYS = ['invoices_kept', 'payments_kept'] as const;

function basePathFor(kind: DeletionKind): string {
    if (kind === 'client') return '/clients';
    if (kind === 'animal') return '/animaux';
    return '/employes';
}

function labelFor(key: string, n: number, t: (fr: string, en: string) => string): string {
    switch (key) {
        case 'animals':
            return t(`${n} animal${n > 1 ? 'ux' : ''}`, `${n} animal${n > 1 ? 's' : ''}`);
        case 'consultations':
            return t(`${n} consultation${n > 1 ? 's' : ''}`, `${n} consultation${n > 1 ? 's' : ''}`);
        case 'vaccinations':
            return t(`${n} vaccin${n > 1 ? 's' : ''}`, `${n} vaccination${n > 1 ? 's' : ''}`);
        case 'prescriptions':
            return t(`${n} ordonnance${n > 1 ? 's' : ''}`, `${n} prescription${n > 1 ? 's' : ''}`);
        case 'appointments':
            return t(`${n} rendez-vous`, `${n} appointment${n > 1 ? 's' : ''}`);
        case 'contracts':
            return t(`${n} contrat${n > 1 ? 's' : ''}`, `${n} contract${n > 1 ? 's' : ''}`);
        case 'invoices_kept':
            return t(`${n} facture${n > 1 ? 's' : ''}`, `${n} invoice${n > 1 ? 's' : ''}`);
        case 'payments_kept':
            return t(`${n} encaissement${n > 1 ? 's' : ''}`, `${n} payment${n > 1 ? 's' : ''}`);
        default:
            return `${n} ${key}`;
    }
}

export function DeleteRecordDialog({
    kind,
    id,
    name,
    onDeleted,
    className,
}: {
    kind: DeletionKind;
    id: string;
    name: string;
    onDeleted: () => void;
    className?: string;
}) {
    const { t } = useI18n();
    const { props } = usePage<SharedPageProps>();
    const isAdmin = props.auth?.isAdmin ?? false;
    const [open, setOpen] = useState(false);
    const [reason, setReason] = useState('');
    const [confirmText, setConfirmText] = useState('');
    const [impact, setImpact] = useState<Impact | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [deleting, setDeleting] = useState(false);

    useEffect(() => {
        if (!open || !isAdmin) return;
        let cancelled = false;
        setIsLoading(true);
        apiFetch(`${basePathFor(kind)}/${id}/impact`, { headers: { Accept: 'application/json' } })
            .then(async (res) => {
                if (!res.ok) throw new Error('Impact fetch failed');
                return (await res.json()) as Impact;
            })
            .then((data) => {
                if (!cancelled) setImpact(data);
            })
            .catch(() => {
                if (!cancelled) setImpact({});
            })
            .finally(() => {
                if (!cancelled) setIsLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [open, isAdmin, kind, id]);

    if (!isAdmin) return null;

    const num = (k: string) => (typeof impact?.[k] === 'number' ? (impact[k] as number) : 0);
    const destroyed = DESTROYED_KEYS.filter((k) => num(k) > 0).map((k) => labelFor(k, num(k), t));
    const kept = KEPT_KEYS.filter((k) => num(k) > 0).map((k) => labelFor(k, num(k), t));
    const hasHistory = destroyed.length > 0 || kept.length > 0;
    const confirmed = !hasHistory || confirmText.trim().toUpperCase() === 'SUPPRIMER';

    const handleDelete = async () => {
        if (!reason.trim() || !confirmed) return;
        setDeleting(true);
        try {
            const res = await apiFetch(`${basePathFor(kind)}/${id}`, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({ reason: reason.trim() }),
            });
            if (!res.ok) {
                const payload = (await res.json().catch(() => null)) as { message?: string } | null;
                toast.error(payload?.message || t('Suppression impossible.', 'Deletion failed.'));
                return;
            }
            toast.success(t('Fiche supprimée.', 'Record deleted.'));
            setOpen(false);
            setReason('');
            setConfirmText('');
            onDeleted();
        } catch {
            toast.error(t('Suppression impossible.', 'Deletion failed.'));
        } finally {
            setDeleting(false);
        }
    };

    return (
        <>
            <Button variant="destructive" size="sm" className={className} onClick={() => setOpen(true)}>
                <Trash2 className="size-4" /> {t('Supprimer', 'Delete')}
            </Button>

            <AlertDialog
                open={open}
                onOpenChange={(o) => {
                    setOpen(o);
                    if (!o) {
                        setReason('');
                        setConfirmText('');
                    }
                }}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {t('Supprimer définitivement', 'Delete permanently')} : {name}
                        </AlertDialogTitle>
                        <AlertDialogDescription asChild>
                            <div className="grid gap-2 text-sm">
                                {isLoading ? (
                                    <span>{t('Analyse en cours...', 'Analysing...')}</span>
                                ) : hasHistory ? (
                                    <>
                                        {destroyed.length > 0 ? (
                                            <span>
                                                {t('Cette suppression détruira :', 'This deletion will destroy:')}{' '}
                                                {destroyed.join(', ')}.
                                            </span>
                                        ) : null}
                                        {kept.length > 0 ? (
                                            <span>
                                                {t('Seront conservées :', 'Will be kept:')} {kept.join(', ')}
                                                {kind === 'client'
                                                    ? t(
                                                          ', qui garderont le nom du client.',
                                                          ", which will keep the client's name.",
                                                      )
                                                    : '.'}
                                            </span>
                                        ) : null}
                                    </>
                                ) : (
                                    <span>
                                        {t('Cette fiche ne contient aucun historique.', 'This record has no history.')}
                                    </span>
                                )}
                                <span className="text-xs">
                                    {t('Cette action est irréversible.', 'This action cannot be undone.')}
                                </span>
                            </div>
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <div className="grid gap-3">
                        <div className="grid gap-1.5">
                            <Label className="text-xs">{t('Motif (obligatoire)', 'Reason (required)')}</Label>
                            <Input value={reason} onChange={(e) => setReason(e.target.value)} />
                        </div>
                        {hasHistory ? (
                            <div className="grid gap-1.5">
                                <Label className="text-xs">
                                    {t('Saisissez SUPPRIMER pour confirmer', 'Type SUPPRIMER to confirm')}
                                </Label>
                                <Input
                                    value={confirmText}
                                    onChange={(e) => setConfirmText(e.target.value)}
                                    placeholder="SUPPRIMER"
                                />
                            </div>
                        ) : null}
                    </div>

                    <AlertDialogFooter>
                        <AlertDialogCancel>{t('Annuler', 'Cancel')}</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={!reason.trim() || !confirmed || deleting}
                            onClick={(e) => {
                                e.preventDefault();
                                void handleDelete();
                            }}
                        >
                            {t('Supprimer définitivement', 'Delete permanently')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
