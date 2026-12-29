export const formatNumber = (value: number) => value.toLocaleString("en-US");

export const formatPercent = (value: number | null) =>
  value === null ? "–" : value.toLocaleString("en-US", { style: "percent", maximumFractionDigits: 1 });

export const formatDate = (value: string | null) =>
  value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "–";

export const formatDay = (value: string) => new Date(value).toLocaleDateString(undefined, { dateStyle: "medium" });

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${formatNumber(count)} ${count === 1 ? one : many}`;
