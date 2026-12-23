import { diffDaysISO } from '@/lib/vaccines';

export type ClientEvent = {
    date: string;
    kind: 'rdv' | 'consultation' | 'vaccin' | 'facture' | 'paiement';
    label: string;
    amount?: number;
};

export type ClientLine = {
    key: string;
    id: string | null;
    name: string;
    phone: string;
    quartier: string;
    contract: string;
    isNew: boolean;
    animals: string[];
    events: ClientEvent[];
    billed: number;
    paid: number;
    due: number;
};

export function ageInDays(issueDate: string, today: string): number {
    return Math.max(diffDaysISO(issueDate, today), 0);
}
