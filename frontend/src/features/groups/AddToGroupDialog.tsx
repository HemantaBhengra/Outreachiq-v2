import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { ErrorAlert } from "../../components/Feedback";
import { useApiMutation } from "../../hooks/useApiMutation";
import { groupsApi } from "../../services/groups";
import { plural } from "../../utils/format";
import { GroupChoice, useGroupChoice } from "./GroupChoice";

interface AddToGroupDialogProps {
  recipientIds: string[];
  onClose: () => void;
  onAdded: () => void;
}

export function AddToGroupDialog({ recipientIds, onClose, onAdded }: AddToGroupDialogProps) {
  const choice = useGroupChoice();
  const add = useApiMutation(async () => groupsApi.addRecipients((await choice.resolve())!, recipientIds), onAdded);
  return (
    <Dialog title={`Add ${plural(recipientIds.length, "recipient")} to a group`} onClose={onClose}>
      <GroupChoice choice={choice} label="Group" empty="Choose a group" disabled={add.isPending} />
      {add.error && <ErrorAlert error={add.error} />}
      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button busy={add.isPending} disabled={!choice.ready} onClick={() => add.mutate(undefined)}>
          Add to group
        </Button>
      </div>
    </Dialog>
  );
}
