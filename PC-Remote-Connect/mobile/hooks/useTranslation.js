import { useLanguageContext } from '../translations/LanguageProvider';

export function useTranslation() {
  return useLanguageContext();
}
