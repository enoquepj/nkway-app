import { execSync } from "node:child_process";

export const dynamic = "force-dynamic";

function shaLocal(): string {
  try {
    return execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "dev-local";
  }
}

export async function GET() {
  const sha =
    process.env.VERCEL_GIT_COMMIT_SHA ??
    process.env.GIT_COMMIT_SHA ??
    process.env.COMMIT_SHA ??
    shaLocal();
  return Response.json({ ok: true, sha, ambiente: process.env.NODE_ENV ?? "development" });
}
