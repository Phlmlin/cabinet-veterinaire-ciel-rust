import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export type Lang = 'fr' | 'en';

type I18nValue = {
    lang: Lang;
    setLang: (l: Lang) => void;
    t: (fr: string, en: string) => string;
};

const I18nContext = createContext<I18nValue>({
    lang: 'fr',
    setLang: () => {},
    t: (fr) => fr,
});

export function I18nProvider({ children }: { children: ReactNode }) {
    const [lang, setLangState] = useState<Lang>('fr');

    useEffect(() => {
        try {
            const stored = window.localStorage.getItem('ciel-lang');
            if (stored === 'fr' || stored === 'en') {
                setLangState(stored);
            }
        } catch {
            // ignore storage errors
        }
    }, []);

    const setLang = useCallback((l: Lang) => {
        setLangState(l);
        try {
            window.localStorage.setItem('ciel-lang', l);
        } catch {
            // ignore storage errors
        }
    }, []);

    const t = useCallback((fr: string, en: string) => (lang === 'fr' ? fr : en), [lang]);

    return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>;
}

export function useI18n() {
    return useContext(I18nContext);
}
