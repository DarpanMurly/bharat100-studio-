# Bharat@100

Independent, non-government-affiliated daily content project about India's growth story toward its 100th year of independence in 2047. Five content pillars, rendered via Remotion, narrated via free Microsoft edge-tts, published daily across 8 platforms.

**Every piece of content must carry the disclaimer**: "Independent citizen project. Not affiliated with the Government of India." (`pipeline/disclaimer.mjs`). Never remove this.

## The five daily pillars and their slots (IST)

| Slot | Pillar | Format | Render script |
|---|---|---|---|
| 5:00 | Global Bharat (diaspora biography) | video | `render-global-bharat.mjs <date>` |
| 8:00 | Personal Growth (motivational) | video | `render-motivational-short.mjs <date>` |
| 13:00 | Builder Story (on this day) | video | `render-on-this-day-short.mjs <date>` |
| 19:00 | Sector Futures | video | `daily-publish.mjs <scriptId> [date]` |
| 21:00 | Weekly Recap (once/week only) | video | `render-weekly-recap.mjs <date>` |
| 22:30 | Diaspora Dividend | video | `daily-publish.mjs <scriptId> [date]` (type: `diaspora-dividend`) |

Slot times live in `pipeline/slots.mjs` (`SLOT_HOURS_IST`) — the single source of truth every publish script reads from. **Global Bharat's 5:00 IST slot crosses the UTC midnight boundary** (= 23:30 UTC the *previous* day) — this bit a real bug once (see `bluesky-slot-runner.mjs`'s header comment), so any script computing "today's folder date" for this pillar must account for it, not assume `new Date().toISOString().slice(0,10)`.

### Diaspora Dividend sourcing: a widened freshness window

Diaspora Dividend has the worst skip rate of all five pillars (over 50% of days, and a multi-week skip streak as of Dec 2026). A full audit of past skip-commit messages showed the cause is not the 2-source verification bar itself — it's that this pillar's subject matter (remittances, FCNR/NRI deposits, GIFT City activity, diaspora philanthropy) genuinely doesn't generate a brand-new, same-day story every day. The recurring failure modes were:

1. **Stale story recycled** — the same remittance/FCNR/philanthropy figure gets reported again weeks after it first ran, duplicating an already-published piece.
2. **Conflicting figures across outlets** for the same reporting period (2 sources exist but disagree on the number), failing verification not for lack of sources but for lack of agreement.
3. **Genuinely no new release that day** — official data (RBI remittance report, FCNR/NRI deposit data, GIFT City stats) drops periodically, not daily.

**The fix is a wider freshness window, not a lower bar.** When briefing the Diaspora Dividend research agent, periodic official data releases (RBI monthly/quarterly remittance figures, FCNR/NRI deposit data, GIFT City quarterly reports, diaspora philanthropy announcements) are eligible candidates for up to **10-14 days after release**, not just same-day. The 2-independent-source rule and the duplicate-check-via-grep step stay exactly as strict — the agent must still confirm the SPECIFIC data point/release hasn't already been used (check by release date + figure, not just by subject), and 2 sources must still agree on the number. This only widens *when* a real, not-yet-covered data point becomes eligible; it does not relax what counts as verified.

### Global Bharat skipping: a research-freshness problem, not a sourcing-bar problem

Global Bharat has the second-worst skip rate (around a third of days). A skip-commit audit (2026-12-27) showed a different cause from Diaspora Dividend: the dominant failure mode is the research agent re-surfacing a person who's **already been published**, sometimes months earlier — Anil Chakravarthy/Adobe (Sept 21), Nithya Raman (Nov 9), Ramanathan (Sept 22), Panchanathan (Sept 18), Jay Chaudhry (Sept 24) each resurfaced as an apparently-fresh candidate in a later cycle before being caught. The second recurring cause is the explicit India-upbringing bar correctly rejecting candidates who are Indian-origin by heritage/surname but didn't actually grow up in India (e.g. raised in the US/UK from infancy) — that bar is working as intended, not a flaw to fix.

**The fix is a stronger do-not-repeat briefing, not a different verification standard.** When briefing the Global Bharat research agent each cycle:
- Supply the do-not-repeat list as explicit **named people with their publish dates**, not just subject keywords — a generic "don't repeat recent topics" instruction is what let the same names resurface.
- The independent grep-verification step (`grep -ril` over `public/global-bharat/*.json` and `src/scripts/*.json`) must search **by the candidate's full name specifically**, not just by a company/keyword, since a repeat candidate's company or achievement angle often differs slightly from their first appearance even though the person is the same.
- Keep the explicit India-upbringing/origin-confirmation bar exactly as strict — it is correctly filtering out weak candidates, and loosening it would trade a skip for a misleading claim.

No actual duplicate has ever reached publish (the grep-verification step has caught every one before drafting) — this is a cost of the research agent's own search being noisy, not a gap in the pipeline's safety net. The fix reduces wasted research cycles and honest skips, not a correctness bug.

## Daily cycle

