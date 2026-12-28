import { describe, expect, it } from "vitest";
import { guard, overLimit, sameSite } from "./guard";

const req = (h: Record<string, string>) => new Request("https://kate.suppliafya.co.ke/api/orders", { method: "POST", headers: h });

describe("endpoint guard", () => {
  it("lets the site's own pages through", () => {
    expect(sameSite(req({ origin: "https://kate.suppliafya.co.ke", host: "kate.suppliafya.co.ke" }))).toBe(true);
  });
  it("refuses a request sent from another website", () => {
    expect(sameSite(req({ origin: "https://evil.example", host: "kate.suppliafya.co.ke" }))).toBe(false);
    expect(guard(req({ origin: "https://evil.example", host: "kate.suppliafya.co.ke" }), { name: "t1", max: 5, windowMs: 1000, maxBytes: 1000 })?.status).toBe(403);
  });
  it("refuses a body bigger than any real request", () => {
    expect(guard(req({ "content-length": "999999", host: "kate.suppliafya.co.ke" }), { name: "t2", max: 5, windowMs: 1000, maxBytes: 1000 })?.status).toBe(413);
  });
  it("slows down one connection, and lets it back after the window", () => {
    const t = 1_000_000;
    for (let i = 0; i < 3; i++) expect(overLimit("t3", "1.2.3.4", 3, 60_000, t)).toBe(false);
    expect(overLimit("t3", "1.2.3.4", 3, 60_000, t)).toBe(true);
    expect(overLimit("t3", "5.6.7.8", 3, 60_000, t)).toBe(false);
    expect(overLimit("t3", "1.2.3.4", 3, 60_000, t + 60_001)).toBe(false);
  });
});
