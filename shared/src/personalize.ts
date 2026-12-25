/**
 * Placeholders such as {{first_name}} in a subject or email text. The web app
 * uses this file too, so the preview always matches what is sent. Keep it free
 * of Node.js imports.
 */
export interface Person {
  name: string;
  email: string;
}

const values: Record<string, (person: Person) => string> = {
  first_name: ({ name }) => name.trim().split(/\s+/)[0]!,
  name: ({ name }) => name,
  email: ({ email }) => email,
};

export const placeholders = Object.keys(values).map((key) => `{{${key}}}`);

const pattern = () => /\{\{\s*([^{}]*?)\s*\}\}/g;
const lookup = (key: string) => (Object.hasOwn(values, key.toLowerCase()) ? values[key.toLowerCase()] : undefined);

/** Replaces in one pass, so a name that itself contains {{email}} stays as it is. */
export const personalize = (text: string, person: Person): string =>
  text.replace(pattern(), (original, key: string) => lookup(key)?.(person) ?? original);

/** Null if every placeholder is known. A typing mistake must not reach a recipient. */
export function placeholderError(text: string): string | null {
  const unknown = [...text.matchAll(pattern())].find(([, key]) => !lookup(key!))?.[0];
  return unknown ? `${unknown} is not a placeholder. Use ${placeholders.join(", ")}` : null;
}
