type T = (fr: string, en: string) => string;

export type AuditChange = { avant: unknown; apres: unknown };

export type AuditUpdateSummary = {
    id?: string;
    label?: string;
    changes?: Record<string, AuditChange>;
};

export const AUDIT_UPDATE_ACTIONS = ['client_updated', 'animal_updated', 'consultation_updated'] as const;

export function isAuditUpdateAction(action: string) {
    return (AUDIT_UPDATE_ACTIONS as readonly string[]).includes(action);
}

export function auditActionLabel(action: string, t: T): string {
    switch (action) {
        case 'client_updated':
            return t('Fiche client modifiée', 'Client record updated');
        case 'animal_updated':
            return t('Fiche animal modifiée', 'Animal record updated');
        case 'consultation_updated':
            return t('Consultation corrigée', 'Consultation updated');
        default:
            return action;
    }
}

export function auditFieldLabel(field: string, t: T): string {
    switch (field) {
        case 'full_name':
            return t('Nom complet', 'Full name');
        case 'phone':
            return t('Téléphone', 'Phone');
        case 'email':
            return t('E-mail', 'Email');
        case 'quartier':
            return t('Quartier', 'Neighbourhood');
        case 'address':
            return t('Adresse', 'Address');
        case 'contract_type':
            return t('Type de contrat', 'Contract type');
        case 'notes':
            return t('Notes internes', 'Internal notes');
        case 'name':
            return t('Nom', 'Name');
        case 'species':
            return t('Espèce', 'Species');
        case 'breed':
            return t('Race', 'Breed');
        case 'sex':
            return t('Sexe', 'Sex');
        case 'birth_date':
            return t('Date de naissance', 'Birth date');
        case 'origin':
            return t('Origine', 'Origin');
        case 'diet':
            return t('Régime', 'Diet');
        case 'weight_kg':
            return t('Poids (kg)', 'Weight (kg)');
        case 'allergies':
            return t('Allergies', 'Allergies');
        case 'consult_date':
            return t('Date de consultation', 'Consultation date');
        case 'temperature_c':
            return t('Température (°C)', 'Temperature (°C)');
        case 'diagnosis':
            return t('Diagnostic', 'Diagnosis');
        case 'treatment':
            return t('Traitement', 'Treatment');
        case 'client_summary':
            return t('Résumé client', 'Client summary');
        case 'internal_note':
            return t('Note interne', 'Internal note');
        default:
            return field;
    }
}

export function auditValueLabel(value: unknown, t: T): string {
    if (value === null || value === undefined || value === '') return t('(vide)', '(empty)');
    if (typeof value === 'boolean') return value ? t('Oui', 'Yes') : t('Non', 'No');
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value as string | number | bigint | symbol);
}

export function parseAuditUpdate(summary: unknown): AuditUpdateSummary | null {
    if (!summary || typeof summary !== 'object') return null;
    const s = summary as AuditUpdateSummary;
    if (!s.changes || typeof s.changes !== 'object') return null;
    return s;
}
