import { buildLlmsTxt, llmsTextResponse } from "@/lib/llms-txt";

export const dynamic = "force-static";

export function GET() {
  return llmsTextResponse(buildLlmsTxt());
}