1. **Generate** — run the render script for each pillar due that day. Output lands in `content-queue/pending/<date>_<id>/` with a `card.json` (status: `pending`).
2. **Approve** — review via the Content Desk dashboard (Claude Artifact, see project memory for the URL) or manually flip `card.json`'s `status` to `"approved"`.
3. **Publish** — run `node pipeline/publish-all.mjs <date>_<id>`. This schedules the post to Instagram/Threads/X (via Buffer), YouTube (direct API), Facebook (direct API), Mastodon (direct API, native `scheduled_at`), and Pinterest (direct API) — all for the same future slot instant, so every platform goes live together. Bluesky has no native scheduling; it's handled separately (below).
4. **WordPress digest — NOT optional, NOT covered by step 3.** WordPress is a 6th, separate deliverable per day, not another pillar's platform target — `publish-all.mjs` has zero WordPress awareness, so publishing all 5 video pillars does NOT publish the digest. After drafting `public/wordpress/<date>.json` and passing `check-duplicate.mjs`/`check-staleness.mjs` (a DUPLICATE verdict against that same day's own 5 pillars is the expected self-reference false positive — proceed), it still has to be explicitly sent: `node pipeline/wordpress-cover.mjs <date>` then `node pipeline/wordpress-publish.mjs <date>`. A drafted-but-unpublished digest looks identical to a real one in every check that only looks for the FILE — see the note on `wordpressPostId` below. Real incident: 2026-09-22's digest was drafted, passed both checks, and sat unpublished for a full day before the user caught it directly on the live site — the two coverage checkers reported "clean" the entire time. **A digest is only actually done once `public/wordpress/<date>.json` has a real `wordpressPostId` field, written back by `wordpress-publish.mjs` after a successful send** — its mere presence on disk proves nothing.
5. **Bluesky** fires via `.github/workflows/bluesky-schedule.yml`, a cron-triggered GitHub Action that calls `bluesky-slot-runner.mjs` at each slot's actual instant — this is a workaround for Bluesky's API having no "publish later."
6. **Facebook first comment** fires via `.github/workflows/facebook-first-comment.yml` shortly after each slot, posting an auto-generated engagement question once the post is actually live (not at schedule time — see that workflow's header for why).
7. **Homepage sync** fires via `.github/workflows/homepage-sync.yml` shortly after each slot, rebuilding bharatat100.com's archive from whatever's now live and pushing — Netlify is Git-linked to this repo and auto-deploys on push.

Steps 5-7 all run independently on cron, all push to `main`, and all `git pull --rebase` before pushing to avoid stepping on each other (see comments in each workflow).

`check-missed-days.mjs` and `check-platform-coverage.mjs` both check for a real `wordpressPostId` (not just file existence) as of 2026-09-23 — a repeat of the Sept 22 gap should now surface on the very next routine run instead of going unnoticed.

## One-time auth setup (per platform)

Each of these opens a local browser OAuth flow and saves a token file to the repo root (all gitignored — see `.gitignore` and `feedback_secret_handling` in project memory: never `cat`/`Read`/unredacted-`grep` these files). Only needed once per platform, or if a token is revoked:

- `node pipeline/youtube-auth.mjs` → `youtube-token.json`
- `node pipeline/facebook-auth.mjs` → `facebook-token.json`
- `node pipeline/wordpress-auth.mjs` → (WordPress OAuth, see script header)
- `node pipeline/pinterest-auth.mjs [--sandbox]` → `pinterest-token.json`
- Bluesky and Mastodon use simple API tokens/app passwords in `.env`, no OAuth flow.

GitHub Actions workflows that need these tokens read them from **repo secrets** (Settings → Secrets and variables → Actions), reconstructed into the gitignored file at runtime — see `facebook-first-comment.yml` for the pattern. Any workflow needing `pages_manage_engagement` or similar was re-authed after adding the new scope; check each script's SCOPES constant if a permissions error (`(#200)` etc.) shows up.

## Repo layout

- `pipeline/` — all Node scripts (render, publish, auth). ~44 files with unusually detailed header comments explaining *why*, not just what — read the header before changing a script's behavior.
- `src/` — Remotion React components (video compositions).
- `content-queue/{pending,approved}/<date>_<id>/` — one folder per content package; `card.json` is tracked in git (media files are not — see `.gitignore`).
- `.github/workflows/` — the 3 cron-scheduled automation workflows described above.
- `netlify-deploy/` — the actual published site content; auto-deployed by Netlify on push (Git-linked, not manual upload).
- `homepage.html` — the editable homepage source (has an `__ARCHIVE_DATA__` placeholder); never publish this directly, always run `pipeline/deploy-homepage.mjs` which builds and deploys it.

## Platforms (7 live, 1 sandboxed)

Instagram, YouTube, X, Threads, Facebook, Bluesky, WordPress, Mastodon are live. Pinterest is built and working but still Meta-equivalent "sandboxed" (pins only visible to this account) pending Pinterest's own Standard-access review — see `project_pinterest_pending` in project memory.

## Known structural limits (not bugs, just platform reality)

- **Instagram/Threads are published via Buffer**, not this project's own API credentials — meaning we can't act on their post IDs afterward (no auto-commenting, no reading engagement) without replacing Buffer with a direct integration, which is its own multi-week project (Meta app review for both, X's free-tier API access is uncertain). Facebook and everything else use direct API integrations.
- **Instagram/Threads Story polls cannot be automated at all** — Meta's own API docs confirm interactive stickers (polls, quizzes) are not exposed to third-party apps, full stop. Not a permissions gap; there is no supported path.
