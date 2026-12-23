export function isValidGabonPhone(raw: string): boolean {
    const cleaned = raw.trim().replace(/[\s().-]+/g, '');
    if (cleaned.length < 8 || raw.trim().length > 20) return false;
    if (!/^\+?\d+$/.test(cleaned)) return false;
    if (cleaned.startsWith('+241')) {
        const rest = cleaned.slice(4);
        return /^(?:0\d{8}|[1-9]\d{7})$/.test(rest);
    }
    if (cleaned.startsWith('00241')) {
        const rest = cleaned.slice(5);
        return /^(?:0\d{8}|[1-9]\d{7})$/.test(rest);
    }
    return /^0\d{7,8}$/.test(cleaned);
}

export function isNonSundayISODate(iso: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    const d = new Date(`${iso}T12:00:00Z`);
    if (Number.isNaN(d.getTime())) return false;
    return d.getUTCDay() !== 0;
}
