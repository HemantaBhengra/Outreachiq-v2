import type { PageInput } from "../validators/common";

export interface Page<Item> {
  data: Item[];
  pagination: { page: number; pageSize: number; total: number };
}

export const toPage = <Item>(data: Item[], total: number, { page, pageSize }: PageInput): Page<Item> => ({
  data,
  pagination: { page, pageSize, total },
});

export const pageArgs = ({ page, pageSize }: PageInput) => ({
  skip: (page - 1) * pageSize,
  take: pageSize,
});

/** Newest first. The ID breaks ties, so no row is repeated or skipped between pages. */
export const newestFirst = [{ createdAt: "desc" as const }, { id: "desc" as const }];
