import { recipientSchema } from "../lib/validation";
import type { RecipientInput } from "../services/recipients";

/** Splits CSV text into rows. Handles quotes, line breaks inside quotes, and ; or tabs as separators. */
export function parseCsv(text: string): string[][] {
  const input = text.replace(/^\uFEFF/, "");
  const firstLine = input.split(/\r?\n/, 1)[0]!;
  const count = (separator: string) => firstLine.split(separator).length;
  const separator = [",", ";", "\t"].reduce((best, next) => (count(next) > count(best) ? next : best));

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endRow = () => {
    row.push(cell);
    rows.push(row);
    row = [];
    cell = "";
  };
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i]!;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (input[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (char === '"' && cell.trim() === "") {
      cell = "";
      quoted = true;
    } else if (char === separator) {
      row.push(cell);
      cell = "";
    } else if (char === "\n") endRow();
    else if (char !== "\r") cell += char;
  }
  if (cell || row.length > 0) endRow();
  return rows;
}

export interface CsvRecipients {
  recipients: RecipientInput[];
  problems: { row: number; message: string }[];
  /** Rows that repeat an email from earlier in the file. */
  repeated: number;
}

const headers = {
  email: ["email", "e-mail", "email address", "e-mail address", "mail"],
  name: ["name", "full name", "display name"],
  first: ["first name", "firstname", "given name"],
  last: ["last name", "lastname", "surname", "family name"],
};

/** Reads names and emails. Null if the first row does not name an email column. */
export function readRecipients(text: string): CsvRecipients | null {
  const [head = [], ...rows] = parseCsv(text);
  const titles = head.map((title) => title.trim().toLowerCase().replaceAll("_", " "));
  const column = (names: string[]) => titles.findIndex((title) => names.includes(title));
  const at = { email: column(headers.email), name: column(headers.name), first: column(headers.first), last: column(headers.last) };
  if (at.email < 0) return null;

  const result: CsvRecipients = { recipients: [], problems: [], repeated: 0 };
  const seen = new Set<string>();
  rows.forEach((row, index) => {
    if (row.every((value) => value.trim() === "")) return;
    const value = (position: number) => (row[position] ?? "").trim();
    const name = value(at.name) || `${value(at.first)} ${value(at.last)}`.trim();
    const parsed = recipientSchema.safeParse({ name, email: value(at.email) });
    if (!parsed.success) {
      const field = parsed.error.issues[0]!.path[0];
      const message = field === "email" ? "The email address is missing or not valid" : "The name is missing or not valid";
      result.problems.push({ row: index + 2, message });
      return;
    }
    const key = parsed.data.email.toLowerCase();
    if (seen.has(key)) result.repeated += 1;
    else result.recipients.push(parsed.data);
    seen.add(key);
  });
  return result;
}

/** Excel often saves CSV files in an older Windows encoding instead of UTF-8. */
export function decodeText(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
