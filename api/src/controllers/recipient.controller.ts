import type { RequestHandler } from "express";
import { getAuth } from "../middleware/authenticate";
import type { RecipientService } from "../services/recipient.service";
import { parseId, parseInput } from "../validators/common";
import {
  recipientImportSchema,
  recipientListSchema,
  recipientSchema,
  recipientUpdateSchema,
} from "../validators/recipient.validator";

export const createRecipientController = (recipients: RecipientService) => {
  const list: RequestHandler = async (req, res) => {
    res.json(await recipients.list(getAuth(req).userId, parseInput(recipientListSchema, req.query)));
  };

  const create: RequestHandler = async (req, res) => {
    res.status(201).json(await recipients.create(getAuth(req).userId, parseInput(recipientSchema, req.body)));
  };

  const importMany: RequestHandler = async (req, res) => {
    const input = parseInput(recipientImportSchema, req.body);
    res.json(await recipients.importMany(getAuth(req).userId, input.recipients, input.groupId));
  };

  const get: RequestHandler = async (req, res) => {
    res.json(await recipients.get(getAuth(req).userId, parseId(req.params, "Recipient")));
  };

  const update: RequestHandler = async (req, res) => {
    const id = parseId(req.params, "Recipient");
    res.json(await recipients.update(getAuth(req).userId, id, parseInput(recipientUpdateSchema, req.body)));
  };

  const remove: RequestHandler = async (req, res) => {
    await recipients.remove(getAuth(req).userId, parseId(req.params, "Recipient"));
    res.status(204).end();
  };

  return { list, create, importMany, get, update, remove };
};
