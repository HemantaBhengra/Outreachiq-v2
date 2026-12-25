import type { RequestHandler } from "express";
import { getAuth } from "../middleware/authenticate";
import type { DeadLetterService } from "../services/deadLetter.service";
import { pageSchema, parseId, parseInput } from "../validators/common";

export const createDeadLetterController = (deadLetters: DeadLetterService) => {
  const list: RequestHandler = async (req, res) => {
    res.json(await deadLetters.list(getAuth(req).userId, parseInput(pageSchema, req.query)));
  };

  const retry: RequestHandler = async (req, res) => {
    await deadLetters.retry(getAuth(req).userId, parseId(req.params, "Delivery"));
    res.status(202).end();
  };

  return { list, retry };
};
