import { Router } from "express";
import { z } from "zod";
import { getAuth } from "../middleware/authenticate";
import type { GroupService } from "../services/group.service";
import { addRecipientsSchema, removeRecipientsSchema } from "../validators/campaign.validator";
import { lineField, parseId, parseInput } from "../validators/common";

const groupSchema = z.strictObject({ name: lineField(100) });

/** Mounted behind authenticate(). */
export function groupRoutes(groups: GroupService): Router {
  const router = Router();
  router.get("/", async (req, res) => {
    res.json({ data: await groups.list(getAuth(req).userId) });
  });
  router.post("/", async (req, res) => {
    res.status(201).json(await groups.create(getAuth(req).userId, parseInput(groupSchema, req.body).name));
  });
  router.patch("/:id", async (req, res) => {
    const id = parseId(req.params, "Group");
    res.json(await groups.rename(getAuth(req).userId, id, parseInput(groupSchema, req.body).name));
  });
  router.delete("/:id", async (req, res) => {
    await groups.remove(getAuth(req).userId, parseId(req.params, "Group"));
    res.status(204).end();
  });
  router.post("/:id/recipients", async (req, res) => {
    const id = parseId(req.params, "Group");
    const { recipientIds } = parseInput(addRecipientsSchema, req.body);
    res.json(await groups.addRecipients(getAuth(req).userId, id, recipientIds));
  });
  router.delete("/:id/recipients", async (req, res) => {
    const id = parseId(req.params, "Group");
    await groups.removeRecipients(getAuth(req).userId, id, parseInput(removeRecipientsSchema, req.query).recipientId);
    res.status(204).end();
  });
  return router;
}
