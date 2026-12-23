import { apiFetch } from '@/lib/http';

export const PENDING_LINK_STORAGE_KEY = 'clinic-pending-link';

type PendingLinkPayload = {
    token: string;
    fullName?: string;
    phone?: string;
};

export function savePendingClientLink(payload: PendingLinkPayload) {
    if (typeof window === 'undefined') return;
    localStorage.setItem(PENDING_LINK_STORAGE_KEY, JSON.stringify(payload));
}

export async function consumePendingClientLink(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    const raw = localStorage.getItem(PENDING_LINK_STORAGE_KEY);
    if (!raw) return false;

    let parsed: PendingLinkPayload | null = null;
    try {
        parsed = JSON.parse(raw) as PendingLinkPayload;
    } catch {
        localStorage.removeItem(PENDING_LINK_STORAGE_KEY);
        return false;
    }
    if (!parsed?.token) {
        localStorage.removeItem(PENDING_LINK_STORAGE_KEY);
        return false;
    }

    try {
        const res = await apiFetch('/auth/claim-link', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
                token: parsed.token,
                full_name: parsed.fullName ?? '',
                phone: parsed.phone ?? '',
            }),
        });
        if (!res.ok) return false;
        localStorage.removeItem(PENDING_LINK_STORAGE_KEY);
        return true;
    } catch {
        return false;
    }
}
