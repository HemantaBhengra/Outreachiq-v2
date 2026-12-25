import { Rocket } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Button, buttonClass } from "../../components/Button";
import { ConfirmDialog } from "../../components/Dialog";
import { Notice, QueryState } from "../../components/Feedback";
import { Card, PageHeader, StatTile } from "../../components/Layout";
import { StatusBadge } from "../../components/StatusBadge";
import { useApiMutation } from "../../hooks/useApiMutation";
import { campaignsApi } from "../../services/campaigns";
import type { Campaign, LaunchResult } from "../../types/api";
import { formatDate, formatNumber, plural } from "../../utils/format";
import { sentCount, waitingCount } from "../../utils/stats";
import { CampaignRecipients } from "./CampaignRecipients";
import { isActive, useCampaign } from "./queries";

function CampaignDetails({ campaign }: { campaign: Campaign }) {
  const { id, status, deliveries, recipientCount } = campaign;
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState<"launch" | "delete" | null>(null);
  const [launched, setLaunched] = useState<LaunchResult | null>(null);
  const launch = useApiMutation(
    () => campaignsApi.launch(id),
    (result) => {
      setLaunched(result);
      setConfirm(null);
    }
  );
  const remove = useApiMutation(
    () => campaignsApi.remove(id),
    () => navigate("/campaigns", { replace: true })
  );
  const draft = status === "DRAFT";

  return (
    <>
      <PageHeader
        title={campaign.name}
        actions={
          <>
            {draft && (
              <>
                <Link to="edit" className={buttonClass("secondary")}>
                  Edit
                </Link>
                <Button disabled={recipientCount === 0} onClick={() => setConfirm("launch")}>
                  <Rocket aria-hidden className="size-4" />
                  Launch
                </Button>
              </>
            )}
            {!isActive(campaign) && (
              <Button variant="secondary" onClick={() => setConfirm("delete")}>
                Delete
              </Button>
            )}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
        <StatusBadge status={status} />
        {campaign.launchedAt && <span>Launched {formatDate(campaign.launchedAt)}</span>}
        {campaign.completedAt && <span>Finished {formatDate(campaign.completedAt)}</span>}
      </div>
      {launched && (
        <Notice>
          Launched with {plural(launched.deliveries, "email")}.
          {launched.suppressed > 0 && ` ${plural(launched.suppressed, "recipient")} opted out and will get nothing.`}
        </Notice>
      )}
      {!draft && (
        <dl aria-live="polite" className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          <StatTile label="Waiting" value={formatNumber(waitingCount(deliveries))} />
          <StatTile label="Sent" value={formatNumber(sentCount(deliveries))} hint="Taken by the provider" />
          <StatTile label="Delivered" value={formatNumber(deliveries.delivered)} hint="Confirmed by the provider" />
          <StatTile label="Bounced" value={formatNumber(deliveries.bounced)} />
          <StatTile label="Failed" value={formatNumber(deliveries.failed + deliveries.unknown)} hint="Including unknown results" />
          <StatTile label="Not sent" value={formatNumber(deliveries.suppressed)} hint="Opted out or removed" />
        </dl>
      )}
      <Card title="Email">
        <div className="space-y-3 p-4 text-sm">
          <p>
            <span className="text-slate-600">Subject:</span> <strong>{campaign.subject}</strong>
          </p>
          <p className="max-h-80 overflow-y-auto break-words whitespace-pre-wrap">{campaign.body}</p>
        </div>
      </Card>
      <CampaignRecipients campaign={campaign} />

      {confirm === "launch" && (
        <ConfirmDialog
          title="Launch this campaign?"
          confirmLabel="Launch"
          mutation={launch}
          onConfirm={() => launch.mutate(undefined)}
          onClose={() => setConfirm(null)}
        >
          <p>
            “{campaign.subject}” goes to {plural(recipientCount, "recipient")}, except anyone who opted out. A launch
            cannot be stopped or changed.
          </p>
        </ConfirmDialog>
      )}
      {confirm === "delete" && (
        <ConfirmDialog
          title="Delete this campaign?"
          confirmLabel="Delete"
          danger
          mutation={remove}
          onConfirm={() => remove.mutate(undefined)}
          onClose={() => setConfirm(null)}
        >
          <p>This also deletes its delivery history. Your recipients and their opt-outs stay.</p>
        </ConfirmDialog>
      )}
    </>
  );
}

export function CampaignPage() {
  const { id = "" } = useParams();
  const query = useCampaign(id);
  // The key resets notices and dialogs when another campaign opens.
  return <QueryState query={query}>{(campaign) => <CampaignDetails key={id} campaign={campaign} />}</QueryState>;
}
