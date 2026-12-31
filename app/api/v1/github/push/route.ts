import { after } from "next/server";
import { processPush, receive, recoverPushes } from "@/features/dsa/repository/webhook";

export async function POST(request: Request) {
  try {
    return await receive(request, id => after(async () => {
      try { await processPush(id); }
      catch { console.error(JSON.stringify({ devos: "error", source: "github-push-worker" })); }
    }));
  } catch {
    console.error(JSON.stringify({ devos: "error", source: "github-push-inbox" }));
    return new Response(null, { status: 503 });
  }
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32 || request.headers.get("authorization") !== "Bearer " + secret)
    return new Response(null, { status: 401 });
  await recoverPushes();
  return new Response(null, { status: 204 });
}
