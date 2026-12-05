import { uk, type TranslationDict } from './uk.js';

const locales: Record<string, TranslationDict> = {
  uk,
};

export function t(locale = 'uk'): TranslationDict {
  return locales[locale] || uk;
}
