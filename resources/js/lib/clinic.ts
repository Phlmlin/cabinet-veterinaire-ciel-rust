import { usePage } from '@inertiajs/react';
import type { ClinicInfo, Representation, SharedPageProps } from '@/types';

export const CLINIC_DEFAULTS: ClinicInfo = {
    clinic_name: 'Cabinet Vétérinaire CIEL',
    clinic_address: 'Derrière la pédiatrie, Avant le Centre des Métiers Jean Violas',
    clinic_landmark: '',
    clinic_city: 'Owendo, Gabon',
    clinic_phone: '+241 077172909',
    clinic_phone2: '+241 062912886',
    clinic_vet: 'Dr. NONTSE LOÏS ALLELA',
    clinic_tagline:
        "Avoir un animal de compagnie c'est votre droit, le faire suivre par un vétérinaire est votre devoir.",
    clinic_email: '',
    clinic_logo_url: '',
};

export type ClinicKey = keyof ClinicInfo;

export const CLINIC_HOURS: { fr: string; en: string }[] = [
    {
        fr: 'Lundi – Vendredi : 08h – 17h (journée continue)',
        en: 'Monday – Friday: 8am – 5pm (non-stop)',
    },
    { fr: 'Samedi : 09h – 16h', en: 'Saturday: 9am – 4pm' },
    { fr: 'Dimanche : fermé', en: 'Sunday: closed' },
];

export function useClinic(): ClinicInfo {
    const page = usePage<SharedPageProps>();
    const shared = page.props?.clinic;
    const clinic: ClinicInfo = { ...CLINIC_DEFAULTS };
    if (shared) {
        for (const key of Object.keys(CLINIC_DEFAULTS) as ClinicKey[]) {
            const val = shared[key];
            if (typeof val === 'string' && val.trim()) {
                clinic[key] = val;
            }
        }
    }
    return clinic;
}

export function useClinicLocations(): Representation[] {
    const page = usePage<SharedPageProps>();
    const clinic = useClinic();
    const shared = page.props?.clinicLocations ?? page.props?.bookingLocations ?? [];
    if (shared.length > 0) {
        return shared;
    }
    return [
        {
            id: 'default',
            name: clinic.clinic_name,
            city: clinic.clinic_city.split(',')[0]?.trim() || 'Owendo',
            province: 'Estuaire',
            address: [clinic.clinic_address, clinic.clinic_landmark].filter(Boolean).join(' — '),
            phone: clinic.clinic_phone,
            booking_open: true,
        },
    ];
}
