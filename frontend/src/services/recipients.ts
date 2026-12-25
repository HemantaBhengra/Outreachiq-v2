import { http } from "../lib/http";
import type { Page, Recipient } from "../types/api";

export interface RecipientInput {
  name: string;
  email: string;
}

export const recipientsApi = {
  list: async (params: { page: number; pageSize?: number; search?: string }) =>
    (await http.get<Page<Recipient>>("/recipients", { params })).data,
  create: async (input: RecipientInput) => (await http.post<Recipient>("/recipients", input)).data,
  update: async (id: string, input: RecipientInput) =>
    (await http.patch<Recipient>(`/recipients/${id}`, input)).data,
  remove: async (id: string) => void (await http.delete(`/recipients/${id}`)),
};
