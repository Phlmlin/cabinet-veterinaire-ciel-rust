import { todayISO } from '@/lib/format';
import { apiFetch } from '@/lib/http';

export type EmploymentContractType = 'cdi' | 'cdd' | 'stage' | 'prestation';
export type EmployeeStatus = 'en_poste' | 'sorti';

export type EmployeeContract = {
    id: string;
    employee_id: string;
    contract_type: EmploymentContractType;
    start_date: string;
    end_date: string | null;
    salary_xaf: number;
    file_path: string | null;
    notes: string | null;
    created_at: string;
    days_until?: number | null;
    is_expiring_soon?: boolean;
    is_expired?: boolean;
};

export const CONTRACT_TYPES: EmploymentContractType[] = ['cdi', 'cdd', 'stage', 'prestation'];

export function contractTypeLabel(type: string, t: (fr: string, en: string) => string): string {
    switch (type) {
        case 'cdi':
            return t('CDI', 'Permanent');
        case 'cdd':
            return t('CDD', 'Fixed-term');
        case 'stage':
            return t('Stage', 'Internship');
        case 'prestation':
            return t('Prestation', 'Service provider');
        default:
            return type;
    }
}

export function employeeStatusLabel(status: string, t: (fr: string, en: string) => string): string {
    return status === 'sorti' ? t('Sorti', 'Left') : t('En poste', 'Active');
}

export function currentContract<T extends { start_date: string; end_date: string | null }>(contracts: T[]): T | null {
    if (contracts.length === 0) return null;
    const today = todayISO();
    const sorted = [...contracts].sort((a, b) => b.start_date.localeCompare(a.start_date));
    const active = sorted.find((c) => c.start_date <= today && (!c.end_date || c.end_date >= today));
    return active ?? sorted[0]!;
}

export function daysUntil(iso: string | null | undefined): number | null {
    if (!iso) return null;
    const a = new Date(`${todayISO()}T12:00:00Z`).getTime();
    const b = new Date(`${iso}T12:00:00Z`).getTime();
    if (Number.isNaN(b)) return null;
    return Math.round((b - a) / 86400000);
}

export function contractMonths(start: string, end: string | null): number | null {
    if (!end) return null;
    const s = new Date(`${start}T12:00:00Z`);
    const e = new Date(`${end}T12:00:00Z`);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
    return Math.max(Math.round((e.getTime() - s.getTime()) / (86400000 * 30.44)), 0);
}

export function isExpiringSoon(end: string | null | undefined): boolean {
    const d = daysUntil(end);
    return d !== null && d >= 0 && d <= 30;
}

export function isExpired(end: string | null | undefined): boolean {
    const d = daysUntil(end);
    return d !== null && d < 0;
}

export function sanitizeFileName(name: string): string {
    return (
        name
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-zA-Z0-9._-]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 80) || 'contrat'
    );
}

export const CONTRACT_ACCEPT = 'application/pdf,image/jpeg,image/png';
export const CONTRACT_MAX_SIZE = 10 * 1024 * 1024;

async function contractFileRequest(path: string, init?: RequestInit) {
    const url = path ? `/api/contracts?path=${encodeURIComponent(path)}` : '/api/contracts';
    const response = await apiFetch(url, init);
    if (!response.ok) {
        const msg = await response.text().catch(() => '');
        throw new Error(msg || 'Opération sur le fichier impossible.');
    }
    return response;
}

export async function uploadContractFile(employeeId: string, contractId: string, file: File): Promise<string> {
    if (file.size > CONTRACT_MAX_SIZE) throw new Error('Fichier trop volumineux (10 Mo maximum).');
    const allowed = ['application/pdf', 'image/jpeg', 'image/png'];
    if (!allowed.includes(file.type)) throw new Error('Format non accepté (PDF, JPG ou PNG).');
    const path = `employees/${employeeId}/${contractId}-${sanitizeFileName(file.name)}`;
    await contractFileRequest(path, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
    });
    return path;
}

export async function removeContractFiles(paths: string[]) {
    for (let start = 0; start < paths.length; start += 1000) {
        await contractFileRequest('', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(paths.slice(start, start + 1000)),
        });
    }
}

export async function openContractFile(path: string) {
    const response = await contractFileRequest(path);
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = path.split('/').pop()?.slice(37) || 'contrat';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
