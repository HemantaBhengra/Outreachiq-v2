import { Link } from "react-router";
import { StatusBadge } from "../../components/StatusBadge";
import { Table } from "../../components/Table";
import type { CampaignSummary } from "../../types/api";
import { formatDate, formatNumber } from "../../utils/format";
import { sentCount } from "../../utils/stats";

export const CampaignTable = ({ campaigns }: { campaigns: CampaignSummary[] }) => (
  <Table
    label="Campaigns"
    columns={["Name", "Status", "Recipients", "Sent", "Failed", "Created"]}
    numeric={["Recipients", "Sent", "Failed"]}
  >
    {campaigns.map((campaign) => (
      <tr key={campaign.id}>
        <td className="max-w-64 truncate font-medium">
          <Link to={`/campaigns/${campaign.id}`} className="link">
            {campaign.name}
          </Link>
        </td>
        <td>
          <StatusBadge status={campaign.status} />
          {campaign.status === "SCHEDULED" && (
            <span className="block text-caption-1-medium text-text-secondary">{formatDate(campaign.scheduledAt)}</span>
          )}
          {campaign.scheduleError && <span className="block text-caption-1-medium text-text-error-primary">Was not sent on time</span>}
        </td>
        <td className="num">{formatNumber(campaign.recipientCount)}</td>
        <td className="num">{formatNumber(sentCount(campaign.deliveries))}</td>
        <td className="num">{formatNumber(campaign.deliveries.failed)}</td>
        <td className="whitespace-nowrap">{formatDate(campaign.createdAt)}</td>
      </tr>
    ))}
  </Table>
);
