import type { DescriptionBlock } from "../description-html";

type GlassesAttachment = "attached" | "unattached";

export function extractProductStyling(blocks: DescriptionBlock[]) {
  let outfit = false;
  let glasses: GlassesAttachment | undefined;
  const description: DescriptionBlock[] = [];

  for (const block of blocks) {
    // Only consume complete Shopify notes whose facts fit in the styling row.
    const note = block.text.trim().replace(/^\*\s*/, "");
    let attachment: GlassesAttachment | undefined;
    if (
      /^(?:the )?outfit is securely attached to offy\.\s*glasses come unattached for diy styling\.?$/i.test(
        note,
      )
    ) {
      attachment = "unattached";
    } else if (
      /^(?:the )?outfit and glasses are securely attached to offy(?: and are not removable)?\.?$/i.test(
        note,
      )
    ) {
      attachment = "attached";
    } else if (
      !/^(?:the )?outfit is securely attached to offy(?: and is not removable)?\.?$/i.test(note)
    ) {
      description.push(block);
      continue;
    }

    if (glasses && attachment && glasses !== attachment)
      return { outfit: false, glasses: undefined, description: blocks };
    outfit = true;
    glasses ??= attachment;
  }

  return { outfit, glasses, description };
}
