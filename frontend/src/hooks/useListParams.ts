import { useSearchParams } from "react-router";

/** Keeps the page and filters of a list in the URL, so reload and Back work. */
export function useListParams() {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Math.trunc(Number(params.get("page"))) || 1);

  const change = (name: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        if (name !== "page") next.delete("page"); // A new filter starts at page 1.
        return next;
      },
      { replace: name !== "page" }
    );
  return { page, get: (name: string) => params.get(name) ?? "", change };
}
