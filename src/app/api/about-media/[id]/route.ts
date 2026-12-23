import { getDb } from "@/server/db/client";
import { aboutImageResponse } from "@/server/about-content/media";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return aboutImageResponse(getDb(), id);
}
