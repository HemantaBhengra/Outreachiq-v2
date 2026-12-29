import { RiAddLine, RiCloseCircleLine, RiErrorWarningFill, RiGroupLine, RiMailSendLine, RiSendPlaneLine, RiTimeLine } from "@remixicon/react";
import { Link } from "react-router";
import { buttonClass } from "../../components/Button";
import { EmptyState, QueryState } from "../../components/Feedback";
import { Card, PageHeader, Stat, Stats } from "../../components/Layout";
import { formatNumber, plural } from "../../utils/format";
import { sentCount, waitingCount } from "../../utils/stats";
import { CampaignTable } from "../campaigns/CampaignTable";
import { useCampaigns, useOverview } from "../campaigns/queries";

export function DashboardPage() {
  const overview = useOverview();
  const recent = useCampaigns({ page: 1, pageSize: 5 });
  return (
    <>
      <PageHeader
        title="Dashboard"
        actions={
          <Link to="/campaigns/new" className={buttonClass()}>
            <RiAddLine aria-hidden className="size-5" />
            New campaign
          </Link>
        }
      />
      <QueryState query={overview}>
        {({ campaigns, recipients, deliveries, today }) => {
          const attention = deliveries.failed + deliveries.unknown;
          return (
            <>
              <Stats columns={5}>
                <Stat icon={RiMailSendLine} label="Campaigns" value={formatNumber(campaigns)} />
                <Stat icon={RiGroupLine} label="Recipients" value={formatNumber(recipients)} />
                <Stat
                  icon={RiSendPlaneLine}
                  label="Emails sent"
                  value={formatNumber(sentCount(deliveries))}
                  hint={`${formatNumber(today.used)} of ${formatNumber(today.limit)} used today`}
                />
                <Stat icon={RiTimeLine} label="Waiting" value={formatNumber(waitingCount(deliveries))} />
                <Stat icon={RiCloseCircleLine} label="Failed" value={formatNumber(deliveries.failed)} />
              </Stats>
              {attention > 0 && (
                <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-2xl bg-notification-error-background px-4 py-3 text-body-medium text-text-primary">
                  <RiErrorWarningFill aria-hidden className="size-5 text-notification-error-foreground" />
                  {plural(attention, "email needs", "emails need")} your attention.
                  <Link to="/failed" className="link">
                    Review failed emails
                  </Link>
                </p>
              )}
            </>
          );
        }}
      </QueryState>
      <Card
        title="Recent campaigns"
        actions={
          <Link to="/campaigns" className="link text-body-medium">
            See all
          </Link>
        }
      >
        <QueryState query={recent}>
          {({ data }) =>
            data.length > 0 ? (
              <CampaignTable campaigns={data} />
            ) : (
              <EmptyState title="No campaigns yet">
                <p>
                  Start by <Link to="/recipients" className="link">adding recipients</Link>, then write a campaign.
                </p>
              </EmptyState>
            )
          }
        </QueryState>
      </Card>
    </>
  );
}
