import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "../../components/Button";
import { ConfirmDialog } from "../../components/Dialog";
import { EmptyState, QueryState } from "../../components/Feedback";
import { Field } from "../../components/Field";
import { Card, PageHeader } from "../../components/Layout";
import { Pagination } from "../../components/Pagination";
import { StatusBadge } from "../../components/StatusBadge";
import { Table } from "../../components/Table";
import { useApiMutation } from "../../hooks/useApiMutation";
import { useDebounced } from "../../hooks/useDebounced";
import { useListParams } from "../../hooks/useListParams";
import { recipientsApi } from "../../services/recipients";
import type { Recipient } from "../../types/api";
import { formatDate } from "../../utils/format";
import { ImportDialog } from "./ImportDialog";
import { RecipientDialog } from "./RecipientDialog";

type OpenDialog = { type: "add" | "import" } | { type: "edit" | "remove"; recipient: Recipient };

export function RecipientsPage() {
  const { page, get, change } = useListParams();
  const search = get("search");
  const [text, setText] = useState(search);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);

  const typed = useDebounced(text.trim());
  useEffect(() => {
    if (typed !== search) change("search", typed);
    // Only typing should start a search, not the URL change that follows it.
  }, [typed]);
  useEffect(() => {
    // The URL changed by itself, for example with the menu link to this page.
    if (search !== typed) setText(search);
  }, [search]);

  const query = useQuery({
    queryKey: ["recipients", { page, search }],
    queryFn: () => recipientsApi.list({ page, search }),
    placeholderData: keepPreviousData,
  });
  const remove = useApiMutation(recipientsApi.remove, close);

  return (
    <>
      <PageHeader
        title="Recipients"
        actions={
          <>
            <Button variant="secondary" onClick={() => setDialog({ type: "import" })}>
              Import CSV
            </Button>
            <Button onClick={() => setDialog({ type: "add" })}>
              <Plus aria-hidden className="size-4" />
              Add recipient
            </Button>
          </>
        }
      />
      <div className="max-w-sm">
        <Field
          label="Search by name or email"
          type="search"
          maxLength={200}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </div>
      <Card>
        <QueryState query={query}>
          {({ data, pagination }) => (
            <>
              {data.length > 0 ? (
                <Table label="Recipients" columns={["Name", "Email", "Status", "Added", "Actions"]}>
                  {data.map((recipient) => (
                    <tr key={recipient.id}>
                      <td className="max-w-48 truncate font-medium">{recipient.name}</td>
                      <td>{recipient.email}</td>
                      <td>
                        <StatusBadge status={recipient.status} />
                      </td>
                      <td className="whitespace-nowrap">{formatDate(recipient.createdAt)}</td>
                      <td>
                        <span className="flex justify-end">
                          <Button
                            variant="quiet"
                            aria-label={`Edit ${recipient.email}`}
                            onClick={() => setDialog({ type: "edit", recipient })}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="quiet"
                            aria-label={`Remove ${recipient.email}`}
                            onClick={() => {
                              remove.reset();
                              setDialog({ type: "remove", recipient });
                            }}
                          >
                            Remove
                          </Button>
                        </span>
                      </td>
                    </tr>
                  ))}
                </Table>
              ) : (
                <EmptyState title={search ? "Nobody matches your search" : "No recipients yet"}>
                  {!search && <p>Add people one at a time, or import a CSV file.</p>}
                </EmptyState>
              )}
              <Pagination pagination={pagination} onChange={(next) => change("page", String(next))} />
            </>
          )}
        </QueryState>
      </Card>
      {dialog?.type === "import" && <ImportDialog onClose={close} />}
      {dialog?.type === "add" && <RecipientDialog onClose={close} />}
      {dialog?.type === "edit" && <RecipientDialog recipient={dialog.recipient} onClose={close} />}
      {dialog?.type === "remove" && (
        <ConfirmDialog
          title="Remove this recipient?"
          confirmLabel="Remove"
          danger
          mutation={remove}
          onConfirm={() => remove.mutate(dialog.recipient.id)}
          onClose={close}
        >
          <p>
            {dialog.recipient.email} is removed from every campaign and gets no waiting emails. Delivery history and any
            opt-out stay.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
