import { Plus } from "lucide-react";
import { Link } from "react-router";
import { buttonClass } from "../../components/Button";
import { EmptyState, QueryState } from "../../components/Feedback";
import { Card, PageHeader } from "../../components/Layout";
import { Pagination } from "../../components/Pagination";
import { useListParams } from "../../hooks/useListParams";
import type { CampaignStatus } from "../../types/api";
import { CampaignTable } from "./CampaignTable";
import { useCampaigns } from "./queries";

const filters: Record<CampaignStatus, string> = {
  DRAFT: "Draft",
  SCHEDULED: "Scheduled",
  QUEUED: "Queued",
  PROCESSING: "Sending",
  COMPLETED: "Completed",
  FAILED: "Failed",
  STOPPED: "Stopped",
};

export function CampaignsPage() {
  const { page, get, change } = useListParams();
  const status = get("status") in filters ? (get("status") as CampaignStatus) : undefined;
  const query = useCampaigns({ page, status });
  return (
    <>
      <PageHeader
        title="Campaigns"
        actions={
          <Link to="/campaigns/new" className={buttonClass()}>
            <Plus aria-hidden className="size-4" />
            New campaign
          </Link>
        }
      />
      <label className="flex items-center gap-2 text-sm">
        Status
        <select
          value={status ?? ""}
          onChange={(event) => change("status", event.target.value)}
          className="rounded-sm border border-line-strong bg-white px-3 py-2"
        >
          <option value="">All</option>
          {Object.entries(filters).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <Card>
        <QueryState query={query}>
          {({ data, pagination }) => (
            <>
              {data.length > 0 ? (
                <CampaignTable campaigns={data} />
              ) : (
                <EmptyState title={status ? "No campaigns with this status" : "No campaigns yet"}>
                  {!status && <p>Write an email, choose who gets it, then launch it.</p>}
                </EmptyState>
              )}
              <Pagination pagination={pagination} onChange={(next) => change("page", String(next))} />
            </>
          )}
        </QueryState>
      </Card>
    </>
  );
}
