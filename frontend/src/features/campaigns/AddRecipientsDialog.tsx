import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { Button } from "../../components/Button";
import { Checkbox } from "../../components/Checkbox";
import { Dialog } from "../../components/Dialog";
import { EmptyState, ErrorAlert, QueryState } from "../../components/Feedback";
import { Field, SelectField } from "../../components/Field";
import { Pagination } from "../../components/Pagination";
import { StatusBadge } from "../../components/StatusBadge";
import { useApiMutation } from "../../hooks/useApiMutation";
import { useDebounced } from "../../hooks/useDebounced";
import { campaignsApi } from "../../services/campaigns";
import { recipientsApi } from "../../services/recipients";
import { plural } from "../../utils/format";
import { useGroups } from "../groups/GroupChoice";

/** The API accepts this many in one request. */
const MAX_SELECTED = 1_000;

interface AddRecipientsDialogProps {
  campaignId: string;
  onClose: () => void;
  onAdded: (result: { added: number; optedOut?: number }) => void;
}

export function AddRecipientsDialog({ campaignId, onClose, onAdded }: AddRecipientsDialogProps) {
  const [text, setText] = useState("");
  const [page, setPage] = useState(1);
  // Kept across pages and searches.
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const search = useDebounced(text.trim());
  const params = { page, pageSize: 100, search };
  const query = useQuery({
    queryKey: ["recipients", params],
    queryFn: () => recipientsApi.list(params),
    placeholderData: keepPreviousData,
  });
  const add = useApiMutation(
    () => campaignsApi.addRecipients(campaignId, [...selected]),
    onAdded
  );
  const [groupId, setGroupId] = useState("");
  const groups = useGroups().data ?? [];
  const addGroup = useApiMutation(() => campaignsApi.addGroup(campaignId, groupId), onAdded);

  const toggle = (ids: string[], on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  return (
    <Dialog title="Add recipients" onClose={onClose}>
      {groups.length > 0 && (
        <div className="space-y-3 border-b border-border-table pb-4">
          <div className="flex items-end gap-2">
            <div className="min-w-0 grow">
              <SelectField
                label="Add a whole group"
                value={groupId}
                onChange={setGroupId}
                options={[
                  { value: "", label: "Choose a group" },
                  ...groups.map(({ id, name, recipientCount }) => ({
                    value: id,
                    label: `${name} (${recipientCount})`,
                    disabled: recipientCount === 0,
                  })),
                ]}
              />
            </div>
            <Button busy={addGroup.isPending} disabled={!groupId} onClick={() => addGroup.mutate(undefined)}>
              Add group
            </Button>
          </div>
          {addGroup.error && <ErrorAlert error={addGroup.error} />}
        </div>
      )}
      <Field
        label={groups.length > 0 ? "Or search for people" : "Search"}
        type="search"
        value={text}
        maxLength={200}
        onChange={(event) => {
          setText(event.target.value);
          setPage(1);
        }}
      />
      <QueryState query={query}>
        {({ data, pagination }) => {
          const available = data.filter((recipient) => recipient.status === "SUBSCRIBED").map(({ id }) => id);
          if (data.length === 0) {
            return (
              <EmptyState title={search ? "Nobody matches" : "You have no recipients yet"}>
                {!search && (
                  <Link to="/recipients" className="link">
                    Add recipients first
                  </Link>
                )}
              </EmptyState>
            );
          }
          return (
            <div className="rounded-xl border border-border-table">
              <Checkbox
                className="flex border-b border-border-table px-3 py-2"
                disabled={available.length === 0}
                checked={available.length > 0 && available.every((id) => selected.has(id))}
                onChange={(on) => toggle(available, on)}
              >
                Select everyone on this page
              </Checkbox>
              <ul className="max-h-64 divide-y divide-border-table overflow-y-auto">
                {data.map((recipient) => (
                  <li key={recipient.id}>
                    <Checkbox
                      className="flex px-3 py-2"
                      disabled={recipient.status === "SUPPRESSED"}
                      checked={selected.has(recipient.id)}
                      onChange={(on) => toggle([recipient.id], on)}
                    >
                      <span className="flex items-center gap-3">
                        <span className="min-w-0 grow">
                          <span className="block truncate">{recipient.name}</span>
                          <span className="block truncate text-body-regular text-text-secondary">{recipient.email}</span>
                        </span>
                        {recipient.status === "SUPPRESSED" && <StatusBadge status="SUPPRESSED" />}
                      </span>
                    </Checkbox>
                  </li>
                ))}
              </ul>
              <Pagination pagination={pagination} onChange={setPage} />
            </div>
          );
        }}
      </QueryState>
      {selected.size > MAX_SELECTED && (
        <p role="alert" className="text-body-regular text-text-error-primary">
          Add at most {plural(MAX_SELECTED, "recipient")} at a time.
        </p>
      )}
      {add.error && <ErrorAlert error={add.error} />}
      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          busy={add.isPending}
          disabled={selected.size === 0 || selected.size > MAX_SELECTED}
          onClick={() => add.mutate(undefined)}
        >
          Add {plural(selected.size, "recipient")}
        </Button>
      </div>
    </Dialog>
  );
}
