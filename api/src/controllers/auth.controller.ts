import type { RequestHandler } from "express";
import { getAuth } from "../middleware/authenticate";
import type { AuthService } from "../services/auth.service";
import { loginSchema, profileSchema, registerSchema } from "../validators/auth.validator";
import { parseInput } from "../validators/common";

export const createAuthController = (auth: AuthService) => {
  const register: RequestHandler = async (req, res) => {
    res.status(201).json(await auth.register(parseInput(registerSchema, req.body)));
  };

  const login: RequestHandler = async (req, res) => {
    res.json(await auth.login(parseInput(loginSchema, req.body)));
  };

  const logout: RequestHandler = async (req, res) => {
    await auth.logout(getAuth(req));
    res.status(204).end();
  };

  const me: RequestHandler = async (req, res) => {
    res.json(await auth.getUser(getAuth(req).userId));
  };

  const updateMe: RequestHandler = async (req, res) => {
    res.json(await auth.updateUser(getAuth(req).userId, parseInput(profileSchema, req.body)));
  };

  return { register, login, logout, me, updateMe };
};
