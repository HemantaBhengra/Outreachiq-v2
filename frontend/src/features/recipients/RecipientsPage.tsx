import { RiAddLine } from "@remixicon/react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "@/components/base/toast/toast";
import { Button } from "../../components/Button";
import { Checkbox } from "../../components/Checkbox";
import { ConfirmDialog } from "../../components/Dialog";
import { EmptyState, ErrorAlert, QueryState } from "../../components/Feedback";
import { Field, SelectField } from "../../components/Field";
import { Card, PageHeader } from "../../components/Layout";
import { Pagination } from "../../components/Pagination";
import { StatusBadge } from "../../components/StatusBadge";
import { Table } from "../../components/Table";
import { useApiMutation } from "../../hooks/useApiMutation";
import { useDebounced } from "../../hooks/useDebounced";
import { useListParams } from "../../hooks/useListParams";
import { groupsApi } from "../../services/groups";
import { recipientsApi } from "../../services/recipients";
import type { Recipient } from "../../types/api";
import { formatDay, plural } from "../../utils/format";
import { AddToGroupDialog } from "../groups/AddToGroupDialog";
import { useGroups } from "../groups/GroupChoice";
import { GroupsDialog } from "../groups/GroupsDialog";
import { ImportDialog } from "./ImportDialog";
import { RecipientDialog } from "./RecipientDialog";

/** The API accepts this many in one request. */
const MAX_SELECTED = 100;

type OpenDialog = { type: "add" | "import" | "groups" | "addToGroup" } | { type: "edit" | "remove"; recipient: Recipient };

export function RecipientsPage() {
  const { page, get, change } = useListParams();
  const search = get("search");
  const groupId = get("group");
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
    queryKey: ["recipients", { page, search, groupId }],
    queryFn: () => recipientsApi.list({ page, search, groupId }),
    placeholderData: keepPreviousData,
  });
  const remove = useApiMutation(recipientsApi.remove, () => {
    toast.success("Recipient removed");
    setSelected(new Set());
    close();
  });

  const groups = useGroups().data ?? [];
  const group = groups.find(({ id }) => id === groupId);
  // Kept across pages and searches.
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const toggle = (ids: string[], on: boolean) => {
    leave.reset();
    setSelected((current) => new Set(on ? [...current, ...ids] : [...current].filter((id) => !ids.includes(id))));
  };
  const leave = useApiMutation(
    () => groupsApi.removeRecipients(groupId, [...selected]),
    () => {
      toast.success(`${plural(selected.size, "person", "people")} taken out of “${group?.name}”`);
      setSelected(new Set());
    }
  );

  return (
    <>
      <PageHeader
        title="Recipients"
        actions={
          <>
            <Button variant="secondary" onClick={() => setDialog({ type: "groups" })}>
              Groups
            </Button>
            <Button variant="secondary" onClick={() => setDialog({ type: "import" })}>
              Import CSV
            </Button>
            <Button icon={RiAddLine} onClick={() => setDialog({ type: "add" })}>
              Add recipient
            </Button>
          </>
        }
      />
      <div className="grid gap-4 sm:max-w-2xl sm:grid-cols-2">
        <Field
          label="Search by name or email"
          type="search"
          maxLength={200}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        {groups.length > 0 && (
          <SelectField
            label="Group"
            value={group ? groupId : ""}
            onChange={(value) => {
              setSelected(new Set());
              change("group", value);
            }}
            options={[
              { value: "", label: "Everyone" },
              ...groups.map(({ id, name, recipientCount }) => ({ value: id, label: `${name} (${recipientCount})` })),
            ]}
          />
        )}
      </div>
      <Card>
        <QueryState query={query}>
          {({ data, pagination }) => (
            <>
              {data.length > 0 && (
                <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-border-table px-5 py-2 text-body-regular">
                  <Checkbox
                    checked={data.every(({ id }) => selected.has(id))}
                    onChange={(on) => toggle(data.map(({ id }) => id), on)}
                  >
                    {selected.size > 0 ? `${plural(selected.size, "person", "people")} selected` : "Select everyone on this page"}
                  </Checkbox>
                  {selected.size > MAX_SELECTED ? (
                    <p role="alert" className="text-text-error-primary">
                      Select at most {plural(MAX_SELECTED, "person", "people")} at a time.
                    </p>
                  ) : (
                    selected.size > 0 && (
                      <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" onClick={() => setDialog({ type: "addToGroup" })}>
                          Add to a group
                        </Button>
                        {group && (
                          <Button variant="secondary" busy={leave.isPending} onClick={() => leave.mutate(undefined)}>
                            Take out of “{group.name}”
                          </Button>
                        )}
                      </div>
                    )
                  )}
                </div>
              )}
              {leave.error && <ErrorAlert error={leave.error} />}
              {data.length > 0 ? (
                <Table label="Recipients" columns={["Select", "Name", "Email", "Groups", "Status", "Added", "Actions"]}>
                  {data.map((recipient) => (
                    <tr key={recipient.id}>
                      <td className="w-0 pr-0!">
                        <Checkbox
                          aria-label={`Select ${recipient.email}`}
                          checked={selected.has(recipient.id)}
                          onChange={(on) => toggle([recipient.id], on)}
                        />
                      </td>
                      <td className="max-w-48 truncate font-medium">{recipient.name}</td>
                      <td>{recipient.email}</td>
                      <td className="max-w-48 truncate text-text-secondary">{recipient.groups.map(({ name }) => name).join(", ")}</td>
                      <td>
                        <StatusBadge status={recipient.status} />
                      </td>
                      <td className="whitespace-nowrap">{formatDay(recipient.createdAt)}</td>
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
                <EmptyState title={search ? "Nobody matches your search" : group ? "Nobody is in this group" : "No recipients yet"}>
                  {!search && group && <p>Show everyone, select people, then choose “Add to a group”.</p>}
                  {!search && !group && <p>Add people one at a time, or import a CSV file.</p>}
                </EmptyState>
              )}
              <Pagination pagination={pagination} onChange={(next) => change("page", String(next))} />
            </>
          )}
        </QueryState>
      </Card>
      {dialog?.type === "import" && <ImportDialog onClose={close} />}
      {dialog?.type === "groups" && <GroupsDialog onClose={close} />}
      {dialog?.type === "addToGroup" && (
        <AddToGroupDialog
          recipientIds={[...selected]}
          onClose={close}
          onAdded={() => {
            toast.success(`${plural(selected.size, "person", "people")} added to the group`);
            setSelected(new Set());
            close();
          }}
        />
      )}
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
