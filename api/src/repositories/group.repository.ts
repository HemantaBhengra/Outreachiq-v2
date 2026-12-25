import type { PrismaClient } from "@outreachiq/shared/prisma";
import { isDuplicate, isMissingReference, isNotFound } from "../utils/prismaErrors";

const fields = { id: true, name: true, _count: { select: { members: true } } } as const;

export interface GroupView {
  id: string;
  name: string;
  recipientCount: number;
}

const toView = ({ _count, ...group }: { id: string; name: string; _count: { members: number } }): GroupView => ({
  ...group,
  recipientCount: _count.members,
});

export type GroupRepository = ReturnType<typeof createGroupRepository>;

/** Every method takes the user ID and uses it in the query itself. */
export const createGroupRepository = (prisma: PrismaClient) => ({
  async list(userId: string): Promise<GroupView[]> {
    const rows = await prisma.recipientGroup.findMany({ where: { userId }, select: fields, orderBy: { name: "asc" } });
    return rows.map(toView);
  },

  count: (userId: string) => prisma.recipientGroup.count({ where: { userId } }),

  async create(userId: string, name: string): Promise<GroupView | "duplicate"> {
    try {
      return toView(await prisma.recipientGroup.create({ data: { userId, name }, select: fields }));
    } catch (error) {
      if (isDuplicate(error)) return "duplicate";
      throw error;
    }
  },

  async rename(userId: string, id: string, name: string): Promise<GroupView | "duplicate" | "not_found"> {
    try {
      return toView(await prisma.recipientGroup.update({ where: { id, userId }, data: { name }, select: fields }));
    } catch (error) {
      if (isDuplicate(error)) return "duplicate";
      if (isNotFound(error)) return "not_found";
      throw error;
    }
  },

  async remove(userId: string, id: string): Promise<boolean> {
    const { count } = await prisma.recipientGroup.deleteMany({ where: { id, userId } });
    return count === 1;
  },

  /** Adds everyone or nobody. Returns how many were not in the group yet. */
  async addMembers(
    userId: string,
    groupId: string,
    recipientIds: string[]
  ): Promise<number | "not_found" | "recipient_not_found"> {
    const [group, owned] = await Promise.all([
      prisma.recipientGroup.count({ where: { id: groupId, userId } }),
      prisma.recipient.count({ where: { userId, id: { in: recipientIds } } }),
    ]);
    if (group === 0) return "not_found";
    if (owned !== recipientIds.length) return "recipient_not_found";
    try {
      const { count } = await prisma.recipientGroupMember.createMany({
        data: recipientIds.map((recipientId) => ({ groupId, recipientId })),
        skipDuplicates: true,
      });
      return count;
    } catch (error) {
      // The recipient or the group was deleted after the check.
      if (isMissingReference(error)) return "recipient_not_found";
      throw error;
    }
  },

  /** False if there is no such group. People who are not in it are ignored. */
  async removeMembers(userId: string, groupId: string, recipientIds: string[]): Promise<boolean> {
    if ((await prisma.recipientGroup.count({ where: { id: groupId, userId } })) === 0) return false;
    await prisma.recipientGroupMember.deleteMany({ where: { groupId, recipientId: { in: recipientIds } } });
    return true;
  },
});
