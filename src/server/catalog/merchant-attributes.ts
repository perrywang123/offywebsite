import type { MerchantNode } from "../shopify/merchant-products";

// Shopify's EN context can still return the original Chinese taxonomy labels.
const labels = new Map(
  Object.entries({
    茶色: "Tan",
    棕色: "Brown",
    粉红色: "Pink",
    粉色: "Pink",
    绿色: "Green",
    黄: "Yellow",
    黄色: "Yellow",
    白: "White",
    白色: "White",
    黑色: "Black",
    蓝色: "Blue",
    红色: "Red",
    米色: "Beige",
    灰色: "Gray",
    紫色: "Purple",
    橙色: "Orange",
    金色: "Gold",
    银色: "Silver",
    棉: "Cotton",
    棉花: "Cotton",
    聚酯纤维: "Polyester",
    涤纶: "Polyester",
    帆布: "Canvas",
    尼龙: "Nylon",
  }),
);

function values(field: NonNullable<NonNullable<MerchantNode["attributes"]>[number]>) {
  if (field.type === "list.metaobject_reference")
    return field.references?.nodes.map((n) => n.label?.value) ?? [];
  if (field.type === "single_line_text_field") return field.value.split("/");
  if (field.type === "list.single_line_text_field") {
    try {
      const value: unknown = JSON.parse(field.value);
      if (Array.isArray(value)) return value.filter((v): v is string => typeof v === "string");
    } catch {
      return [];
    }
  }
  return [];
}
function configured(node: MerchantNode, keys: string[]) {
  for (const key of keys) {
    const field = node.attributes?.find((f) => f && f.namespace + "." + f.key === key);
    if (!field) continue;
    const out = new Map<string, string>();
    for (const raw of values(field)) {
      const text = raw?.trim();
      if (!text) continue;
      const label = labels.get(text) ?? text;
      if (
        !/^[a-zA-Z][a-zA-Z0-9 &'-]*$/.test(label) ||
        /^(?:unknown|none|other|default|not applicable|multi-?colou?red?)$/i.test(label)
      )
        continue;
      if (!out.has(label.toLowerCase())) out.set(label.toLowerCase(), label);
      if (out.size === 3) break;
    }
    const combined = [...out.values()].join("/");
    if (combined && combined.length <= 100) return combined;
  }
}

// Reviewed from Shopify Outfit & Color Details, or the primary image for bags and Madame Wild.
// Both the asset and its revision must still be attached. Never infer a color from a handle.
const reviewedColors = new Map(
  Object.entries({
    "6e596902-8021-4105-98aa-91edfcfc5f40.png?v=1791967806": "Brown/Black/White", // WILD SWEETIE
    "1eb5f503-4647-4a64-906c-4674c1d1be86.png?v=1791970171": "Blue/Cream/Gold", // COASTAL STAR
    "37456aa6-31d7-4d40-969c-ee4259116b23.png?v=1791969642": "Beige/Black/Red", // LONDON MOOD
    "c5c9012f-f80f-449c-a663-30e312665670_8758839b-06d0-4d94-ad12-c1dea0cc6a4e.png?v=1791968958":
      "Yellow/Cream", // LEMON FIZZ
    "e3d50dd1-c0b2-490c-8d08-cdee8e284289.png?v=1791820543": "Black/Cream", // DOTTY DARLING
    "6c0c8c8a-e4b3-47ca-ab8d-175ccc8556a6_aaaa3f7e-6bd2-41eb-90d3-fa0a84fd4c63.png?v=1791828827":
      "Gray/Black", // LITTLE HEIRESS
    "IMG_2053.jpg?v=1791810577": "Yellow/Red/Cream", // BURGER DOLL
    "IMG_2054.jpg?v=1791810578": "Navy Blue/Red/White", // CHERRY BELLE
    "84c1a066-2212-415b-b254-f3121b6f534c.png?v=1791824613": "Navy Blue/Cream", // DEAR SCHOLAR
    "Ivory_textile_details_and_applique_board.png?v=1791823620": "White", // GUARDIAN ANGEL
    "9b79ee02-4dcd-4559-964d-2f3ae5c04ead.png?v=1791989123": "Yellow/Blue/Red", // SUNDAZE
    "77755e98-560a-4de4-9525-57c13dd112a3_1.png?v=1791972323": "Ivory", // LADY PEARL
    "2e97a33d-3688-4363-9edf-7e829cfd5e30.png?v=1791826650": "Black/Cream", // DIVA
    "IMG_2223.jpg?v=1791815656": "Blue/Red/White", // RALLY
    "IMG_2218.jpg?v=1791815664": "Silver/White/Black", // NOVA
    "8636528f-5971-45f6-b641-9c4e7e567818.png?v=1791825238": "Cream/Green/Red", // CLUB 28
    "1f90ebb0-df8a-4e59-97ba-dcc327b5b461.png?v=1791826854": "Blue/Black/White", // PLAY ON
    "673541fa-f484-411c-999d-130608b65b45.png?v=1791818812": "White/Light Blue", // SLOWDAY
    "VJ.jpg?v=1795536578": "Brown/Black", // MADAME WILD
    "20261009162209_58_105.jpg?v=1791534190": "Yellow/Blue", // DAYDREAMING TOTE BAG
    "20261009162210_59_105.jpg?v=1791534193": "Black/Pink", // SLEEPING TOTE BAG
  }),
);
const assetRoot = "https://cdn.shopify.com/s/files/1/0999/4174/4929/files/";
const polyesterGuide = assetRoot + "b317bd392a5906cbd0f007849fb44665.jpg?v=1793281906";
function reviewedColor(node: MerchantNode) {
  const url = node.details?.references?.nodes[0]?.image?.url ?? node.images.nodes[0]?.url;
  return url?.startsWith(assetRoot) ? reviewedColors.get(url.slice(assetRoot.length)) : undefined;
}
function materialEvidence(node: MerchantNode, tote: boolean, description: string) {
  if (tote) {
    if (
      /\bMaterial:\s*(?:Original offy Illustrated Crinkled )?Tyvek®? \(Outer\) \+ (?:Heavy-duty )?Canvas \(Lining\)/i.test(
        description,
      )
    )
      return "Tyvek/Canvas";
    return;
  }
  // The Materials & Craft sheet explicitly lists polyester for body, hair and filling.
  const guide = node.materialsGuide?.reference?.image?.url;
  if (guide ? guide === polyesterGuide : node.images.nodes.some((i) => i.url === polyesterGuide))
    return "Polyester";
}
export function merchantAttributes(node: MerchantNode, tote: boolean, description: string) {
  return {
    color: configured(node, ["shopify.color-pattern", "custom.color"]) ?? reviewedColor(node),
    material:
      configured(node, [
        tote ? "shopify.bag-material" : "shopify.toy-material",
        "shopify.material",
        "shopify.fabric",
        "custom.material",
      ]) ?? materialEvidence(node, tote, description),
  };
}
