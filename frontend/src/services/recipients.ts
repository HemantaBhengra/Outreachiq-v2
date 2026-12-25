import { http } from "../lib/http";
import type { Page, Recipient } from "../types/api";

export interface RecipientInput {
  name: string;
  email: string;
}

/** The API accepts this many in one request. */
const IMPORT_BATCH = 1_000;

export const recipientsApi = {
  list: async (params: { page: number; pageSize?: number; search?: string; groupId?: string }) =>
    (await http.get<Page<Recipient>>("/recipients", { params })).data,
  create: async (input: RecipientInput) => (await http.post<Recipient>("/recipients", input)).data,
  /** Safe to repeat after an error: people who were already added are skipped. */
  importMany: async (recipients: RecipientInput[], groupId?: string) => {
    const total = { added: 0, skipped: 0 };
    for (let start = 0; start < recipients.length; start += IMPORT_BATCH) {
      const batch = recipients.slice(start, start + IMPORT_BATCH);
      const { data } = await http.post<typeof total>("/recipients/import", { recipients: batch, groupId });
      total.added += data.added;
      total.skipped += data.skipped;
    }
    return total;
  },
  update: async (id: string, input: RecipientInput) =>
    (await http.patch<Recipient>(`/recipients/${id}`, input)).data,
  remove: async (id: string) => void (await http.delete(`/recipients/${id}`)),
};
