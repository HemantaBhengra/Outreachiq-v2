import { useState } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { ErrorAlert, QueryState } from "../../components/Feedback";
import { Field } from "../../components/Field";
import { useApiMutation } from "../../hooks/useApiMutation";
import { groupsApi } from "../../services/groups";
import type { Group } from "../../types/api";
import { plural } from "../../utils/format";
import { useGroups } from "./GroupChoice";

function GroupRow({ group }: { group: Group }) {
  const [mode, setMode] = useState<"rename" | "delete" | null>(null);
  const [name, setName] = useState(group.name);
  const close = () => setMode(null);
  const rename = useApiMutation(groupsApi.rename, close);
  const remove = useApiMutation(groupsApi.remove);
  if (mode === "rename") {
    return (
      <form
        className="space-y-3 px-4 py-3"
        onSubmit={(event) => {
          event.preventDefault();
          rename.mutate({ id: group.id, name });
        }}
      >
        <Field label="Group name" autoFocus maxLength={100} value={name} onChange={(event) => setName(event.target.value)} />
        {rename.error && <ErrorAlert error={rename.error} />}
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={close}>
            Keep “{group.name}”
          </Button>
          <Button type="submit" busy={rename.isPending} disabled={!name.trim()}>
            Rename
          </Button>
        </div>
      </form>
    );
  }
  if (mode === "delete") {
    return (
      <div className="space-y-3 px-4 py-3 text-body-regular">
        <p>Delete “{group.name}”? The people in it stay in your recipients.</p>
        {remove.error && <ErrorAlert error={remove.error} />}
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={close}>
            Keep it
          </Button>
          <Button variant="danger" busy={remove.isPending} onClick={() => remove.mutate(group.id)}>
            Delete group
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3 px-4 py-3 text-body-regular">
      <span className="min-w-0 grow">
        <span className="block truncate text-body-medium text-text-primary">{group.name}</span>
        <span className="block text-text-secondary">{plural(group.recipientCount, "recipient")}</span>
      </span>
      <Button variant="quiet" aria-label={`Rename ${group.name}`} onClick={() => setMode("rename")}>
        Rename
      </Button>
      <Button variant="quiet" aria-label={`Delete ${group.name}`} onClick={() => setMode("delete")}>
        Delete
      </Button>
    </div>
  );
}

export function GroupsDialog({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const query = useGroups();
  const create = useApiMutation(groupsApi.create, () => setName(""));
  return (
    <Dialog title="Groups" onClose={onClose}>
      <p className="text-body-regular text-text-secondary">
        Put people in a group, such as “Customers”, then add the whole group to a campaign. One person can be in several
        groups.
      </p>
      <QueryState query={query}>
        {(groups) =>
          groups.length > 0 && (
            <ul className="max-h-72 divide-y divide-border-table overflow-y-auto rounded-xl border border-border-table">
              {groups.map((group) => (
                <li key={group.id}>
                  <GroupRow group={group} />
                </li>
              ))}
            </ul>
          )
        }
      </QueryState>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          create.mutate(name.trim());
        }}
      >
        <Field label="New group" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} />
        {create.error && <ErrorAlert error={create.error} />}
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button type="submit" busy={create.isPending} disabled={!name.trim()}>
            Create group
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
