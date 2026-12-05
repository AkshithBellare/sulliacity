# Cloudflare Worker Cron Trigger Setup (Free Tier)

GitHub Actions' built-in `on.schedule` cron frequently runs 7–18 hours late on public/free repos. This lightweight Cloudflare Worker (`cloudflare-cron/`) fires on exact IST schedules and calls GitHub's `workflow_dispatch` API, which starts [update-data.yml](../.github/workflows/update-data.yml) within seconds.

This mirrors the setup already live for the Puttur City portal.

## Schedule Configured

| Cron (UTC) | IST Time | What Refreshes |
|---|---|---|
| `47 1,13 * * *` | 6:47 AM & 6:47 PM daily | All fetchers: weather, fuel & gold rates, news, events, mandi, MESCOM power cuts |

Uses **1** cron trigger (Cloudflare Workers Free tier includes 5 cron triggers per account and 100,000 requests/day).

---

## Step 1: Create a Fine-Grained GitHub Token (1 Minute)

1. Go to **GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Set **Repository access** to **Only select repositories** → `AkshithBellare/sulliacity`.
3. Under **Repository permissions**, set **Actions** to **Read and write** (no other permissions needed).
4. Generate and copy the token.

*(Note: you can reuse the Puttur City PAT by adding `AkshithBellare/sulliacity` to its repository list.)*

## Step 2: Deploy the Worker from Your Terminal (2 Minutes)

From the repo root:

```bash
cd cloudflare-cron
npx wrangler login
npx wrangler secret put GITHUB_TOKEN   # paste the GitHub token from Step 1
npx wrangler deploy
```

*(Optional)* If you also want to trigger refreshes manually via `POST https://sulliacity-cron.<your-subdomain>.workers.dev/trigger`:

```bash
npx wrangler secret put CRON_SECRET    # any random secret string
```

## Step 3: Test It Live

1. In the **Cloudflare Dashboard → Workers & Pages → `sulliacity-cron` → Settings → Triggers → Cron Triggers**, confirm the cron is listed.
2. Either click **Test** on the cron trigger in the dashboard, or (if you set `CRON_SECRET`) run:
   ```bash
   curl -fsS -X POST "https://sulliacity-cron.<your-subdomain>.workers.dev/trigger" \
     -H "Authorization: Bearer YOUR_CRON_SECRET"
   ```
3. Open **GitHub → Actions → Update Sullia City data** — you should see a `workflow_dispatch` run start within ~5 seconds.

## Step 4: Disable GitHub's Built-in `schedule` (Optional)

Once the Worker dispatches cleanly, you can remove the `schedule:` block in `.github/workflows/update-data.yml`. Keeping it is also fine: it only fires late (never early), and the shared `update-data` concurrency group prevents it from overlapping a Worker-triggered run.
