import { http } from "../lib/http";
import type { Group } from "../types/api";

/** ?recipientId=a&recipientId=b, without the brackets axios would add. */
const REPEAT = { indexes: null };

export const groupsApi = {
  list: async () => (await http.get<{ data: Group[] }>("/groups")).data.data,
  create: async (name: string) => (await http.post<Group>("/groups", { name })).data,
  rename: async ({ id, name }: { id: string; name: string }) => (await http.patch<Group>(`/groups/${id}`, { name })).data,
  remove: async (id: string) => void (await http.delete(`/groups/${id}`)),
  addRecipients: async (id: string, recipientIds: string[]) =>
    (await http.post<{ added: number }>(`/groups/${id}/recipients`, { recipientIds })).data,
  removeRecipients: async (id: string, recipientId: string[]) =>
    void (await http.delete(`/groups/${id}/recipients`, { params: { recipientId }, paramsSerializer: REPEAT })),
};
