import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { campaignsApi } from "../../services/campaigns";
import type { CampaignStatus } from "../../types/api";

export const isActive = (campaign: { status: CampaignStatus }) =>
  campaign.status === "QUEUED" || campaign.status === "PROCESSING";

/** While emails are being sent, ask again every two seconds. */
const POLL_MS = 2_000;

export const useCampaigns = (params: { page: number; pageSize?: number; status?: CampaignStatus }) =>
  useQuery({
    queryKey: ["campaigns", params],
    queryFn: () => campaignsApi.list(params),
    placeholderData: keepPreviousData,
    refetchInterval: ({ state }) => (state.data?.data.some(isActive) ? POLL_MS : false),
  });

export const useCampaignRecipients = (id: string, page: number) =>
  useQuery({
    queryKey: ["campaign-recipients", id, page],
    queryFn: () => campaignsApi.listRecipients(id, page),
    placeholderData: keepPreviousData,
  });

export const useCampaign = (id: string) =>
  useQuery({
    queryKey: ["campaign", id],
    queryFn: () => campaignsApi.get(id),
    refetchInterval: ({ state }) => (state.data && isActive(state.data) ? POLL_MS : false),
  });
