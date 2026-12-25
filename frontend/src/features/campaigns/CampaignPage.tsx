import { Send } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Button, buttonClass } from "../../components/Button";
import { ConfirmDialog } from "../../components/Dialog";
import { Notice, QueryState } from "../../components/Feedback";
import { Card, PageHeader, Stat, Stats } from "../../components/Layout";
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
                  <Send aria-hidden className="size-4" />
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
      <div className="flex flex-wrap items-center gap-3 text-sm text-ink-soft">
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
        <Stats columns={6} live>
          <Stat label="Waiting" value={formatNumber(waitingCount(deliveries))} />
          <Stat label="Sent" value={formatNumber(sentCount(deliveries))} hint="Taken by the provider" />
          <Stat label="Delivered" value={formatNumber(deliveries.delivered)} hint="Confirmed by the provider" />
          <Stat label="Bounced" value={formatNumber(deliveries.bounced)} />
          <Stat label="Failed" value={formatNumber(deliveries.failed + deliveries.unknown)} hint="Including unknown results" />
          <Stat label="Not sent" value={formatNumber(deliveries.suppressed)} hint="Opted out or removed" />
        </Stats>
      )}
      <Card title="Email">
        {/* The email as a letter on the desk. */}
        <div tabIndex={0} role="region" aria-label="Email preview" className="max-h-[80vh] overflow-y-auto bg-desk px-4 py-6 md:py-10">
          <article className="mx-auto max-w-2xl border-t-4 border-green bg-white px-6 py-8 font-serif shadow-md md:px-14 md:py-12">
            <h3 className="text-2xl leading-snug break-words">{campaign.subject}</h3>
            <p className="mt-6 leading-7 break-words whitespace-pre-wrap">{campaign.body}</p>
            <p className="mt-10 border-t border-line pt-4 font-sans text-sm text-ink-soft">
              An unsubscribe link is added here.
            </p>
          </article>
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
