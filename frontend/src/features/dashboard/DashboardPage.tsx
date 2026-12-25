import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { buttonClass } from "../../components/Button";
import { EmptyState, QueryState } from "../../components/Feedback";
import { Card, PageHeader, StatTile } from "../../components/Layout";
import { deliveriesApi } from "../../services/deliveries";
import { formatNumber, plural } from "../../utils/format";
import { sentCount, waitingCount } from "../../utils/stats";
import { CampaignTable } from "../campaigns/CampaignTable";
import { useCampaigns } from "../campaigns/queries";

export function DashboardPage() {
  const overview = useQuery({
    queryKey: ["overview"],
    queryFn: deliveriesApi.overview,
    refetchInterval: ({ state }) => (state.data && waitingCount(state.data.deliveries) > 0 ? 2_000 : false),
  });
  const recent = useCampaigns({ page: 1, pageSize: 5 });
  return (
    <>
      <PageHeader
        title="Dashboard"
        actions={
          <Link to="/campaigns/new" className={buttonClass()}>
            New campaign
          </Link>
        }
      />
      <QueryState query={overview}>
        {({ campaigns, recipients, deliveries }) => {
          const attention = deliveries.failed + deliveries.unknown;
          return (
            <>
              <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                <StatTile label="Campaigns" value={formatNumber(campaigns)} />
                <StatTile label="Recipients" value={formatNumber(recipients)} />
                <StatTile label="Emails sent" value={formatNumber(sentCount(deliveries))} hint="Taken by the provider" />
                <StatTile label="Waiting" value={formatNumber(waitingCount(deliveries))} />
                <StatTile label="Failed" value={formatNumber(deliveries.failed)} />
              </dl>
              {attention > 0 && (
                <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-950">
                  {plural(attention, "email needs", "emails need")} your attention.{" "}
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
          <Link to="/campaigns" className="link text-sm">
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
