import { after } from "next/server";
import { runTakeChecks } from "@/lib/creators/take-job";

// Saathi's check of a writer's new recordings for an Open project (src/lib/creators/take-job.ts). Called after an
// upload and by the daily job, with CRON_SECRET; answers at once and works after the response (FFmpeg and
// speech-to-text: up to a few minutes).
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("unauthorised", { status: 401 });
  let claimId = 0;
  try {
    claimId = Number(((await request.json()) as { claimId?: number }).claimId);
  } catch {
    /* empty body */
  }
  if (!Number.isInteger(claimId) || claimId <= 0) return new Response("bad id", { status: 400 });
  after(async () => {
    try {
      const r = await runTakeChecks(claimId);
      console.log("take check", claimId, r.checked);
    } catch (e) {
      console.error("take check crashed", claimId, e instanceof Error ? e.message : e);
    }
  });
  return new Response("started", { status: 202 });
}
