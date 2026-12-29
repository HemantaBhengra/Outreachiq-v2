import { useState } from "react";
import { toast } from "@/components/base/toast/toast";
import { Button } from "../../components/Button";
import { EmptyState, ErrorAlert, QueryState } from "../../components/Feedback";
import { Card } from "../../components/Layout";
import { Pagination } from "../../components/Pagination";
import { StatusBadge } from "../../components/StatusBadge";
import { Table } from "../../components/Table";
import { useApiMutation } from "../../hooks/useApiMutation";
import { campaignsApi } from "../../services/campaigns";
import type { Campaign } from "../../types/api";
import { plural } from "../../utils/format";
import { AddRecipientsDialog } from "./AddRecipientsDialog";
import { useCampaignRecipients } from "./queries";

export function CampaignRecipients({ campaign: { id, status } }: { campaign: Campaign }) {
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const editable = status === "DRAFT";
  const query = useCampaignRecipients(id, page);
  const remove = useApiMutation((recipientId: string) => campaignsApi.removeRecipient(id, recipientId));

  return (
    <Card
      title="Recipients"
      actions={
        editable && (
          <Button variant="secondary" onClick={() => setAdding(true)}>
            Add recipients
          </Button>
        )
      }
    >
      {remove.error && <ErrorAlert error={remove.error} />}
      <QueryState query={query}>
        {({ data, pagination }) => (
          <>
            {data.length > 0 ? (
              <Table label="Campaign recipients" columns={["Name", "Email", "Status", ...(editable ? ["Actions"] : [])]}>
                {data.map((recipient) => (
                  <tr key={recipient.id}>
                    <td className="max-w-48 truncate">{recipient.name}</td>
                    <td>{recipient.email}</td>
                    <td>
                      <StatusBadge status={recipient.status} />
                    </td>
                    {editable && (
                      <td className="text-right">
                        <Button
                          variant="quiet"
                          busy={remove.isPending && remove.variables === recipient.id}
                          aria-label={`Remove ${recipient.email} from this campaign`}
                          onClick={() => remove.mutate(recipient.id)}
                        >
                          Remove
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </Table>
            ) : (
              <EmptyState title="No recipients">{editable && <p>Add someone before you launch.</p>}</EmptyState>
            )}
            <Pagination pagination={pagination} onChange={setPage} />
          </>
        )}
      </QueryState>
      {adding && (
        <AddRecipientsDialog
          campaignId={id}
          onClose={() => setAdding(false)}
          onAdded={({ added, optedOut }) => {
            toast.success(
              `${plural(added, "recipient")} added.`,
              // Longer, because there is more to read.
              optedOut ? { description: `${plural(optedOut, "person", "people")} opted out and stayed out.`, duration: 10_000 } : {}
            );
            setAdding(false);
          }}
        />
      )}
    </Card>
  );
}
