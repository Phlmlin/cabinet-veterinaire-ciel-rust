export type ClinicInfo = {
    clinic_name: string;
    clinic_address: string;
    clinic_landmark: string;
    clinic_city: string;
    clinic_phone: string;
    clinic_phone2: string;
    clinic_vet: string;
    clinic_tagline: string;
    clinic_email: string;
    clinic_logo_url: string;
};

export type AppRole = 'admin' | 'secretaire' | 'client';

export type Representation = {
    id: string;
    name: string;
    city: string;
    province: string;
    address: string;
    phone: string;
    booking_open: boolean;
};

export type SharedAuth = {
    locations?: Representation[];
    location?: string | null;
    user: {
        id: string;
        name: string;
        email: string;
        email_verified_at: string | null;
        provider?: string | null;
    } | null;
    profile: {
        id: string;
        full_name: string;
        email: string | null;
        phone: string | null;
        is_active: boolean;
    } | null;
    roles: AppRole[];
    isAdmin: boolean;
    isSecretary: boolean;
    isStaff: boolean;
    isActive: boolean;
};

export type SharedPageProps = {
    name: string;
    status?: string | null;
    auth: SharedAuth;
    clinicLocations?: Representation[];
    bookingLocations: Representation[];
    clinic: ClinicInfo;
    unseen?: {
        agenda: number;
        contrats: number;
        clients: number;
        vaccins: number;
    };
    errors?: Record<string, string>;
};

export type OpeningHour = {
    id: string;
    weekday: number;
    is_open: boolean;
    opens_at: string;
    closes_at: string;
    slot_minutes: number;
    capacity: number;
};

export type ScheduleException = {
    id: string;
    date: string;
    is_closed: boolean;
    opens_at: string | null;
    closes_at: string | null;
    reason: string | null;
};
