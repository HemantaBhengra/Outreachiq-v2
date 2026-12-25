import type { RequestHandler } from "express";
import { getAuth } from "../middleware/authenticate";
import type { AuthService } from "../services/auth.service";
import {
  forgotPasswordSchema,
  loginSchema,
  profileSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from "../validators/auth.validator";
import { parseInput } from "../validators/common";

export const createAuthController = (auth: AuthService) => {
  const register: RequestHandler = async (req, res) => {
    res.status(201).json(await auth.register(parseInput(registerSchema, req.body)));
  };

  const login: RequestHandler = async (req, res) => {
    res.json(await auth.login(parseInput(loginSchema, req.body)));
  };

  const forgotPassword: RequestHandler = async (req, res) => {
    await auth.requestPasswordReset(parseInput(forgotPasswordSchema, req.body).email);
    res.status(202).end();
  };

  const resetPassword: RequestHandler = async (req, res) => {
    await auth.resetPassword(parseInput(resetPasswordSchema, req.body));
    res.status(204).end();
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

  const sendVerification: RequestHandler = async (req, res) => {
    await auth.sendVerification(getAuth(req).userId);
    res.status(202).end();
  };

  const verifyEmail: RequestHandler = async (req, res) => {
    res.json(await auth.verifyEmail(getAuth(req).userId, parseInput(verifyEmailSchema, req.body).code));
  };

  return { register, login, forgotPassword, resetPassword, logout, me, updateMe, sendVerification, verifyEmail };
};
