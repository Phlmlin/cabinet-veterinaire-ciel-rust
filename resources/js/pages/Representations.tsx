import { useState } from 'react';
import { Head, router, useForm } from '@inertiajs/react';
import { toast } from 'sonner';
import { AppShell } from '@/components/app/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { CollapsibleSection } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useI18n } from '@/lib/i18n';
import type { Representation } from '@/types';

type Member = { id: string; name: string; locations: string[] };

function BranchForm({ location }: { location?: Representation }) {
    const { t } = useI18n();
    const idPrefix = location ? `branch-${location.id}` : 'branch-new';
    const fields = {
        name: t('Nom du cabinet', 'Branch name'),
        city: t('Ville', 'City'),
        province: t('Province', 'Province'),
        address: t('Adresse', 'Address'),
        phone: t('Téléphone', 'Phone'),
    } as const;
    const keys = Object.keys(fields) as (keyof typeof fields)[];

    const form = useForm({
        name: location?.name ?? '',
        city: location?.city ?? '',
        province: location?.province ?? '',
        address: location?.address ?? '',
        phone: location?.phone ?? '',
        booking_open: location?.booking_open ?? false,
    });
    return (
        <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
                e.preventDefault();
                if (location) form.patch(`/representations/${location.id}`, { preserveScroll: true });
                else form.post('/representations', { preserveScroll: true, onSuccess: () => form.reset() });
            }}
        >
            {keys.map((key) => {
                const fieldId = `${idPrefix}-${key}`;
                return (
                    <div key={key} className="grid gap-1.5">
                        <Label htmlFor={fieldId}>{fields[key]}</Label>
                        <Input
                            id={fieldId}
                            required
                            type={key === 'phone' ? 'tel' : 'text'}
                            value={form.data[key]}
                            aria-invalid={Boolean(form.errors[key])}
                            onChange={(e) => form.setData(key, e.target.value)}
                        />
                        {form.errors[key] && <span className="text-xs text-destructive">{form.errors[key]}</span>}
                    </div>
                );
            })}
            <div className="flex items-center justify-between gap-3 rounded-[var(--control-radius)] border border-border bg-card px-3.5 py-2 sm:col-span-2">
                <Label htmlFor={`${idPrefix}-booking`} className="cursor-pointer">
                    {t('Ouvrir la réservation en ligne', 'Open online booking')}
                </Label>
                <Switch
                    id={`${idPrefix}-booking`}
                    checked={form.data.booking_open}
                    onCheckedChange={(checked) => form.setData('booking_open', checked)}
                />
            </div>
            <div className="sm:col-span-2">
                <Button className="w-fit" disabled={form.processing}>
                    {location ? t('Enregistrer', 'Save') : t('Créer le cabinet', 'Create branch')}
                </Button>
            </div>
        </form>
    );
}

export default function Representations({ locations, members }: { locations: Representation[]; members: Member[] }) {
    const { t } = useI18n();
    const [busyKey, setBusyKey] = useState<string | null>(null);
    return (
        <AppShell
            eyebrow={t('Administration', 'Administration')}
            title={t('Cabinets', 'Branches')}
            description={t(
                'Gérez vos cabinets, leur ouverture en ligne et les secrétaires affectées.',
                'Manage your clinic branches, online booking status, and assigned secretaries.',
            )}
        >
            <Head title={t('Cabinets — Cabinet Vétérinaire CIEL', 'Branches — Cabinet Vétérinaire CIEL')} />
            {locations.map((location) => (
                <Card key={location.id}>
                    <CardHeader>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <CardTitle>{location.name}</CardTitle>
                            <Badge variant={location.booking_open ? 'default' : 'secondary'}>
                                {location.booking_open
                                    ? t('Réservation ouverte', 'Booking open')
                                    : t('Réservation fermée', 'Booking closed')}
                            </Badge>
                        </div>
                        <CardDescription>
                            {location.city} · {location.province}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-5">
                        <CollapsibleSection title={t('Coordonnées et réservation', 'Details and booking')}>
                            <BranchForm location={location} />
                        </CollapsibleSection>
                        <fieldset className="space-y-2.5">
                            <legend className="text-sm font-medium text-foreground">
                                {t('Personnel affecté', 'Assigned staff')}
                            </legend>
                            {members.length === 0 ? (
                                <p className="text-sm text-muted-foreground">
                                    {t(
                                        'Créez un compte de secrétaire dans Équipe pour l’affecter ici.',
                                        'Create a secretary account in Team to assign them here.',
                                    )}
                                </p>
                            ) : (
                                <div className="flex flex-wrap gap-2.5">
                                    {members.map((member) => {
                                        const key = `${location.id}:${member.id}`;
                                        const checkboxId = `assign-${location.id}-${member.id}`;
                                        const assigned = member.locations.includes(location.id);
                                        return (
                                            <Label
                                                htmlFor={checkboxId}
                                                key={member.id}
                                                className="flex cursor-pointer items-center gap-2.5 rounded-[var(--control-radius)] border border-border bg-card px-3 py-2 text-sm font-normal transition-colors hover:bg-accent/50"
                                            >
                                                <Checkbox
                                                    id={checkboxId}
                                                    checked={assigned}
                                                    disabled={busyKey === key}
                                                    onCheckedChange={(checked) => {
                                                        setBusyKey(key);
                                                        router.put(
                                                            `/representations/${location.id}/personnel/${member.id}`,
                                                            { assigned: checked === true },
                                                            {
                                                                preserveScroll: true,
                                                                onError: () =>
                                                                    toast.error(
                                                                        t(
                                                                            'Affectation impossible.',
                                                                            'Assignment failed.',
                                                                        ),
                                                                    ),
                                                                onFinish: () => setBusyKey(null),
                                                            },
                                                        );
                                                    }}
                                                />
                                                {member.name}
                                            </Label>
                                        );
                                    })}
                                </div>
                            )}
                        </fieldset>
                    </CardContent>
                </Card>
            ))}
            <Card>
                <CardHeader>
                    <CardTitle>{t('Nouveau cabinet', 'New branch')}</CardTitle>
                    <CardDescription>
                        {t(
                            'Après la création, sélectionnez le cabinet et renseignez ses horaires dans Disponibilités.',
                            'After creating a branch, select it and configure its opening hours in Availability.',
                        )}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <BranchForm />
                </CardContent>
            </Card>
        </AppShell>
    );
}
