type T = (fr: string, en: string) => string;

export const APPOINTMENT_STATUSES = ['a_confirmer', 'confirme', 'termine', 'annule', 'absent'] as const;
export const INVOICE_STATUSES = ['emise', 'partiellement_payee', 'payee', 'annulee', 'convertie'] as const;
export const PO_STATUSES = ['a_commander', 'commande', 'recu', 'annule'] as const;
export const CONTRACT_REQUEST_STATUSES = ['nouvelle', 'en_cours', 'acceptee', 'refusee'] as const;
export const PAYMENT_METHODS = ['especes'] as const;

const LABELS: Record<string, [string, string]> = {
    a_confirmer: ['À confirmer', 'To confirm'],
    confirme: ['Confirmé', 'Confirmed'],
    termine: ['Terminé', 'Completed'],
    annule: ['Annulé', 'Cancelled'],
    absent: ['Absent', 'No-show'],
    emise: ['Émise', 'Issued'],
    payee: ['Payée', 'Paid'],
    partiellement_payee: ['Partiellement payée', 'Partially paid'],
    annulee: ['Annulée', 'Cancelled'],
    convertie: ['Convertie', 'Converted'],
    proforma: ['Proforma', 'Proforma'],
    facture: ['Facture', 'Invoice'],
    a_commander: ['À commander', 'To order'],
    commande: ['Commandé', 'Ordered'],
    recu: ['Reçu', 'Received'],
    nouvelle: ['Nouvelle', 'New'],
    en_cours: ['En cours', 'In progress'],
    acceptee: ['Acceptée', 'Accepted'],
    refusee: ['Refusée', 'Declined'],
    especes: ['Espèces', 'Cash'],
    mobile_money: ['Mobile Money', 'Mobile Money'],
    virement: ['Virement', 'Bank transfer'],
    cheque: ['Chèque', 'Cheque'],
    entree: ['Entrée', 'In'],
    sortie: ['Sortie', 'Out'],
};

export function statusLabel(value: string | null | undefined, t: T): string {
    if (!value) return '—';
    const entry = LABELS[value];
    if (!entry) return value.replace(/_/g, ' ');
    return t(entry[0], entry[1]);
}

export function contractLabel(c: string | null | undefined, t: T): string {
    switch (c) {
        case 'ferme':
            return t('Contrat Ferme', 'Farm contract');
        case 'particulier':
            return t('Contrat Particulier', 'Private contract');
        case 'toilettage':
            return t('Contrat Toilettage', 'Grooming contract');
        default:
            return t('Aucun contrat', 'No contract');
    }
}
