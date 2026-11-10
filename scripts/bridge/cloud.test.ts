import { createHmac } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import settingsFixture from "../../packages/qr-contracts/fixtures/settings.json";
import { CloudClient, CloudError } from "./cloud";
import { startFakeCloud, type FakeCloud } from "./fake-cloud";
import { bridgeHeaders, signBody, verifyBridgeRequest } from "./sign";

const TOKEN = "test-token";
const SECRET = "test-secret";

describe("request signature", () => {
  it("is hex HMAC-SHA256 over `${timestamp}.${rawBody}`", () => {
    const body = '{"a":1}';
    const expected = createHmac("sha256", SECRET).update(`1731260000000.${body}`).digest("hex");
    expect(signBody(SECRET, "1731260000000", body)).toBe(expected);
  });

  it("sends Bearer token, ms timestamp and signature", () => {
    const h = bridgeHeaders(TOKEN, SECRET, "{}", 1731260000000);
    expect(h.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(h["X-Bridge-Timestamp"]).toBe("1731260000000");
    expect(h["X-Bridge-Signature"]).toBe(signBody(SECRET, "1731260000000", "{}"));
  });

  it("verifies only an untouched body, right token, fresh timestamp", () => {
    const now = 1731260000000;
    const body = '{"rounds":[]}';
    const h = bridgeHeaders(TOKEN, SECRET, body, now);
    const headers = {
      authorization: h.Authorization,
      timestamp: h["X-Bridge-Timestamp"],
      signature: h["X-Bridge-Signature"],
    };
    expect(verifyBridgeRequest(headers, body, TOKEN, SECRET, now)).toBe(true);
    expect(verifyBridgeRequest(headers, '{"rounds":[1]}', TOKEN, SECRET, now)).toBe(false);
    expect(verifyBridgeRequest(headers, body, "other", SECRET, now)).toBe(false);
    expect(verifyBridgeRequest(headers, body, TOKEN, "other", now)).toBe(false);
    expect(verifyBridgeRequest(headers, body, TOKEN, SECRET, now + 6 * 60 * 1000)).toBe(false);
    expect(verifyBridgeRequest({ ...headers, signature: undefined }, body, TOKEN, SECRET, now)).toBe(false);
  });
});

describe("cloud client against the fake cloud", () => {
  let fake: FakeCloud;
  let client: CloudClient;
  beforeAll(async () => {
    fake = await startFakeCloud({ token: TOKEN, secret: SECRET, port: 0 });
    client = new CloudClient({ baseUrl: fake.url, token: TOKEN, secret: SECRET, backoffMs: 10 });
  });
  afterAll(() => fake.close());

  it("pushes a signed, schema-valid body", async () => {
    await expect(client.pushSettings(settingsFixture as never)).resolves.toEqual({ ok: true });
    expect(fake.state.settings?.currency).toBe("EUR");
    expect(fake.state.calls.at(-1)).toEqual({ path: "settings", authorized: true });
  });

  it("is refused with a wrong secret (401, not retried)", async () => {
    const bad = new CloudClient({ baseUrl: fake.url, token: TOKEN, secret: "nope", backoffMs: 10 });
    const before = fake.state.calls.length;
    const err = await bad.pull().catch((e) => e);
    expect(err).toBeInstanceOf(CloudError);
    expect(err.status).toBe(401);
    expect(fake.state.calls.length - before).toBe(1);
  });

  it("retries 5xx and dropped connections with backoff", async () => {
    fake.failNext(2, 0);
    await expect(client.pull()).resolves.toMatchObject({ rounds: [], payments: [] });
    fake.failNext(2, 503);
    await expect(client.pull()).resolves.toMatchObject({ rounds: [] });
    fake.failNext(5, 500);
    const err = await client.pull().catch((e) => e);
    expect(err).toBeInstanceOf(CloudError);
    expect(err.status).toBe(500);
  });

  it("turns an unreachable host into a CloudError, never a crash", async () => {
    const dead = new CloudClient({
      baseUrl: "http://127.0.0.1:1",
      token: TOKEN,
      secret: SECRET,
      attempts: 2,
      backoffMs: 5,
    });
    const err = await dead.pull().catch((e) => e);
    expect(err).toBeInstanceOf(CloudError);
    expect(err.status).toBe(0);
  });
});
