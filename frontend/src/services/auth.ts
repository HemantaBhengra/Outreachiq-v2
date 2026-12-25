import { http } from "../lib/http";
import type { Session, User } from "../types/api";

export const authApi = {
  register: async (input: { name: string; email: string; password: string }) =>
    (await http.post<Session>("/auth/register", input)).data,
  login: async (input: { email: string; password: string }) =>
    (await http.post<Session>("/auth/login", input)).data,
  forgotPassword: async (input: { email: string }) => void (await http.post("/auth/forgot-password", input)),
  resetPassword: async (input: { token: string; password: string }) =>
    void (await http.post("/auth/reset-password", input)),
  sendVerification: async () => void (await http.post("/auth/verification")),
  confirmEmail: async (code: string) => (await http.post<User>("/auth/verification/confirm", { code })).data,
  logout: async () => void (await http.post("/auth/logout")),
  me: async () => (await http.get<User>("/auth/me")).data,
  updateMe: async (input: { name: string }) => (await http.patch<User>("/auth/me", input)).data,
};
