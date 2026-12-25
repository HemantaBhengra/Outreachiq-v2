import { http } from "../lib/http";
import type { DeadLetter, Overview, Page } from "../types/api";

export const deliveriesApi = {
  overview: async () => (await http.get<Overview>("/analytics/overview")).data,
  listFailed: async (page: number) =>
    (await http.get<Page<DeadLetter>>("/dead-letters", { params: { page } })).data,
  retry: async (id: string) => void (await http.post(`/dead-letters/${id}/retry`)),
};
