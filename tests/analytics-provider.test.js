import { afterEach, describe, expect, it, vi } from "vitest";

const UUID = "11111111-2222-3333-4444-555555555555";

async function loadWith(env) {
  vi.resetModules();
  vi.unstubAllEnvs();
  // jsdom runs on localhost, which isn't a production host unless the test says so.
  for (const [k, v] of Object.entries({ VITE_CF_PRODUCTION_HOST: "localhost", ...env })) vi.stubEnv(k, v);
  return import("../src/js/analytics.js");
}

describe("analytics provider switch", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    document.head.innerHTML = "";
  });

  it("parses providers, defaulting to cloudflare", async () => {
    const m = await loadWith({});
    expect(m.parseAnalyticsProvider(undefined)).toBe("cloudflare");
    expect(m.parseAnalyticsProvider("nonsense")).toBe("cloudflare");
    expect(m.parseAnalyticsProvider(" Both ")).toBe("both");
    expect(m.providerIncludesCloudflare("both")).toBe(true);
    expect(m.providerIncludesUmami("cloudflare")).toBe(false);
  });

  it("loads only the Cloudflare beacon by default", async () => {
    const m = await loadWith({ VITE_CF_BEACON_TOKEN: "tok", VITE_UMAMI_WEBSITE_ID: UUID });
    m.initAnalytics();
    const beacon = document.querySelector('script[src*="cloudflareinsights"]');
    expect(beacon).not.toBeNull();
    expect(JSON.parse(beacon.getAttribute("data-cf-beacon"))).toEqual({ token: "tok", spa: true });
    expect(document.querySelector('script[src*="umami"]')).toBeNull();
  });

  it("loads only Umami when the provider is umami", async () => {
    const m = await loadWith({ VITE_ANALYTICS_PROVIDER: "umami", VITE_CF_BEACON_TOKEN: "tok", VITE_UMAMI_WEBSITE_ID: UUID });
    m.initAnalytics();
    expect(document.querySelector('script[src*="umami"]')).not.toBeNull();
    expect(document.querySelector('script[src*="cloudflareinsights"]')).toBeNull();
  });

  it("loads both when the provider is both, and nothing for none", async () => {
    let m = await loadWith({ VITE_ANALYTICS_PROVIDER: "both", VITE_CF_BEACON_TOKEN: "tok", VITE_UMAMI_WEBSITE_ID: UUID });
    m.initAnalytics();
    expect(document.querySelectorAll("script").length).toBe(2);
    document.head.innerHTML = "";
    m = await loadWith({ VITE_ANALYTICS_PROVIDER: "none", VITE_CF_BEACON_TOKEN: "tok", VITE_UMAMI_WEBSITE_ID: UUID });
    m.initAnalytics();
    expect(document.querySelectorAll("script").length).toBe(0);
  });

  it("skips the beacon when no token is set", async () => {
    const m = await loadWith({});
    m.initAnalytics();
    expect(document.querySelector('script[src*="cloudflareinsights"]')).toBeNull();
  });

  it("never loads the beacon on other hosts or in an automated browser", async () => {
    let m = await loadWith({ VITE_CF_BEACON_TOKEN: "tok", VITE_CF_PRODUCTION_HOST: "bangeroo.net" });
    m.initAnalytics();
    expect(document.querySelector('script[src*="cloudflareinsights"]')).toBeNull();

    Object.defineProperty(navigator, "webdriver", { value: true, configurable: true });
    try {
      m = await loadWith({ VITE_CF_BEACON_TOKEN: "tok" });
      m.initAnalytics();
      expect(document.querySelector('script[src*="cloudflareinsights"]')).toBeNull();
    } finally {
      delete navigator.webdriver;
    }
  });

  it("matches production hosts with or without www", async () => {
    const m = await loadWith({});
    const hosts = m.parseProductionHosts(undefined);
    expect(hosts).toEqual(["bangeroo.net"]);
    expect(m.shouldLoadCloudflareBeacon("www.bangeroo.net", false, hosts)).toBe(true);
    expect(m.shouldLoadCloudflareBeacon("deploy-preview-2--bangeroo-music-website.netlify.app", false, hosts)).toBe(false);
    expect(m.shouldLoadCloudflareBeacon("bangeroo-music-website.netlify.app", false, hosts)).toBe(false);
    expect(m.shouldLoadCloudflareBeacon("bangeroo.net", true, hosts)).toBe(false);
  });
});
