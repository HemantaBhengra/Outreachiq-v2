import { RiFileTextLine, RiUploadCloud2Line } from "@remixicon/react";
import { useEffect, useId, useState } from "react";
import { Label } from "@/components/base/input/label";
import { cx } from "@/utils/cx";
import { FieldNote } from "./Field";

interface FileDropProps {
  label: string;
  accept: string;
  /** The chosen file, shown until another one is chosen. */
  fileName?: string;
  error?: string;
  disabled?: boolean;
  /** Also gets files that "accept" does not allow, because any file can be dropped. */
  onFile: (file: File) => void;
}

const ignore = (event: DragEvent) => event.preventDefault();

/** A file input that files can be dropped on. The input covers the area, so a click and the keyboard work too. */
export function FileDrop({ label, accept, fileName, error, disabled, onFile }: FileDropProps) {
  const id = useId();
  const [over, setOver] = useState(false);
  // A file that lands beside the area must not open in place of the app.
  useEffect(() => {
    window.addEventListener("dragover", ignore);
    window.addEventListener("drop", ignore);
    return () => {
      window.removeEventListener("dragover", ignore);
      window.removeEventListener("drop", ignore);
    };
  }, []);
  const Icon = fileName ? RiFileTextLine : RiUploadCloud2Line;
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <div
        onDragOver={() => setOver(!disabled)}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          const file = event.dataTransfer.files[0];
          if (file && !disabled) onFile(file);
        }}
        className={cx(
          "relative flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-field bg-background-secondary-default px-4 py-6 text-center",
          "has-focus-visible:ring-2 has-focus-visible:ring-border-focus-ring has-focus-visible:ring-offset-2",
          !disabled && "hover:border-accent-500",
          over && "border-accent-500 bg-accent-50",
          error && "border-text-error-primary",
          disabled && "opacity-60"
        )}
      >
        <Icon aria-hidden className="size-6 text-accent-600" />
        {fileName && <p className="max-w-full truncate text-body-medium text-text-primary">{fileName}</p>}
        <p className="text-body-regular text-text-secondary">
          Drop a file here, or <span className="font-medium text-accent-600 underline underline-offset-3">choose one</span>
        </p>
        <input
          id={id}
          type="file"
          accept={accept}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-note` : undefined}
          className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // So that the same file can be chosen again after it was corrected.
            event.target.value = "";
            if (file) onFile(file);
          }}
        />
      </div>
      <FieldNote id={`${id}-note`} error={error} />
    </div>
  );
}
