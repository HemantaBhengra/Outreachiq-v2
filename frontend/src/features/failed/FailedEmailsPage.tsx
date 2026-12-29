import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "@/components/base/toast/toast";
import { Button } from "../../components/Button";
import { ConfirmDialog } from "../../components/Dialog";
import { EmptyState, QueryState } from "../../components/Feedback";
import { Card, PageHeader } from "../../components/Layout";
import { Pagination } from "../../components/Pagination";
import { StatusBadge } from "../../components/StatusBadge";
import { Table } from "../../components/Table";
import { useApiMutation } from "../../hooks/useApiMutation";
import { useListParams } from "../../hooks/useListParams";
import { deliveriesApi } from "../../services/deliveries";
import type { DeadLetter } from "../../types/api";
import { formatDate } from "../../utils/format";

export function FailedEmailsPage() {
  const { page, change } = useListParams();
  const [selected, setSelected] = useState<DeadLetter | null>(null);
  const query = useQuery({
    queryKey: ["failed", page],
    queryFn: () => deliveriesApi.listFailed(page),
    placeholderData: keepPreviousData,
  });
  const retry = useApiMutation(deliveriesApi.retry, () => {
    toast.success("Trying to send it again");
    setSelected(null);
  });
  return (
    <>
      <PageHeader title="Failed emails" />
      <Card>
        <QueryState query={query}>
          {({ data, pagination }) => (
            <>
              {data.length === 0 ? (
                <EmptyState title="No failed emails">
                  <p>Emails appear here when every attempt has failed.</p>
                </EmptyState>
              ) : (
                <Table label="Failed emails" columns={["Recipient", "Campaign", "Status", "Attempts", "Reason", "When", "Actions"]} numeric={["Attempts"]}>
                  {data.map((letter) => (
                    <tr key={letter.id}>
                      <td>{letter.recipientEmail}</td>
                      <td className="max-w-48 truncate">
                        <Link to={`/campaigns/${letter.campaignId}`} className="link">
                          {letter.campaignName}
                        </Link>
                      </td>
                      <td>
                        <StatusBadge status={letter.status} />
                      </td>
                      <td className="num">{letter.attemptCount}</td>
                      <td className="min-w-48">{letter.lastError}</td>
                      <td className="whitespace-nowrap">{formatDate(letter.failedAt)}</td>
                      <td>
                        <Button
                          variant="quiet"
                          aria-label={`Retry ${letter.recipientEmail}`}
                          onClick={() => {
                            retry.reset();
                            setSelected(letter);
                          }}
                        >
                          Retry
                        </Button>
                      </td>
                    </tr>
                  ))}
                </Table>
              )}
              <Pagination pagination={pagination} onChange={(next) => change("page", String(next))} />
            </>
          )}
        </QueryState>
      </Card>
      {selected && (
        <ConfirmDialog
          title="Send this email again?"
          confirmLabel="Retry"
          mutation={retry}
          onConfirm={() => retry.mutate(selected.id)}
          onClose={() => setSelected(null)}
        >
          <p>
            {selected.status === "UNKNOWN"
              ? `${selected.recipientEmail} may already have this email. Retrying could send it twice.`
              : `${selected.recipientEmail} did not get this email. It is tried up to three more times.`}
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
