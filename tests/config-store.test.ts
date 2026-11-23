import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import { defaultDnsPolicy } from "../src/convert/dns-policy";

const storageKey = "clashconfig:setup-guide";

function stubStorage(stored: string | null = null) {
  const storage = { getItem: vi.fn(() => stored), setItem: vi.fn(), removeItem: vi.fn() };
  vi.stubGlobal("localStorage", storage);
  return storage;
}

function storedGuide(completion: unknown) {
  return JSON.stringify({ state: { completion }, version: 0 });
}

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("restores the DNS policy from an existing guide record", async () => {
  const dnsPolicy = { nameserver: "direct", rules: "always-resolve" } as const;
  stubStorage(storedGuide({ completed: true, dnsPolicy }));
  const { useConfigStore } = await import("../src/client/stores/config-store");
  const { useSetupGuideStore } = await import("../src/client/stores/setup-guide-store");

  assert.equal(useSetupGuideStore.persist.hasHydrated(), true);
  assert.deepEqual(useSetupGuideStore.getState().completion, { completed: true, dnsPolicy });
  const { formValues } = useConfigStore.getState();
  assert.deepEqual(formValues.dnsPolicy, dnsPolicy);
});

test("keeps guide completion and uses the default DNS policy when saved DNS settings are invalid", async () => {
  stubStorage(storedGuide({ completed: true, dnsPolicy: { nameserver: "direct" } }));
  const { useConfigStore } = await import("../src/client/stores/config-store");
  const { useSetupGuideStore } = await import("../src/client/stores/setup-guide-store");

  assert.equal(useSetupGuideStore.getState().completion?.completed, true);
  assert.deepEqual(useConfigStore.getState().formValues.dnsPolicy, defaultDnsPolicy);
});

test.each([
  ["invalid completion", storedGuide({ completed: "true" })],
  ["malformed JSON", "{"],
  ["legacy unwrapped record", JSON.stringify({ completed: true })],
])("uses the initial state for %s", async (_description, stored) => {
  stubStorage(stored);
  const { useConfigStore } = await import("../src/client/stores/config-store");
  const { useSetupGuideStore } = await import("../src/client/stores/setup-guide-store");

  assert.equal(useSetupGuideStore.getState().completion, null);
  assert.deepEqual(useConfigStore.getState().formValues.dnsPolicy, defaultDnsPolicy);
});

test("applying guide choices preserves form values and only persists the guide record", async () => {
  const storage = stubStorage();
  const { useConfigStore } = await import("../src/client/stores/config-store");
  const { updateFormValues, completeGuide } = useConfigStore.getState();

  const subUrl = "https://example.invalid/sub?token=example";
  updateFormValues({ subUrl, regions: "HK,JP" });
  assert.equal(storage.setItem.mock.calls.length, 0);

  const dnsPolicy = { nameserver: "direct", rules: "remote" } as const;
  completeGuide(dnsPolicy);

  const { formValues } = useConfigStore.getState();
  assert.equal(formValues.subUrl, subUrl);
  assert.equal(formValues.regions, "HK,JP");
  assert.deepEqual(formValues.dnsPolicy, dnsPolicy);
  updateFormValues({ subUrl: "" });
  assert.deepEqual(storage.setItem.mock.calls, [[storageKey, storedGuide({ completed: true, dnsPolicy })]]);
});

test("skipping the guide works for the current visit when browser storage rejects writes", async () => {
  const storage = stubStorage();
  storage.setItem.mockImplementation(() => {
    throw new DOMException("Storage quota exceeded", "QuotaExceededError");
  });
  const { useConfigStore } = await import("../src/client/stores/config-store");
  const { useSetupGuideStore } = await import("../src/client/stores/setup-guide-store");
  useConfigStore.getState().completeGuide();

  assert.equal(useSetupGuideStore.getState().completion?.completed, true);
  const { formValues } = useConfigStore.getState();
  assert.deepEqual(formValues.dnsPolicy, defaultDnsPolicy);
});

test("shows the QUIC privacy notice only when it applies and risk notices are enabled", async () => {
  stubStorage();
  const { selectShowQuicPrivacyRisk, useConfigStore } = await import("../src/client/stores/config-store");
  const { updateFormValues, setIgnoreRiskHighlight } = useConfigStore.getState();
  const isNoticeVisible = () => selectShowQuicPrivacyRisk(useConfigStore.getState());

  updateFormValues({ quic: false });
  assert.equal(isNoticeVisible(), false);

  updateFormValues({ dnsPolicy: { ...defaultDnsPolicy, nameserver: "direct" } });
  assert.equal(isNoticeVisible(), true);

  setIgnoreRiskHighlight(true);
  assert.equal(isNoticeVisible(), false);

  setIgnoreRiskHighlight(false);
  updateFormValues({ convert: false });
  assert.equal(isNoticeVisible(), false);

  updateFormValues({ convert: true, quic: true });
  assert.equal(isNoticeVisible(), false);
});
