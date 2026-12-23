import { useMemo, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import { FileSignature, Search } from 'lucide-react';
import { AppShell, EmptyState } from '@/components/app/AppShell';
import { useI18n } from '@/lib/i18n';
import { formatDate } from '@/lib/format';
import { contractLabel, statusLabel, CONTRACT_REQUEST_STATUSES } from '@/lib/status';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FormDrawer } from '@/components/app/FormDrawer';
import type { SharedPageProps } from '@/types';

type ContractType = 'ferme' | 'particulier' | 'toilettage';

type RequestRow = {
    id: string;
    request_no: string | null;
    contract_type: ContractType;
    full_name: string;
    phone: string;
    quartier: string | null;
    message: string | null;
    status: string;
    client_id: string | null;
    client_full_name: string | null;
    created_at: string;
};

type SimpleClient = {
    id: string;
    full_name: string;
    phone: string;
    quartier: string | null;
};

type Props = SharedPageProps & {
    requests: RequestRow[];
    clients: SimpleClient[];
};

export default function ContractRequestsPage() {
    const { t } = useI18n();
    const { props } = usePage<Props>();
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState<string>('ouvertes');
    const [linking, setLinking] = useState<RequestRow | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);

    const setStatus = (id: string, status: string) => {
        router.patch(
            `/contrats/${id}/status`,
            { status },
            {
                preserveScroll: true,
                onError: (errs) => toast.error(Object.values(errs)[0] || t('Erreur de mise à jour.', 'Update failed.')),
            },
        );
    };

    const linkClient = (requestId: string, clientId: string | null) => {
        setBusyId(requestId);
        router.post(
            `/contrats/${requestId}/link-client`,
            { client_id: clientId },
            {
                preserveScroll: true,
                onSuccess: () => setLinking(null),
                onError: (errs) =>
                    toast.error(Object.values(errs)[0] || t('Opération impossible.', 'Operation failed.')),
                onFinish: () => setBusyId(null),
            },
        );
    };

    const q = search.trim().toLowerCase();
    const filtered = useMemo(
        () =>
            (props.requests ?? []).filter((r) => {
                if (filter === 'ouvertes' && !['nouvelle', 'en_cours'].includes(r.status)) return false;
                if (filter !== 'ouvertes' && filter !== 'toutes' && r.status !== filter) return false;
                if (!q) return true;
                return (
                    r.full_name.toLowerCase().includes(q) ||
                    r.phone.toLowerCase().includes(q) ||
                    (r.quartier ?? '').toLowerCase().includes(q) ||
                    contractLabel(r.contract_type, t).toLowerCase().includes(q)
                );
            }),
        [props.requests, filter, q, t],
    );

    return (
        <AppShell
            eyebrow={t('Dossiers médicaux', 'Medical records')}
            title={t('Demandes de contrat', 'Contract requests')}
            description={t(
                'Ferme, particulier et toilettage reçus du site',
                'Farm, private and grooming requests from the website',
            )}
        >
            <Head title={t('Contrats — Cabinet Vétérinaire CIEL', 'Contracts — Cabinet Vétérinaire CIEL')} />
            <Card>
                <CardHeader className="gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <FileSignature className="size-4 text-primary" />
                            {t('Demandes reçues', 'Received requests')}
                        </CardTitle>
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative">
                                <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                                <Input
                                    className="w-56 pl-8"
                                    placeholder={t('Nom, téléphone, quartier', 'Name, phone, neighbourhood')}
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                            </div>
                            <Select value={filter} onValueChange={setFilter}>
                                <SelectTrigger className="w-44">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="ouvertes">{t('À traiter', 'To process')}</SelectItem>
                                    <SelectItem value="toutes">{t('Toutes', 'All')}</SelectItem>
                                    {CONTRACT_REQUEST_STATUSES.map((s) => (
                                        <SelectItem key={s} value={s}>
                                            {statusLabel(s, t)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    {filtered.length === 0 ? (
                        <EmptyState
                            title={t('Aucune demande de contrat', 'No contract request')}
                            description={t(
                                "Les demandes envoyées depuis la page d'accueil apparaîtront ici.",
                                'Requests submitted from the homepage will appear here.',
                            )}
                        />
                    ) : (
                        <ul className="divide-y divide-border">
                            {filtered.map((r) => (
                                <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                                    <div className="min-w-0">
                                        <p className="flex flex-wrap items-center gap-2 font-medium text-foreground">
                                            {r.full_name}
                                            <Badge variant="outline">{contractLabel(r.contract_type, t)}</Badge>
                                            <Badge variant={r.status === 'nouvelle' ? 'default' : 'outline'}>
                                                {statusLabel(r.status, t)}
                                            </Badge>
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            {r.phone} {r.quartier ? `· ${r.quartier}` : ''} · {formatDate(r.created_at)}
                                            {r.request_no ? ` · ${r.request_no}` : ''}
                                        </p>
                                        {r.message ? (
                                            <p className="mt-1 max-w-xl text-sm text-muted-foreground">{r.message}</p>
                                        ) : null}
                                        {r.client_id ? (
                                            <p className="mt-1 text-xs">
                                                {t('Client', 'Client')} :{' '}
                                                <Link
                                                    href={`/clients/${r.client_id}`}
                                                    className="text-primary underline"
                                                >
                                                    {r.client_full_name ?? t('Voir la fiche', 'View profile')}
                                                </Link>
                                            </p>
                                        ) : null}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        {!r.client_id ? (
                                            <>
                                                <Button
                                                    size="sm"
                                                    onClick={() => linkClient(r.id, null)}
                                                    disabled={busyId === r.id}
                                                >
                                                    {t('Créer le client', 'Create client')}
                                                </Button>
                                                <Button size="sm" variant="outline" onClick={() => setLinking(r)}>
                                                    {t('Rattacher à un client', 'Link to a client')}
                                                </Button>
                                            </>
                                        ) : null}
                                        <Select value={r.status} onValueChange={(v) => setStatus(r.id, v)}>
                                            <SelectTrigger className="h-8 w-36 text-xs">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {CONTRACT_REQUEST_STATUSES.map((s) => (
                                                    <SelectItem key={s} value={s}>
                                                        {statusLabel(s, t)}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </CardContent>
            </Card>

            <LinkClientDialog
                request={linking}
                clients={props.clients ?? []}
                onClose={() => setLinking(null)}
                onPick={(clientId) => linking && linkClient(linking.id, clientId)}
            />
        </AppShell>
    );
}

function LinkClientDialog({
    request,
    clients,
    onClose,
    onPick,
}: {
    request: RequestRow | null;
    clients: SimpleClient[];
    onClose: () => void;
    onPick: (clientId: string) => void;
}) {
    const { t } = useI18n();
    const [search, setSearch] = useState('');

    const q = search.trim().toLowerCase();
    const list = q
        ? clients.filter((c) => c.full_name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q))
        : clients.slice(0, 20);

    return (
        <FormDrawer
            open={request !== null}
            onOpenChange={(v) => !v && onClose()}
            title={t('Rattacher à un client existant', 'Link to an existing client')}
            description={t(
                'Relie cette demande de contrat de suivi à une fiche client existante.',
                'Link this follow-up contract request to an existing client.',
            )}
            sectionTitle={t('Recherche client', 'Search client')}
        >
            <div className="grid gap-3">
                <div className="grid gap-1.5">
                    <Label className="text-xs">{t('Rechercher', 'Search')}</Label>
                    <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={t('Nom ou téléphone', 'Name or phone')}
                    />
                </div>
                <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-md border border-border">
                    {list.length === 0 ? (
                        <li className="p-4 text-center text-sm text-muted-foreground">
                            {t('Aucun client', 'No client')}
                        </li>
                    ) : (
                        list.map((c) => (
                            <li key={c.id} className="flex items-center justify-between gap-3 p-2.5">
                                <span className="text-sm">
                                    {c.full_name}
                                    <span className="block text-xs text-muted-foreground">
                                        {c.phone} {c.quartier ? `· ${c.quartier}` : ''}
                                    </span>
                                </span>
                                <Button size="sm" variant="outline" onClick={() => onPick(c.id)}>
                                    {t('Choisir', 'Select')}
                                </Button>
                            </li>
                        ))
                    )}
                </ul>
            </div>
        </FormDrawer>
    );
}
