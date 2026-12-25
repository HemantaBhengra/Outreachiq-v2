export const formatNumber = (value: number) => value.toLocaleString("en-US");

export const formatPercent = (value: number | null) =>
  value === null ? "–" : value.toLocaleString("en-US", { style: "percent", maximumFractionDigits: 1 });

export const formatDate = (value: string | null) =>
  value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "–";

export const formatDay = (value: string) => new Date(value).toLocaleDateString(undefined, { dateStyle: "medium" });

/** The value of a datetime-local input, in the user's time zone. */
export const toLocalInput = (date: Date) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${formatNumber(count)} ${count === 1 ? one : many}`;
