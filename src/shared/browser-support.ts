export interface UnsupportedBrowser {
  browser: string;
  requiredVersion: string;
  detectedVersion: string;
}

interface BrowserVersion {
  browser: string;
  requiredVersion: string;
  detectedVersion: string;
}

const CHROMIUM_MINIMUM = "121";
const EDGE_MINIMUM = "121";
const FIREFOX_MINIMUM = "122";
const SAFARI_MINIMUM = "17.4";

function isBelowMinimum(version: string, minimum: string): boolean {
  const detectedParts = version.split(".").map(Number);
  const minimumParts = minimum.split(".").map(Number);

  for (let index = 0; index < minimumParts.length; index += 1) {
    const detected = detectedParts[index] ?? 0;
    const required = minimumParts[index] ?? 0;
    if (detected !== required) return detected < required;
  }

  return false;
}

function findVersion(userAgent: string, pattern: RegExp): string | null {
  const match = pattern.exec(userAgent);
  return match?.[1] ?? null;
}

/**
 * Returns an unsupported-browser notice payload when the UA identifies a
 * browser below the supported baseline. Unknown or incomplete UAs fail open.
 */
export function getUnsupportedBrowser(
  userAgent: string,
): UnsupportedBrowser | null {
  let detected: BrowserVersion | null = null;

  // Opera's product version is not its Chromium engine version. Modern Opera
  // UAs include Chrome/ or Chromium/; without that token, avoid guessing.
  const opera = findVersion(userAgent, /\bOPR\/([\d.]+)/i);
  if (opera) {
    const chromium = findVersion(
      userAgent,
      /\b(?:Chrome|Chromium)\/([\d.]+)/i,
    );
    if (!chromium) return null;
    detected = {
      browser: "Opera",
      requiredVersion: CHROMIUM_MINIMUM,
      detectedVersion: chromium,
    };
  }

  if (!detected) {
    const edge = findVersion(
      userAgent,
      /\b(?:EdgA|EdgiOS|Edg|Edge)\/([\d.]+)/i,
    );
    if (edge) {
      detected = {
        browser: "Edge",
        requiredVersion: EDGE_MINIMUM,
        detectedVersion: edge,
      };
    }
  }

  if (!detected) {
    const firefox = findVersion(userAgent, /\b(?:FxiOS|Firefox)\/([\d.]+)/i);
    if (firefox) {
      detected = {
        browser: "Firefox",
        requiredVersion: FIREFOX_MINIMUM,
        detectedVersion: firefox,
      };
    }
  }

  if (!detected) {
    const chrome = findVersion(userAgent, /\b(?:CriOS|Chrome)\/([\d.]+)/i);
    if (chrome) {
      detected = {
        browser: "Chrome",
        requiredVersion: CHROMIUM_MINIMUM,
        detectedVersion: chrome,
      };
    }
  }

  if (!detected) {
    const chromium = findVersion(userAgent, /\bChromium\/([\d.]+)/i);
    if (chromium) {
      detected = {
        browser: "Chromium",
        requiredVersion: CHROMIUM_MINIMUM,
        detectedVersion: chromium,
      };
    }
  }

  if (!detected) {
    const safari =
      /\bSafari\//i.test(userAgent) &&
      findVersion(userAgent, /\bVersion\/([\d.]+)/i);
    if (safari) {
      detected = {
        browser: "Safari",
        requiredVersion: SAFARI_MINIMUM,
        detectedVersion: safari,
      };
    }
  }

  if (!detected || !/^\d+(?:\.\d+)*$/.test(detected.detectedVersion)) {
    return null;
  }

  return isBelowMinimum(detected.detectedVersion, detected.requiredVersion)
    ? detected
    : null;
}
