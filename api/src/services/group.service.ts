import type { GroupRepository } from "../repositories/group.repository";
import { AppError, notFoundError } from "../utils/errors";

/** The list is sent whole, without pages. */
const MAX_GROUPS = 100;

const duplicate = () => new AppError(409, "GROUP_EXISTS", "You already have a group with this name");

export type GroupService = ReturnType<typeof createGroupService>;

export const createGroupService = (groups: GroupRepository) => ({
  list: (userId: string) => groups.list(userId),

  async create(userId: string, name: string) {
    if ((await groups.count(userId)) >= MAX_GROUPS) {
      throw new AppError(409, "TOO_MANY_GROUPS", `You can have at most ${MAX_GROUPS} groups`);
    }
    const group = await groups.create(userId, name);
    if (group === "duplicate") throw duplicate();
    return group;
  },

  async rename(userId: string, id: string, name: string) {
    const group = await groups.rename(userId, id, name);
    if (group === "duplicate") throw duplicate();
    if (group === "not_found") throw notFoundError("Group");
    return group;
  },

  async remove(userId: string, id: string) {
    if (!(await groups.remove(userId, id))) throw notFoundError("Group");
  },

  async addRecipients(userId: string, id: string, recipientIds: string[]) {
    const added = await groups.addMembers(userId, id, recipientIds);
    if (added === "not_found") throw notFoundError("Group");
    if (added === "recipient_not_found") throw notFoundError("One or more recipients");
    return { added };
  },

  async removeRecipients(userId: string, id: string, recipientIds: string[]) {
    if (!(await groups.removeMembers(userId, id, recipientIds))) throw notFoundError("Group");
  },
});
