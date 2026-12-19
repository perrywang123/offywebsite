import { describe, expect, it } from "vitest";
import { extractEstimatedDelivery, normalizeDeliveryWindow } from "./product-delivery";

describe("normalizeDeliveryWindow", () => {
  it.each([
    ["10-15 calendar days", "10–15 calendar days"],
    [" 10 – 15  calendar days ", "10–15 calendar days"],
    ["7—10 business days.", "7–10 business days"],
    ["5 working days", "5 working days"],
    ["2-3 weeks", "2–3 weeks"],
    [
      "* Estimated delivery within 10–15 calendar days of placing your order.",
      "10–15 calendar days",
    ],
    [
      "*Estimated delivery within 7-10 business days after placing your order.",
      "7–10 business days",
    ],
    ["Estimated delivery: 5-7 working days.", "5–7 working days"],
  ])("normalizes %j to %j", (raw, expected) => {
    expect(normalizeDeliveryWindow(raw)).toBe(expected);
  });

  it.each([undefined, "", "   ", "\u00a0", "a".repeat(161)])(
    "rejects empty or excessively long value %j",
    (raw) => {
      expect(normalizeDeliveryWindow(raw)).toBeUndefined();
    },
  );
});

describe("extractEstimatedDelivery", () => {
  it("extracts the standard Shopify delivery note and removes only that standalone block", () => {
    const blocks = [
      {
        text: "* Estimated delivery within 10–15 calendar days of placing your order.",
        bold: false,
      },
      { text: "Wrapped in a soft open-knit mint dress.", bold: false },
    ];
    expect(extractEstimatedDelivery(blocks)).toEqual({
      estimatedDelivery: "10–15 calendar days",
      description: [{ text: "Wrapped in a soft open-knit mint dress.", bold: false }],
    });
  });

  it("handles missing space after asterisk and non-breaking spaces", () => {
    const blocks = [
      {
        text: "*Estimated delivery within 10-15 calendar days of placing your order.",
        bold: false,
      },
      { text: "Story copy.", bold: true },
    ];
    expect(extractEstimatedDelivery(blocks)).toEqual({
      estimatedDelivery: "10–15 calendar days",
      description: [{ text: "Story copy.", bold: true }],
    });

    const nbspBlocks = [
      {
        text: "*\u00a0Estimated delivery within 10–15 calendar days of placing your order.",
        bold: false,
      },
    ];
    expect(extractEstimatedDelivery(nbspBlocks)).toEqual({
      estimatedDelivery: "10–15 calendar days",
      description: [],
    });
  });

  it("supports business days, working days, and 'after placing your order'", () => {
    expect(
      extractEstimatedDelivery([
        {
          text: "Estimated delivery within 7-10 business days after placing your order.",
          bold: false,
        },
      ]),
    ).toEqual({
      estimatedDelivery: "7–10 business days",
      description: [],
    });

    expect(
      extractEstimatedDelivery([{ text: "* Estimated delivery: 5–7 working days.", bold: false }]),
    ).toEqual({
      estimatedDelivery: "5–7 working days",
      description: [],
    });
  });

  it("prefers the Shopify metafield over description copy and still strips redundant standalone delivery blocks", () => {
    const blocks = [
      {
        text: "* Estimated delivery within 10–15 calendar days of placing your order.",
        bold: false,
      },
      { text: "Fresh body copy.", bold: false },
    ];
    expect(extractEstimatedDelivery(blocks, "7-10 business days")).toEqual({
      estimatedDelivery: "7–10 business days",
      description: [{ text: "Fresh body copy.", bold: false }],
    });

    expect(
      extractEstimatedDelivery(
        [{ text: "Fresh body copy.", bold: false }],
        "Estimated delivery within 5–8 calendar days of placing your order.",
      ),
    ).toEqual({
      estimatedDelivery: "5–8 calendar days",
      description: [{ text: "Fresh body copy.", bold: false }],
    });
  });

  it("preserves mixed paragraphs intact without extracting or stripping", () => {
    const blocks = [
      {
        text: "* Estimated delivery within 10–15 calendar days of placing your order. Includes a velvet dust bag.",
        bold: false,
      },
      {
        text: "Handcrafted with care. Estimated delivery within 10–15 calendar days of placing your order.",
        bold: false,
      },
      {
        text: "* Estimated delivery within 10–15 calendar days of placing your order (excluding holidays).",
        bold: false,
      },
    ];
    expect(extractEstimatedDelivery(blocks)).toEqual({
      estimatedDelivery: undefined,
      description: blocks,
    });
  });

  it("preserves paragraphs and returns undefined when conflicting windows appear without a metafield", () => {
    const blocks = [
      {
        text: "* Estimated delivery within 10–15 calendar days of placing your order.",
        bold: false,
      },
      { text: "Main story.", bold: false },
      { text: "* Estimated delivery within 5–7 business days of placing your order.", bold: false },
    ];
    expect(extractEstimatedDelivery(blocks)).toEqual({
      estimatedDelivery: undefined,
      description: blocks,
    });
  });

  it("deduplicates repeated identical standalone delivery blocks", () => {
    const blocks = [
      {
        text: "* Estimated delivery within 10-15 calendar days of placing your order.",
        bold: false,
      },
      { text: "Main story.", bold: false },
      {
        text: "* Estimated delivery within 10–15 calendar days of placing your order.",
        bold: false,
      },
    ];
    expect(extractEstimatedDelivery(blocks)).toEqual({
      estimatedDelivery: "10–15 calendar days",
      description: [{ text: "Main story.", bold: false }],
    });
  });
});
