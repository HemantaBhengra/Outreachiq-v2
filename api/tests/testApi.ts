import request from "supertest";
import { useTestServices } from "../../tests/testDatabase";
import { createApp } from "../src/app";
import { loadApiConfig } from "../src/config/env";
import { createTokenService } from "../src/services/token.service";

export const password = "correct horse battery";

/** The real app on this worker's test services. */
export function useTestApi() {
  const services = useTestServices();
  const { prisma, redis } = services;
  const config = loadApiConfig(process.env);
  const app = createApp({ config, ...services });

  const register = async (email = "ann@example.com") => {
    const response = await request(app).post("/api/auth/register").send({ name: "Ann", email, password });
    return { response, id: response.body.user?.id as string, token: response.body.token as string };
  };
  /**
   * Sends requests as one signed-in user. The user is created directly, which
   * skips the deliberately slow password hashing that auth tests cover.
   */
  const signIn = async (email = "ann@example.com") => {
    const { id } = await prisma.user.create({ data: { name: "Ann", email, passwordHash: "unused", emailVerifiedAt: new Date() } });
    const token = createTokenService({ redis, secret: config.JWT_SECRET, ttlMinutes: 5 }).issue(id);
    const send = (method: "get" | "post" | "patch" | "delete") => (path: string, body?: object) => {
      const call = request(app)[method](`/api${path}`).set("Authorization", `Bearer ${token}`);
      return body ? call.send(body) : call;
    };
    const client = { id, get: send("get"), post: send("post"), patch: send("patch"), delete: send("delete") };
    return {
      ...client,
      addRecipient: async (name: string) =>
        (await client.post("/recipients", { name, email: `${name}@example.com` })).body.id as string,
      addCampaign: async (name = "Launch") =>
        (await client.post("/campaigns", { name, subject: "Hello", body: "Hi\nthere" })).body.id as string,
    };
  };
  return { ...services, app, config, register, signIn };
}
