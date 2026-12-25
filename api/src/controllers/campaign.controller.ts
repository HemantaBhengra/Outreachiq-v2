import type { RequestHandler } from "express";
import { getAuth } from "../middleware/authenticate";
import type { CampaignService } from "../services/campaign.service";
import {
  addGroupSchema,
  addRecipientsSchema,
  campaignListSchema,
  campaignSchema,
  campaignUpdateSchema,
  removeRecipientsSchema,
  scheduleSchema,
} from "../validators/campaign.validator";
import { pageSchema, parseId, parseInput } from "../validators/common";

export const createCampaignController = (campaigns: CampaignService) => {
  const list: RequestHandler = async (req, res) => {
    res.json(await campaigns.list(getAuth(req).userId, parseInput(campaignListSchema, req.query)));
  };

  const create: RequestHandler = async (req, res) => {
    res.status(201).json(await campaigns.create(getAuth(req).userId, parseInput(campaignSchema, req.body)));
  };

  const get: RequestHandler = async (req, res) => {
    res.json(await campaigns.get(getAuth(req).userId, parseId(req.params, "Campaign")));
  };

  const update: RequestHandler = async (req, res) => {
    const id = parseId(req.params, "Campaign");
    res.json(await campaigns.update(getAuth(req).userId, id, parseInput(campaignUpdateSchema, req.body)));
  };

  const remove: RequestHandler = async (req, res) => {
    await campaigns.remove(getAuth(req).userId, parseId(req.params, "Campaign"));
    res.status(204).end();
  };

  const listRecipients: RequestHandler = async (req, res) => {
    const id = parseId(req.params, "Campaign");
    res.json(await campaigns.listRecipients(getAuth(req).userId, id, parseInput(pageSchema, req.query)));
  };

  const addRecipients: RequestHandler = async (req, res) => {
    const id = parseId(req.params, "Campaign");
    const { recipientIds } = parseInput(addRecipientsSchema, req.body);
    res.json(await campaigns.addRecipients(getAuth(req).userId, id, recipientIds));
  };

  const removeRecipients: RequestHandler = async (req, res) => {
    const id = parseId(req.params, "Campaign");
    const { recipientId } = parseInput(removeRecipientsSchema, req.query);
    await campaigns.removeRecipients(getAuth(req).userId, id, recipientId);
    res.status(204).end();
  };

  const sendTest: RequestHandler = async (req, res) => {
    res.status(202).json(await campaigns.sendTest(getAuth(req).userId, parseId(req.params, "Campaign")));
  };

  const schedule: RequestHandler = async (req, res) => {
    const id = parseId(req.params, "Campaign");
    const { sendAt } = parseInput(scheduleSchema, req.body);
    res.json(await campaigns.schedule(getAuth(req).userId, id, sendAt));
  };

  const unschedule: RequestHandler = async (req, res) => {
    res.json(await campaigns.unschedule(getAuth(req).userId, parseId(req.params, "Campaign")));
  };

  const launch: RequestHandler = async (req, res) => {
    res.status(202).json(await campaigns.launch(getAuth(req).userId, parseId(req.params, "Campaign")));
  };

  const stop: RequestHandler = async (req, res) => {
    res.json(await campaigns.stop(getAuth(req).userId, parseId(req.params, "Campaign")));
  };

  const addGroup: RequestHandler = async (req, res) => {
    const id = parseId(req.params, "Campaign");
    res.json(await campaigns.addGroup(getAuth(req).userId, id, parseInput(addGroupSchema, req.body).groupId));
  };

  const analytics: RequestHandler = async (req, res) => {
    const { deliveries } = await campaigns.get(getAuth(req).userId, parseId(req.params, "Campaign"));
    res.json(deliveries);
  };

  return {
    list,
    create,
    get,
    update,
    remove,
    listRecipients,
    addRecipients,
    removeRecipients,
    sendTest,
    schedule,
    unschedule,
    launch,
    stop,
    addGroup,
    analytics,
  };
};
