import { http } from "../lib/http";
import type { Campaign, CampaignStatus, CampaignSummary, LaunchResult, Page, Recipient } from "../types/api";

export interface CampaignInput {
  name: string;
  subject: string;
  body: string;
}

export const campaignsApi = {
  list: async (params: { page: number; pageSize?: number; status?: CampaignStatus }) =>
    (await http.get<Page<CampaignSummary>>("/campaigns", { params })).data,
  get: async (id: string) => (await http.get<Campaign>(`/campaigns/${id}`)).data,
  create: async (input: CampaignInput) => (await http.post<Campaign>("/campaigns", input)).data,
  update: async (id: string, input: CampaignInput) =>
    (await http.patch<Campaign>(`/campaigns/${id}`, input)).data,
  remove: async (id: string) => void (await http.delete(`/campaigns/${id}`)),
  sendTest: async (id: string) => (await http.post<{ email: string }>(`/campaigns/${id}/test`)).data,
  schedule: async (id: string, sendAt: string) =>
    (await http.post<Campaign>(`/campaigns/${id}/schedule`, { sendAt })).data,
  unschedule: async (id: string) => (await http.delete<Campaign>(`/campaigns/${id}/schedule`)).data,
  launch: async (id: string) => (await http.post<LaunchResult>(`/campaigns/${id}/launch`)).data,
  stop: async (id: string) => (await http.post<{ cancelled: number }>(`/campaigns/${id}/stop`)).data,
  addGroup: async (id: string, groupId: string) =>
    (await http.post<{ added: number; optedOut: number }>(`/campaigns/${id}/groups`, { groupId })).data,
  listRecipients: async (id: string, page: number) =>
    (await http.get<Page<Recipient>>(`/campaigns/${id}/recipients`, { params: { page } })).data,
  addRecipients: async (id: string, recipientIds: string[]) =>
    (await http.post<{ added: number }>(`/campaigns/${id}/recipients`, { recipientIds })).data,
  removeRecipient: async (id: string, recipientId: string) =>
    void (await http.delete(`/campaigns/${id}/recipients`, { params: { recipientId } })),
};
