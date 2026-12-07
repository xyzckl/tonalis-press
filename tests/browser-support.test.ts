import { describe, expect, it } from "vitest";
import { getUnsupportedBrowser } from "../src/shared/browser-support";

describe("getUnsupportedBrowser", () => {
  it("flags Chrome below 121 and accepts 121 or newer", () => {
    expect(
      getUnsupportedBrowser(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.110 Safari/537.36",
      ),
    ).toEqual({
      browser: "Chrome",
      requiredVersion: "121",
      detectedVersion: "120.0.6099.110",
    });
    expect(
      getUnsupportedBrowser(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
      ),
    ).toBeNull();
    expect(
      getUnsupportedBrowser(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.0.0 Mobile/15E148 Safari/604.1",
      ),
    ).toMatchObject({ browser: "Chrome", detectedVersion: "120.0.0.0" });
  });

  it("uses the Chromium engine version for Opera", () => {
    expect(
      getUnsupportedBrowser(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 OPR/106.0.0.0",
      ),
    ).toEqual({
      browser: "Opera",
      requiredVersion: "121",
      detectedVersion: "120.0.0.0",
    });
    expect(
      getUnsupportedBrowser(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36 OPR/107.0.0.0",
      ),
    ).toBeNull();
    expect(getUnsupportedBrowser("Mozilla/5.0 OPR/106.0.0.0")).toBeNull();
  });

  it("flags Edge below 121, including Android and iOS UA forms", () => {
    expect(
      getUnsupportedBrowser(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/120.0.0.0",
      ),
    ).toEqual({
      browser: "Edge",
      requiredVersion: "121",
      detectedVersion: "120.0.0.0",
    });
    expect(
      getUnsupportedBrowser(
        "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 EdgA/121.0.0.0",
      ),
    ).toBeNull();
    expect(
      getUnsupportedBrowser(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1 EdgiOS/120.0.0.0",
      ),
    ).toMatchObject({ browser: "Edge", detectedVersion: "120.0.0.0" });
  });

  it("flags Firefox below 122 and accepts 122 or newer", () => {
    expect(
      getUnsupportedBrowser(
        "Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0",
      ),
    ).toEqual({
      browser: "Firefox",
      requiredVersion: "122",
      detectedVersion: "121.0",
    });
    expect(
      getUnsupportedBrowser(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/122.0 Mobile/15E148 Safari/605.1.15",
      ),
    ).toBeNull();
  });

  it("checks Safari's Version token, including iOS Safari's 17.4 boundary", () => {
    expect(
      getUnsupportedBrowser(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.3 Mobile/15E148 Safari/604.1",
      ),
    ).toEqual({
      browser: "Safari",
      requiredVersion: "17.4",
      detectedVersion: "17.3",
    });
    expect(
      getUnsupportedBrowser(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
      ),
    ).toBeNull();
  });

  it("fails open for unknown or incomplete user agents", () => {
    expect(getUnsupportedBrowser("ExampleBot/1.0")).toBeNull();
    expect(getUnsupportedBrowser("")).toBeNull();
    expect(getUnsupportedBrowser("Mozilla/5.0 (compatible; Example/1.0)")).toBeNull();
  });

  it("prioritizes product tokens over compatibility tokens to avoid misclassification", () => {
    expect(
      getUnsupportedBrowser(
        "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/120.0.0.0",
      ),
    ).toMatchObject({ browser: "Edge", detectedVersion: "120.0.0.0" });
    expect(
      getUnsupportedBrowser(
        "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 OPR/106.0.0.0",
      ),
    ).toMatchObject({ browser: "Opera", detectedVersion: "120.0.0.0" });
    expect(
      getUnsupportedBrowser(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.3 Mobile/15E148 Safari/604.1 FxiOS/121.0",
      ),
    ).toMatchObject({ browser: "Firefox", detectedVersion: "121.0" });
  });
});
