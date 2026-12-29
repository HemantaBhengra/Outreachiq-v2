import {
  RiArrowGoBackLine,
  RiCloseCircleLine,
  RiForbidLine,
  RiMailCheckLine,
  RiSendPlaneFill,
  RiSendPlaneLine,
  RiTimeLine,
} from "@remixicon/react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "@/components/base/toast/toast";
import { Button, buttonClass } from "../../components/Button";
import { ConfirmDialog } from "../../components/Dialog";
import { ErrorAlert, ErrorBox, Notice, QueryState } from "../../components/Feedback";
import { PageHeader, Stat, Stats } from "../../components/Layout";
import { StatusBadge } from "../../components/StatusBadge";
import { useApiMutation } from "../../hooks/useApiMutation";
import { campaignsApi } from "../../services/campaigns";
import type { Campaign, LaunchResult } from "../../types/api";
import { formatDate, formatNumber, plural } from "../../utils/format";
import { sentCount, waitingCount } from "../../utils/stats";
import { useMe } from "../auth/useAuth";
import { CampaignRecipients } from "./CampaignRecipients";
import { EmailPreview } from "./EmailPreview";
import { isActive, useCampaign, useOverview } from "./queries";
import { ScheduleDialog } from "./ScheduleDialog";

function CampaignDetails({ campaign }: { campaign: Campaign }) {
  const { id, status, deliveries, recipientCount } = campaign;
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState<"launch" | "schedule" | "stop" | "delete" | null>(null);
  const [launched, setLaunched] = useState<LaunchResult | null>(null);
  const launch = useApiMutation(
    () => campaignsApi.launch(id),
    (result) => {
      setLaunched(result);
      setConfirm(null);
    }
  );
  const test = useApiMutation(
    () => campaignsApi.sendTest(id),
    ({ email }) =>
      toast.success(`Test on its way to ${email}`, { description: "It can take a minute to arrive.", duration: 10_000 })
  );
  const remove = useApiMutation(
    () => campaignsApi.remove(id),
    () => {
      toast.success("Campaign deleted");
      navigate("/campaigns", { replace: true });
    }
  );
  const stop = useApiMutation(
    () => campaignsApi.stop(id),
    () => {
      setLaunched(null);
      setConfirm(null);
    }
  );
  const me = useMe().data;
  const unschedule = useApiMutation(
    () => campaignsApi.unschedule(id),
    () => toast.success("Schedule cancelled")
  );
  const today = useOverview().data?.today;
  const draft = status === "DRAFT";
  const scheduled = status === "SCHEDULED";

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
                <Button variant="secondary" busy={test.isPending} onClick={() => test.mutate(undefined)}>
                  Send me a test
                </Button>
                <Button variant="secondary" disabled={recipientCount === 0} onClick={() => setConfirm("schedule")}>
                  Schedule
                </Button>
                <Button icon={RiSendPlaneFill} disabled={recipientCount === 0} onClick={() => setConfirm("launch")}>
                  Launch
                </Button>
              </>
            )}
            {scheduled && (
              <Button variant="secondary" busy={unschedule.isPending} onClick={() => unschedule.mutate(undefined)}>
                Cancel schedule
              </Button>
            )}
            {isActive(campaign) && (
              <Button variant="danger" onClick={() => setConfirm("stop")}>
                Stop sending
              </Button>
            )}
            {!isActive(campaign) && (
              <Button variant="secondary" onClick={() => setConfirm("delete")}>
                Delete
              </Button>
            )}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-3 text-body-regular text-text-secondary">
        <StatusBadge status={status} />
        {scheduled && <span>Goes out {formatDate(campaign.scheduledAt)}</span>}
        {campaign.launchedAt && <span>Launched {formatDate(campaign.launchedAt)}</span>}
        {campaign.completedAt && <span>{status === "STOPPED" ? "Stopped" : "Finished"} {formatDate(campaign.completedAt)}</span>}
      </div>
      {campaign.scheduleError && (
        <ErrorBox>This campaign was not sent at its scheduled time. {campaign.scheduleError}</ErrorBox>
      )}
      {scheduled && unschedule.error && <ErrorAlert error={unschedule.error} />}
      {draft && test.error && <ErrorAlert error={test.error} />}
      {launched && (
        <Notice>
          Launched with {plural(launched.deliveries, "email")}.
          {launched.suppressed > 0 && ` ${plural(launched.suppressed, "recipient")} opted out and will get nothing.`}
        </Notice>
      )}
      {stop.data && status === "STOPPED" && (
        <Notice>
          {stop.data.cancelled > 0
            ? `Stopped. ${plural(stop.data.cancelled, "email was", "emails were")} not sent.`
            : "Stopped, but every email had already gone out."}
        </Notice>
      )}
      {!draft && !scheduled && (
        <Stats columns={6} live>
          <Stat icon={RiTimeLine} label="Waiting" value={formatNumber(waitingCount(deliveries))} />
          <Stat icon={RiSendPlaneLine} label="Sent" value={formatNumber(sentCount(deliveries))} hint="Taken by the provider" />
          <Stat icon={RiMailCheckLine} label="Delivered" value={formatNumber(deliveries.delivered)} hint="Confirmed by the provider" />
          <Stat icon={RiArrowGoBackLine} label="Bounced" value={formatNumber(deliveries.bounced)} />
          <Stat icon={RiCloseCircleLine} label="Failed" value={formatNumber(deliveries.failed + deliveries.unknown)} hint="Including unknown results" />
          <Stat icon={RiForbidLine} label="Not sent" value={formatNumber(deliveries.suppressed + deliveries.cancelled)} hint="Opted out, removed or stopped" />
        </Stats>
      )}
      <EmailPreview campaign={campaign} />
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
            “{campaign.subject}” goes to {plural(recipientCount, "recipient")}, except anyone who opted out. You
            cannot change it after the launch.
          </p>
          {me && <p className="mt-2">Replies go to {me.email}.</p>}
          {today && (
            <p className="mt-2">
              You can send {plural(Math.max(0, today.limit - today.used), "more email")} today, of {formatNumber(today.limit)}{" "}
              a day.
            </p>
          )}
        </ConfirmDialog>
      )}
      {confirm === "schedule" && <ScheduleDialog campaign={campaign} onClose={() => setConfirm(null)} />}
      {confirm === "stop" && (
        <ConfirmDialog
          title="Stop sending this campaign?"
          confirmLabel="Stop sending"
          danger
          mutation={stop}
          onConfirm={() => stop.mutate(undefined)}
          onClose={() => setConfirm(null)}
        >
          <p>
            {plural(deliveries.pending + deliveries.queued, "email is", "emails are")} still waiting and will not be sent.
            Emails that already went out, or are going out right now, cannot be taken back. You cannot continue a stopped
            campaign.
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
