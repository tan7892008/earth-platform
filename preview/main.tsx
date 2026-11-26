import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Atlas, atlasLocales } from '@mineralia/atlas3d';
import type { AtlasLocale } from '@mineralia/atlas3d';
import '@mineralia/atlas3d/styles.css';
import './preview.css';
import { previewProvider } from './provider.ts';

const languageKey = 'mineralia-atlas-language';

function savedLanguage(): AtlasLocale {
  try {
    const stored = localStorage.getItem(languageKey) as AtlasLocale;
    if (atlasLocales.includes(stored)) return stored;
  } catch { /* Local storage may be unavailable. */ }
  return 'ru';
}

function Preview() {
  const [locale, setLocale] = useState(savedLanguage);
  useEffect(() => {
    document.documentElement.lang = locale;
    try { localStorage.setItem(languageKey, locale); } catch { /* Session language is still active. */ }
  }, [locale]);
  return <Atlas provider={previewProvider} locale={locale} onLocaleChange={setLocale} initialMode="tree" />;
}

createRoot(document.getElementById('root')!).render(<Preview />);
