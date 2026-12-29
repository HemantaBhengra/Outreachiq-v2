import { RiArrowGoBackLine, RiCloseCircleLine, RiMailCheckLine, RiSendPlaneLine } from "@remixicon/react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { EmptyState, QueryState } from "../../components/Feedback";
import { Card, PageHeader, Stat, Stats } from "../../components/Layout";
import { Pagination } from "../../components/Pagination";
import { Table } from "../../components/Table";
import { useListParams } from "../../hooks/useListParams";
import { deliveriesApi } from "../../services/deliveries";
import { formatNumber, formatPercent } from "../../utils/format";
import { rates, sentCount } from "../../utils/stats";
import { useCampaigns } from "../campaigns/queries";
import { StatusChart } from "./StatusChart";

export function AnalyticsPage() {
  const { page, change } = useListParams();
  const overview = useQuery({ queryKey: ["overview"], queryFn: deliveriesApi.overview });
  const campaigns = useCampaigns({ page });
  return (
    <>
      <PageHeader title="Analytics" />
      <QueryState query={overview}>
        {({ deliveries }) => {
          const { delivered, bounced, failed } = rates(deliveries);
          return (
            <>
              <Stats columns={4}>
                <Stat icon={RiSendPlaneLine} label="Emails sent" value={formatNumber(sentCount(deliveries))} hint="Taken by the provider" />
                <Stat icon={RiMailCheckLine} label="Delivery rate" value={formatPercent(delivered)} hint="Confirmed deliveries ÷ sent" />
                <Stat icon={RiArrowGoBackLine} label="Bounce rate" value={formatPercent(bounced)} hint="Bounced ÷ sent" />
                <Stat icon={RiCloseCircleLine} label="Failure rate" value={formatPercent(failed)} hint="Failed ÷ (sent + failed)" />
              </Stats>
              <Card title="Emails by status">
                {deliveries.total === 0 ? (
                  <EmptyState title="Nothing sent yet">
                    <p>Numbers appear after you launch a campaign.</p>
                  </EmptyState>
                ) : (
                  <div className="px-5 pb-5">
                    <StatusChart stats={deliveries} />
                    <p className="mt-3 text-body-regular text-text-secondary">
                      Accepted emails count as delivered only after the email provider confirms it. The simulated
                      provider never does. Opens and clicks are not tracked.
                    </p>
                  </div>
                )}
              </Card>
            </>
          );
        }}
      </QueryState>
      <Card title="Campaign performance">
        <QueryState query={campaigns}>
          {({ data, pagination }) => (
            <>
              {data.length === 0 ? (
                <EmptyState title="No campaigns yet" />
              ) : (
                <Table
                  label="Campaign performance"
                  columns={["Campaign", "Emails", "Sent", "Delivered", "Bounced", "Failed", "Delivery rate"]}
                  numeric={["Emails", "Sent", "Delivered", "Bounced", "Failed", "Delivery rate"]}
                >
                  {data.map(({ id, name, deliveries }) => (
                    <tr key={id}>
                      <td className="max-w-64 truncate font-medium">
                        <Link to={`/campaigns/${id}`} className="link">
                          {name}
                        </Link>
                      </td>
                      <td className="num">{formatNumber(deliveries.total)}</td>
                      <td className="num">{formatNumber(sentCount(deliveries))}</td>
                      <td className="num">{formatNumber(deliveries.delivered)}</td>
                      <td className="num">{formatNumber(deliveries.bounced)}</td>
                      <td className="num">{formatNumber(deliveries.failed)}</td>
                      <td className="num">{formatPercent(rates(deliveries).delivered)}</td>
                    </tr>
                  ))}
                </Table>
              )}
              <Pagination pagination={pagination} onChange={(next) => change("page", String(next))} />
            </>
          )}
        </QueryState>
      </Card>
    </>
  );
}
