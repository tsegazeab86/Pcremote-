import React, { createContext, useContext, useMemo } from 'react';
import { en } from './en';
import { am } from './am';
import { es } from './es';
import { fr } from './fr';
import { de } from './de';
import { zh } from './zh';
import { usePreferencesStore } from '../store/usePreferencesStore';

const DICTIONARIES = { en, am, es, fr, de, zh };

function resolveKey(dict, keyPath) {
  const parts = String(keyPath).split('.');
  let current = dict;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in current) {
      current = current[part];
    } else {
      return undefined;
    }
  }
  return typeof current === 'string' ? current : undefined;
}

const LanguageContext = createContext({
  language: 'en',
  setLanguage: () => {},
  t: (key) => key,
});

export function LanguageProvider({ children }) {
  const language = usePreferencesStore((state) => state.language);
  const setLanguage = usePreferencesStore((state) => state.setLanguage);

  const value = useMemo(() => {
    const activeDict = DICTIONARIES[language] || en;
    const t = (key, fallback) => {
      return resolveKey(activeDict, key) ?? resolveKey(en, key) ?? fallback ?? key;
    };
    return {
      language,
      setLanguage,
      t,
    };
  }, [language, setLanguage]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguageContext() {
  return useContext(LanguageContext);
}
