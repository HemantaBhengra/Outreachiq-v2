import type { RecipientRepository } from "../repositories/recipient.repository";
import { AppError, notFoundError } from "../utils/errors";
import type { RecipientInput, RecipientListInput, RecipientUpdate } from "../validators/recipient.validator";

const duplicate = () =>
  new AppError(409, "RECIPIENT_EXISTS", "You already have a recipient with this email");

export type RecipientService = ReturnType<typeof createRecipientService>;

export const createRecipientService = (recipients: RecipientRepository) => ({
  list: (userId: string, input: RecipientListInput) => recipients.list(userId, input),

  async get(userId: string, id: string) {
    const recipient = await recipients.find(userId, id);
    if (!recipient) throw notFoundError("Recipient");
    return recipient;
  },

  async create(userId: string, input: RecipientInput) {
    const result = await recipients.create(userId, input);
    if (result === "duplicate") throw duplicate();
    return result;
  },

  async importMany(userId: string, rows: RecipientInput[], groupId?: string) {
    const added = await recipients.createMany(userId, rows, groupId);
    if (added === "group_not_found") throw notFoundError("Group");
    return { added, skipped: rows.length - added };
  },

  async update(userId: string, id: string, input: RecipientUpdate) {
    const result = await recipients.update(userId, id, input);
    if (result === "duplicate") throw duplicate();
    if (result === "not_found") throw notFoundError("Recipient");
    return result;
  },

  async remove(userId: string, id: string) {
    if (!(await recipients.remove(userId, id))) throw notFoundError("Recipient");
  },
});
