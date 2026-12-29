import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Field, SelectField } from "../../components/Field";
import { groupsApi } from "../../services/groups";

const NEW = "new";

export const useGroups = () => useQuery({ queryKey: ["groups"], queryFn: groupsApi.list });

/** The chosen group: an existing one, or a new one that is created when it is needed. */
export function useGroupChoice() {
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  return {
    id,
    name,
    setId,
    setName,
    ready: id !== "" && (id !== NEW || name.trim() !== ""),
    /** The group's ID, or undefined for no group. */
    async resolve(): Promise<string | undefined> {
      if (id !== NEW) return id || undefined;
      const group = await groupsApi.create(name.trim());
      // If the next step fails, trying again must not create it a second time.
      setId(group.id);
      return group.id;
    },
  };
}

interface GroupChoiceProps {
  choice: ReturnType<typeof useGroupChoice>;
  label: string;
  /** The first option, which chooses nothing. */
  empty: string;
  disabled?: boolean;
}

export function GroupChoice({ choice, label, empty, disabled }: GroupChoiceProps) {
  const groups = useGroups();
  return (
    <>
      <SelectField
        label={label}
        value={choice.id}
        disabled={disabled}
        onChange={choice.setId}
        options={[
          { value: "", label: empty },
          ...(groups.data ?? []).map((group) => ({ value: group.id, label: group.name })),
          { value: NEW, label: "New group…" },
        ]}
      />
      {choice.id === NEW && (
        <Field
          label="Name of the new group"
          maxLength={100}
          value={choice.name}
          disabled={disabled}
          onChange={(event) => choice.setName(event.target.value)}
        />
      )}
    </>
  );
}
