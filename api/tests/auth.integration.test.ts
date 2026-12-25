import { createRedis } from "@outreachiq/shared/redis";
import jwt from "jsonwebtoken";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { password, useTestApi } from "./testApi";

const api = useTestApi();
const post = (path: string, body: object) => request(api.app).post(`/api/auth/${path}`).send(body);
const me = (token: string, app = api.app) =>
  request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);

describe("registration", () => {
  it("creates a user with a normalized email and a hashed password", async () => {
    const { response, id } = await api.register("  Ann@Example.COM ");
    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      user: { id, name: "Ann", email: "ann@example.com", emailVerifiedAt: null, createdAt: expect.any(String) },
      token: expect.any(String),
    });
    const stored = await api.prisma.user.findUniqueOrThrow({ where: { id } });
    expect(stored.passwordHash).toMatch(/^\$2b\$12\$/);
  });

  it("lets only one of several simultaneous registrations win", async () => {
    const results = await Promise.all([1, 2, 3].map(() => api.register()));
    expect(results.map(({ response }) => response.status).sort()).toEqual([201, 409, 409]);
    const loser = results.find(({ response }) => response.status === 409)!;
    expect(loser.response.body.error.code).toBe("EMAIL_TAKEN");
    expect(await api.prisma.user.count()).toBe(1);
  });

  it("lists every invalid field without repeating the values", async () => {
    const response = await post("register", { name: " ", email: "nope", password: "short-pw" });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(response.body.error.details.map((detail: { field: string }) => detail.field)).toEqual([
      "name",
      "email",
      "password",
    ]);
    expect(response.text).not.toContain("short-pw");
  });

  it.each([
    ["a password over 72 bytes", { password: "é".repeat(37) }],
    ["a NUL character in the name", { name: "A\u0000nn" }],
    ["an object instead of an email", { email: { contains: "@" } }],
  ])("rejects %s", async (_name, change) => {
    const response = await post("register", { name: "Ann", email: "ann@example.com", password, ...change });
    expect(response.status).toBe(400);
  });
});

describe("login", () => {
  it("accepts the right password, whatever the case of the email", async () => {
    const { id } = await api.register();
    const response = await post("login", { email: "ANN@example.com", password });
    expect(response.status).toBe(200);
    expect(response.body.user.id).toBe(id);
    expect(response.text).not.toContain("passwordHash");
    expect((await me(response.body.token)).body.id).toBe(id);
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    await api.register();
    const wrong = await post("login", { email: "ann@example.com", password: "wrong" });
    const unknown = await post("login", { email: "bob@example.com", password });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.code).toBe("INVALID_CREDENTIALS");
    expect([unknown.status, unknown.body]).toEqual([wrong.status, wrong.body]);
  });

  it("does not accept extra characters after a 72-byte password", async () => {
    const longest = "p".repeat(72);
    await post("register", { name: "Ann", email: "ann@example.com", password: longest });
    expect((await post("login", { email: "ann@example.com", password: `${longest}x` })).status).toBe(401);
    expect((await post("login", { email: "ann@example.com", password: longest })).status).toBe(200);
  });
});

describe("tokens", () => {
  it("rejects missing, forged, expired and unsigned tokens", async () => {
    const { id } = await api.register();
    const claims = { jwtid: "1", subject: id, issuer: "outreachiq" };
    const secret = api.config.JWT_SECRET;
    const bad = {
      garbage: "abc",
      "wrong secret": jwt.sign({}, "x".repeat(32), { ...claims, expiresIn: 60 }),
      expired: jwt.sign({}, secret, { ...claims, expiresIn: -1 }),
      "no expiry": jwt.sign({}, secret, claims),
      "wrong issuer": jwt.sign({}, secret, { ...claims, issuer: "other", expiresIn: 60 }),
      unsigned: jwt.sign({}, "", { ...claims, algorithm: "none", expiresIn: 60 }),
    };
    for (const [name, token] of Object.entries(bad)) {
      const response = await me(token);
      expect([name, response.status, response.body.error?.code]).toEqual([name, 401, "UNAUTHORIZED"]);
    }
    expect((await request(api.app).get("/api/auth/me")).status).toBe(401);
  });

  it("returns the token's own user, and stops when the account is gone", async () => {
    const ann = await api.register("ann@example.com");
    const bob = await api.register("bob@example.com");
    expect((await me(ann.token)).body.email).toBe("ann@example.com");
    expect((await me(bob.token)).body.email).toBe("bob@example.com");
    await api.prisma.user.delete({ where: { id: ann.id } });
    expect((await me(ann.token)).status).toBe(401);
  });

  it("logout revokes only that token, and only until it expires", async () => {
    const { token } = await api.register();
    const other = (await post("login", { email: "ann@example.com", password })).body.token;
    const logout = await request(api.app).post("/api/auth/logout").set("Authorization", `Bearer ${token}`);
    expect(logout.status).toBe(204);
    expect((await me(token)).status).toBe(401);
    expect((await me(other)).status).toBe(200);

    const [key] = await api.redis.keys("auth:revoked:*");
    const ttl = await api.redis.ttl(key!);
    expect(ttl).toBeGreaterThan(3_500);
    expect(ttl).toBeLessThanOrEqual(3_600);
  });
});

describe("rate limiting", () => {
  it("blocks the 11th login attempt, even with forged X-Forwarded-For headers", async () => {
    const statuses: number[] = [];
    let last;
    for (let attempt = 1; attempt <= 11; attempt += 1) {
      last = await post("login", {}).set("X-Forwarded-For", `10.0.0.${attempt}`);
      statuses.push(last.status);
    }
    expect(statuses).toEqual([...Array(10).fill(400), 429]);
    expect(last!.body.error.code).toBe("RATE_LIMITED");
    expect(Number(last!.headers["retry-after"])).toBeGreaterThan(800);
    // Registration has its own counter.
    expect((await api.register()).response.status).toBe(201);
  });
});

describe("when Redis is down", () => {
  it("refuses requests with 503 instead of skipping the checks", async () => {
    const { token } = await api.register();
    const redis = createRedis("redis://127.0.0.1:1", api.logger);
    const app = createApp({ ...api, redis });
    try {
      for (const response of [await me(token, app), await request(app).post("/api/auth/login").send({})]) {
        expect(response.status).toBe(503);
        expect(response.body.error.code).toBe("SERVICE_UNAVAILABLE");
      }
      expect(api.lines.some((line) => line.includes('"event":"dependency_error"'))).toBe(true);
    } finally {
      redis.disconnect();
    }
  });
});

it("never logs passwords or tokens", async () => {
  const { token } = await api.register();
  await post("login", { email: "ann@example.com", password });
  await me(token);
  const logs = api.lines.join("\n");
  expect(logs).toContain("/api/auth/login");
  for (const secret of [password, token, "ann@example.com"]) expect(logs).not.toContain(secret);
});
