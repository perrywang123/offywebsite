import type { DescriptionBlock } from "../description-html";

const MAX_RAW_LENGTH = 160;
const MAX_WINDOW_LENGTH = 60;

// Matches a pure standalone delivery sentence in Shopify descriptions or metafields.
// Intentionally strict so mixed paragraphs (story copy, caveats, second sentences) are never stripped.
const STANDALONE_DELIVERY_RE =
  /^(?:\*\s*)?(?:estimated|est\.?)\s+delivery(?:\s+time)?\s*(?::\s*|(?:is\s+)?(?:within|in)\s+)(.+?)(?:\s+(?:of|after)\s+placing\s+(?:your|an)\s+order)?\.?$/i;

const DELIVERY_WINDOW_RE =
  /^(\d{1,3}(?:\s*[-–—]\s*\d{1,3})?\s+(?:(?:calendar|business|working)\s+)?(?:days?|weeks?))$/i;

function collapseSpaces(value: string): string {
  return value
    .replace(/\u00a0/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function normalizeNumericRangeDashes(value: string): string {
  return value.replace(/(\d+)\s*[-–—]\s*(\d+)/g, "$1–$2");
}

function extractStandaloneSentenceWindow(text: string): string | undefined {
  const cleaned = collapseSpaces(text);
  if (!cleaned || cleaned.length > MAX_RAW_LENGTH) return undefined;
  const match = STANDALONE_DELIVERY_RE.exec(cleaned);
  if (!match) return undefined;
  const candidate = match[1].trim();
  if (!DELIVERY_WINDOW_RE.test(candidate)) return undefined;
  return normalizeNumericRangeDashes(candidate);
}

/**
 * Normalizes a merchant-configured Shopify `custom.estimated_delivery` metafield value.
 * Accepts either a concise delivery window (e.g. "10–15 calendar days") or a full standalone
 * delivery sentence, and rejects empty or excessively long values.
 */
export function normalizeDeliveryWindow(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const cleaned = collapseSpaces(raw);
  if (!cleaned || cleaned.length > MAX_RAW_LENGTH) return undefined;

  const fromSentence = extractStandaloneSentenceWindow(cleaned);
  if (fromSentence) return fromSentence;

  const trimmed = normalizeNumericRangeDashes(cleaned.replace(/\.+$/, "").trim());
  if (!trimmed || trimmed.length > MAX_WINDOW_LENGTH) return undefined;
  return trimmed;
}

/**
 * Resolves the verified estimated delivery window for an in-stock PDP.
 * Prefers `metafieldValue` (`custom.estimated_delivery`) over standalone description copy,
 * and removes recognized standalone delivery paragraphs only when cleanly represented.
 */
export function extractEstimatedDelivery(
  blocks: DescriptionBlock[],
  metafieldValue?: string,
): { estimatedDelivery?: string; description: DescriptionBlock[] } {
  const normalizedMeta = normalizeDeliveryWindow(metafieldValue);
  let fromDescription: string | undefined;
  let hasConflictingDescription = false;
  const remaining: DescriptionBlock[] = [];

  for (const block of blocks) {
    const window = extractStandaloneSentenceWindow(block.text);
    if (!window) {
      remaining.push(block);
      continue;
    }
    if (fromDescription && fromDescription.toLowerCase() !== window.toLowerCase()) {
      hasConflictingDescription = true;
    } else {
      fromDescription ??= window;
    }
  }

  if (normalizedMeta) {
    return { estimatedDelivery: normalizedMeta, description: remaining };
  }

  if (hasConflictingDescription || !fromDescription) {
    return { estimatedDelivery: undefined, description: blocks };
  }

  return { estimatedDelivery: fromDescription, description: remaining };
}
