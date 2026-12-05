/**
 * Cloudflare Worker Cron Trigger for Sullia City portal data refreshes.
 *
 * Dispatches `.github/workflows/update-data.yml` on exact IST schedules via
 * GitHub's `workflow_dispatch` API (which starts in seconds, avoiding GitHub
 * Actions' multi-hour `on.schedule` cron delays).
 *
 * Required secret (set via `npx wrangler secret put GITHUB_TOKEN`):
 *   GITHUB_TOKEN - Fine-grained GitHub PAT with Actions: Read and write on GITHUB_REPO
 *
 * Optional secret (for manual HTTP testing via POST /trigger):
 *   CRON_SECRET  - Bearer token checked on POST /trigger
 */

const GITHUB_REPO = "AkshithBellare/sulliacity";
const BRANCH = "main";
const WORKFLOW_FILE = "update-data.yml";

const CRON_SCHEDULES = {
  "47 1,13 * * *": "6:47 AM & 6:47 PM IST - full data refresh",
};

function timingSafeEqual(a, b) {
  const enc = new TextEncoder();
  const aBytes = enc.encode(a);
  const bBytes = enc.encode(b);
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) {
    diff |= aBytes[i] ^ bBytes[i];
  }
  return diff === 0;
}

async function dispatchWorkflow(env) {
  const token = (env.GITHUB_TOKEN || "").trim();
  if (!token) {
    throw new Error("GITHUB_TOKEN secret is not configured on this Worker.");
  }

  const url = `https://api.github.com/repos/${GITHUB_REPO}/actions/workflows/${WORKFLOW_FILE}/dispatches`;
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "SulliaCityCloudflareCron/1.0",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify({ ref: BRANCH }),
  });

  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(
      `GitHub workflow_dispatch failed (${resp.status} ${resp.statusText}): ${body}`
    );
  }

  return { ok: true, repo: GITHUB_REPO, branch: BRANCH, workflowFile: WORKFLOW_FILE };
}

export default {
  async scheduled(event, env, ctx) {
    console.log(
      `[sulliacity-cron] Cron "${event.cron}" fired at ${new Date(event.scheduledTime).toISOString()} -> dispatching workflow`
    );

    const result = await dispatchWorkflow(env);
    console.log("[sulliacity-cron] Dispatched:", JSON.stringify(result));
  },

  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return Response.json({
        ok: true,
        worker: "sulliacity-cron",
        schedules: CRON_SCHEDULES,
      });
    }

    if (request.method === "POST" && url.pathname === "/trigger") {
      const secret = (env.CRON_SECRET || "").trim();
      const auth = (request.headers.get("Authorization") || "").trim();
      if (!secret || !timingSafeEqual(auth, `Bearer ${secret}`)) {
        return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
      }

      try {
        const result = await dispatchWorkflow(env);
        return Response.json(result);
      } catch (err) {
        return Response.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 500 });
      }
    }

    return Response.json({ ok: false, error: "Not found" }, { status: 404 });
  },
};
