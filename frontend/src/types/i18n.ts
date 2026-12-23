export type AppLang = 'id' | 'en';

export type Translator = (key: string, vars?: Record<string, string | number>) => string;
