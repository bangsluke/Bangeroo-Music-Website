const UMAMI_SCRIPT_SRC = "https://cloud.umami.is/script.js";
const UMAMI_WEBSITE_ID = import.meta.env.VITE_UMAMI_WEBSITE_ID;
const CLOUDFLARE_BEACON_SRC = "https://static.cloudflareinsights.com/beacon.min.js";
const CF_BEACON_TOKEN = import.meta.env.VITE_CF_BEACON_TOKEN;
// Hosts whose visits count (comma-separated VITE_CF_PRODUCTION_HOST). Deploy previews, localhost and automated
// browsers (navigator.webdriver: Playwright, Puppeteer, Lighthouse) are never counted.
const DEFAULT_CF_PRODUCTION_HOSTS = ["bangeroo.net"];

/**
 * Analytics provider switch: cloudflare (default), umami, both or none, from VITE_ANALYTICS_PROVIDER (build time).
 * A missing or unknown value counts as "cloudflare". The Umami loader and trackEvent are kept: setting this to
 * "umami" (or "both") brings them back with no code change.
 */
const PROVIDERS = ["cloudflare", "umami", "both", "none"];

export function parseAnalyticsProvider(value) {
  const v = String(value || "").trim().toLowerCase();
  return PROVIDERS.includes(v) ? v : "cloudflare";
}

export function providerIncludesCloudflare(provider) {
  return provider === "cloudflare" || provider === "both";
}

export function providerIncludesUmami(provider) {
  return provider === "umami" || provider === "both";
}

const ANALYTICS_PROVIDER = parseAnalyticsProvider(import.meta.env.VITE_ANALYTICS_PROVIDER);

function isConfiguredWebsiteId(websiteId) {
  return (
    typeof websiteId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      websiteId
    )
  );
}

function loadUmamiScript(websiteId) {
  if (document.querySelector(`script[data-website-id="${websiteId}"]`)) {
    return;
  }

  const script = document.createElement("script");
  script.defer = true;
  script.src = UMAMI_SCRIPT_SRC;
  script.dataset.websiteId = websiteId;
  document.head.appendChild(script);
}

function normaliseHost(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/[/?#:].*$/, "")
    .replace(/^www\./, "");
}

export function parseProductionHosts(value) {
  const hosts = String(value || "").split(",").map(normaliseHost).filter(Boolean);
  return hosts.length ? hosts : DEFAULT_CF_PRODUCTION_HOSTS.slice();
}

export function shouldLoadCloudflareBeacon(hostname, webdriver, hosts) {
  if (webdriver) return false;
  return hosts.includes(normaliseHost(hostname));
}

// Cloudflare Web Analytics beacon. spa: true counts history changes as page views.
function loadCloudflareBeacon(token) {
  if (document.querySelector(`script[src="${CLOUDFLARE_BEACON_SRC}"]`)) {
    return;
  }

  const script = document.createElement("script");
  script.defer = true;
  script.src = CLOUDFLARE_BEACON_SRC;
  script.setAttribute("data-cf-beacon", JSON.stringify({ token, spa: true }));
  document.head.appendChild(script);
}

export function trackEvent(eventName, eventData = {}) {
  if (!eventName) {
    return;
  }

  if (window.umami && typeof window.umami.track === "function") {
    window.umami.track(eventName, eventData);
  }
}

export function initAnalytics() {
  if (
    providerIncludesCloudflare(ANALYTICS_PROVIDER) &&
    typeof CF_BEACON_TOKEN === "string" &&
    CF_BEACON_TOKEN.trim() &&
    shouldLoadCloudflareBeacon(
      window.location.hostname,
      navigator.webdriver,
      parseProductionHosts(import.meta.env.VITE_CF_PRODUCTION_HOST)
    )
  ) {
    loadCloudflareBeacon(CF_BEACON_TOKEN.trim());
  }

  if (providerIncludesUmami(ANALYTICS_PROVIDER) && isConfiguredWebsiteId(UMAMI_WEBSITE_ID)) {
    loadUmamiScript(UMAMI_WEBSITE_ID);
  }

  const trackedElements = document.querySelectorAll("[data-umami-event]");
  trackedElements.forEach((element) => {
    element.addEventListener("click", () => {
      const eventName = element.getAttribute("data-umami-event");
      trackEvent(eventName);
    });
  });
}
