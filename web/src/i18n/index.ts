import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import enUS from "@/i18n/locales/en-US";
import viVN from "@/i18n/locales/vi-VN";

export type AppLocale = "vi-VN" | "en-US";

const LOCALE_STORAGE_KEY = "infinite-canvas:locale";
const storedLocale = localStorage.getItem(LOCALE_STORAGE_KEY);
const initialLocale: AppLocale = storedLocale === "en-US" ? "en-US" : "vi-VN";

i18n.use(initReactI18next).init({
    resources: {
        "vi-VN": { translation: viVN },
        "en-US": { translation: enUS },
    },
    lng: initialLocale,
    fallbackLng: "en-US",
    supportedLngs: ["vi-VN", "en-US"],
    initAsync: false,
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
});

export function changeAppLocale(locale: AppLocale) {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    return i18n.changeLanguage(locale);
}

export default i18n;
