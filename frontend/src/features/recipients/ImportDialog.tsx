import { useState } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { ErrorAlert, Notice } from "../../components/Feedback";
import { FileDrop } from "../../components/FileDrop";
import { useApiMutation } from "../../hooks/useApiMutation";
import { recipientsApi } from "../../services/recipients";
import { type CsvRecipients, decodeText, readRecipients } from "../../utils/csv";
import { formatNumber, plural } from "../../utils/format";
import { GroupChoice, useGroupChoice } from "../groups/GroupChoice";

const MAX_BYTES = 5_000_000;
const MAX_ROWS = 10_000;
const SHOWN_PROBLEMS = 5;

/** Reads the file in the browser and shows what will happen before anything is saved. */
export function ImportDialog({ onClose }: { onClose: () => void }) {
  const [file, setFile] = useState<CsvRecipients | null>(null);
  const [fileName, setFileName] = useState<string>();
  const [fileError, setFileError] = useState<string>();
  const group = useGroupChoice();
  const save = useApiMutation(async (recipients: CsvRecipients["recipients"]) =>
    recipientsApi.importMany(recipients, await group.resolve())
  );

  const choose = async (chosen: File) => {
    setFileName(chosen.name);
    setFile(null);
    setFileError(undefined);
    save.reset();
    if (!/\.csv$/i.test(chosen.name)) return setFileError("This is not a CSV file. Save the sheet as CSV, then try again.");
    if (chosen.size > MAX_BYTES) return setFileError("This file is larger than 5 MB. Split it into smaller files.");
    const read = readRecipients(decodeText(await chosen.arrayBuffer()));
    if (!read) return setFileError("The first row must have a column called Email. Save the sheet as CSV, not as Excel.");
    if (read.recipients.length > MAX_ROWS) {
      return setFileError(`Import at most ${formatNumber(MAX_ROWS)} people at a time. Split the file.`);
    }
    setFile(read);
  };

  if (save.data) {
    const { added, skipped } = save.data;
    return (
      <Dialog title="Import recipients" onClose={onClose}>
        <Notice>
          {plural(added, "recipient")} added.
          {skipped > 0 && ` ${formatNumber(skipped)} already in your list, left unchanged.`}
          {group.id && " Everyone in the file is in the group."}
        </Notice>
        <div className="flex justify-end">
          <Button onClick={onClose}>Done</Button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title="Import recipients" onClose={onClose}>
      <p className="text-body-regular text-text-secondary">
        Choose a CSV file whose first row has the columns Name and Email. First name and Last name work too. Only add
        people who agreed to hear from you.
      </p>
      <FileDrop
        label="CSV file"
        accept=".csv,text/csv"
        fileName={fileName}
        error={fileError}
        disabled={save.isPending}
        onFile={(chosen) => void choose(chosen)}
      />
      {file && (
        <div role="status" className="space-y-2 text-body-regular">
          <p className="font-medium">{plural(file.recipients.length, "person", "people")} ready to import.</p>
          {file.repeated > 0 && <p>{plural(file.repeated, "row repeats", "rows repeat")} an earlier email and will be left out.</p>}
          {file.problems.length > 0 && (
            <div className="text-text-error-primary">
              <p>{plural(file.problems.length, "row has", "rows have")} a problem and will be left out:</p>
              <ul className="mt-1 list-disc pl-5">
                {file.problems.slice(0, SHOWN_PROBLEMS).map(({ row, message }) => (
                  <li key={row}>
                    Row {formatNumber(row)}: {message}
                  </li>
                ))}
                {file.problems.length > SHOWN_PROBLEMS && (
                  <li>and {formatNumber(file.problems.length - SHOWN_PROBLEMS)} more</li>
                )}
              </ul>
            </div>
          )}
        </div>
      )}
      <GroupChoice choice={group} label="Add everyone to a group" empty="No group" disabled={save.isPending} />
      {save.error && <ErrorAlert error={save.error} />}
      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={!file || file.recipients.length === 0 || (group.id !== "" && !group.ready)}
          busy={save.isPending}
          onClick={() => file && save.mutate(file.recipients)}
        >
          {file ? `Import ${plural(file.recipients.length, "recipient")}` : "Import"}
        </Button>
      </div>
    </Dialog>
  );
}
