export const TOUR_AUTO_KEY = 'ciel-tour-auto';
export const TOUR_SEEN_KEY = 'ciel-tour-seen';

export function getTourAutoDisabled() {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(TOUR_AUTO_KEY) === 'off';
}

export function setTourAutoDisabled(disabled: boolean) {
    if (typeof window === 'undefined') return;
    if (disabled) window.localStorage.setItem(TOUR_AUTO_KEY, 'off');
    else window.localStorage.removeItem(TOUR_AUTO_KEY);
}
