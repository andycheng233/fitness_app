# Personal fitness app | Build plan

**Start with an installable web app and a $0 monthly infrastructure target.** The first release should replace a workout notebook. The second should plan a week around the user's actual availability and track food. Add private groups after the personal features work reliably.

Assumptions for budgeting are one developer using existing hardware, 1–20 people, no ads or billing, a provider-hosted address, and mostly text and numbers. Costs are in USD. No paid AI service is required for the core app.

## Planning around any activity

Begin with “What do you want to do, and how much time do you have?” Let someone describe a goal in their own words or select activities. Confirm the result as editable fields for goals, priorities, experience, days, minutes per day, equipment, activities to avoid, and preferred exercises. Make exceptions like “only 20 minutes today” easy to enter.

**The key design decision is to separate what can be logged from what the app can confidently program.** Anyone can log a new activity immediately. Automatic planning uses tested templates for the activities it knows. For an unfamiliar activity, offer a time block, ask for the person's routine, and save it for reuse. Keep a list of unsupported requests to guide the next templates, with user consent before collecting feedback.

| Example request | What the planner does | How progress is measured |
|---|---|---|
| “Get stronger, twice a week, dumbbells only” | Choose two full-body sessions, filter equipment, remember substitutions, and suggest progression from completed sets | Best load for the same reps and exercise |
| “Run a 5K and keep lifting, three days total” | Ask which goal takes priority. If running comes first, fit two runs and one strength session into the available slots | Pace over comparable distances, plus lifting records |
| “I want 15 minutes of mobility on weekdays” | Build short timed sequences from preferred movements | Sessions completed and minutes |
| “I play badminton every Thursday and want to train around it” | Reserve Thursday, record match duration and effort, then schedule the other requested activities | Attendance, duration, and custom metrics |

### How a plan changes

1. Convert the request into constraints. Start with form controls and common phrases for free. Show the parsed request before saving. Ask one focused question when constraints conflict, such as which goal to prioritize.
2. Reserve fixed events. Select compatible session templates and fit them to the remaining days. Include warm-up, rest and transitions in the time budget. Trim optional blocks first. If the plan still does not fit, show the trade-off.
3. Allow swaps, a shorter version, and a preview of the week. Save each accepted plan as a version. Changing a future session never edits a completed one.
4. Use actual results and a simple effort rating. For example, when all working sets reach the top of a chosen rep range at the intended effort, suggest the smallest available load increase. For a timed session, compare duration or pace against the user's goal. Show why and let the user accept, edit, or dismiss each suggestion.
5. After missed sessions, offer to move or skip them. If a person routinely completes two out of four days, offer a two-day plan. Preserve the original goal for earlier weeks.
6. If conversational planning becomes essential, an optional language model can translate a request into the same fields. Validate its output against time, equipment, preferences, and available templates. Send only the information needed with permission. Set a usage cap and keep the form available. This optional service is outside the base budget.

## What the app should feel like

Open **Today** and see the next workout, how many sessions remain this week, the current streak, and calories and protein logged so far. Keep **Start workout**, **Log food**, and **Weigh in** one tap away. An unfinished session takes priority over a new one. Use four main tabs at launch — Today, Train, Food, and Progress. Add Friends when there is someone to invite.

### Train

- Start from a saved routine, a suggested session, a previous workout, or a blank page. Begin with the exercises you actually do and support custom additions.
- Show the last comparable set beside each entry. Pre-fill the next set and provide large controls for reps, weight, done, undo, and skip. Record warm-ups separately. Support bodyweight, assisted movements, and timed or distance-based activities.
- Save each change on the device immediately. Save the rest timer's end time so it reads correctly after unlocking the phone. Keep a visible distinction between saved locally and synced.
- When finishing, show personal records, duration, and the next session. Keep the actual completed workout separate from the template so future edits preserve history.

### Progress

- Save original units with each measurement. Normalize for comparisons and round only for display. Show body weight as individual entries and a trailing seven-day average over recorded days. Average multiple readings per day first. Leave gaps for missing data.
- Show heaviest working set, most reps at a given load, and best load at a selected rep count. Compare the same exercise variant and equipment. Keep estimated maximums optional and clearly labeled.
- Show completed versus planned workouts by week. Recalculate records and streaks when someone backdates, corrects, or deletes an entry.

### Food

- Start with manual label entry, recent foods, favorites, meal copying, and saved recipes. Allow a quick calorie-only entry. Keep missing protein, carbs, or fat values marked as unknown.
- Search [USDA FoodData Central](https://fdc.nal.usda.gov/api-guide/) through a server function that protects the API key. Cache common lookups, delay requests until typing pauses, and show brand, serving basis, and raw/cooked state when available. The default limit is 1,000 requests per hour per IP address.
- Calculate a portion using its stated basis. For example, 150 g of a food with 120 kcal per 100 g contributes 180 kcal. Require a known conversion before switching between grams and servings. Save nutrient values with the log so later changes to the food listing never rewrite past meals.
- Let users set their own calorie and macro targets or leave them blank. Keep manual logging and saved meals available offline. Test the database against a week of real groceries before spending time on barcode scanning or another provider.

### Streaks

Use a daily check-in streak alongside a weekly workout goal. A completed workout, logged meal, weigh-in, or explicit rest-day check-in can count once per local date. Opening the app alone earns nothing. A streak stays active through today if yesterday qualified. Record the original local date and time zone so travel does not rewrite history. Only completed workouts count toward the weekly training goal.

## How friends join

1. Send a single-use invitation link through the group chat. The recipient signs in, accepts the invitation, and chooses what to share. An invitation to the app does not automatically make all users friends.
2. Start with a small feed of explicitly shared summaries such as a completed session, a personal record, or weekly progress. Add reactions and optional reminders with mute controls. Keep food, body weight, photos, and private notes hidden by default.
3. Let a host schedule a session, pick a routine, and collect RSVPs. Each participant gets a personal copy with their own loads and substitutions. Share attendance and completion. Add live status only if the group uses scheduled sessions regularly.
4. Try a four-week consistency challenge. Freeze each member's weekly target at the start. Give one point for each completed training day up to the target, then divide by the target. Two of two and four of four both earn 100%. Average the four weekly percentages. Agree on a group time zone and an offline sync grace period. Compute scores on the server and recalculate after corrections.
5. Make leaving groups and revoking sharing easy. Test removal with a second account. Revocation stops future access, but cannot recall screenshots or earlier exports.

## Technical design

| Layer | Choice | Implementation |
|---|---|---|
| Phone interface | React, TypeScript, Vite, Tailwind CSS | Mobile layouts, large tap targets, numeric keypads and a manifest for home-screen installation |
| Offline use | Service worker, IndexedDB through [Dexie](https://dexie.org/) | Cache the app shell and keep logs and pending changes in an account-specific local database. Follow the [offline web app guide](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation). |
| Cloud | Supabase Auth, PostgreSQL and Edge Functions | [Google sign-in](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), invitation checks, sync, food lookup, and challenge scoring |
| Planner | TypeScript functions with versioned templates | Keep rules separate from screens so they can be tested and reused in a future native app |
| Charts and testing | Recharts, Vitest, Playwright | Test calculations, browser flows, and permissions, then verify on real iPhone and Android devices |
| Deployment | Cloudflare Pages | Use the included [pages.dev address](https://developers.cloudflare.com/pages/get-started/git-integration/) and send a link. Install through [Safari on iPhone](https://support.apple.com/guide/iphone/iphea86e5236/ios) or [Chrome on Android](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=en-au). |

### Data and sync

- **Account and plans** — Profiles, goals, weekly availability, activities, templates, plan versions, and scheduled sessions. Each activity describes which metrics to show, their units, and how to compare them.
- **Training** — Completed sessions contain ordered blocks. A block can hold lifting sets, intervals, distance and time, or custom measurements. Store common metrics in typed columns and validate custom values against the activity definition.
- **Daily logs** — Body measurements, meal entries with nutrient snapshots, recipe portions, and explicit check-ins. Derive streaks and charts from these records.
- **Social** — Friendships, group memberships, invitations, shared summaries, events, RSVPs, and challenge rules. The server computes public summaries from eligible data and sharing choices.
- **Offline writes** — Save each edit and a pending operation together. Assign an ID on the device. Retry on reconnect or app open. Acknowledging the same ID twice must never create a duplicate. Flag conflicting edits from two devices before overwriting. Retain deletion markers so an older device cannot restore deleted records.
- **Privacy** — Enforce owner-only access to raw logs using [Postgres row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security). Grant access to separate summaries only to approved viewers. Check invitations on the server. Keep privileged keys off devices and avoid logging health data. Clear account-specific local data on sign-out after pending changes are handled. Explain that the project operator can access the hosted database.
- **Recovery** — Provide CSV export, full JSON export and restore, and account deletion. Schedule encrypted database exports to a separate location and test restoration. Supabase [recommends regular off-site exports on its free tier](https://supabase.com/docs/guides/platform/backups). A browser cache alone can be [cleared or evicted](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria).

## Releases and effort

These are rough hands-on estimates for a developer comfortable with TypeScript and SQL. They include basic testing. Learning the stack, specialist training libraries, native store releases, and ongoing support add time.

| Milestone | Hours | What must work before moving on |
|---|---:|---|
| 1. Personal logger | 15–25 | Install on a phone, create a routine, log sets and timed blocks offline, reopen mid-session, finish, and export and restore history |
| 2. Sync and progress | 15–30 | Sign in, recover on a second device, retry a sync without duplicates, see weight and performance trends, and test streaks across midnight |
| 3. Adaptive plans | 15–30 | Generate a realistic week for each example request, shorten a session, swap equipment, and preserve completed workouts |
| 4. Food | 10–20 | Recreate an ordinary day of meals, verify portions against labels, and repeat a meal offline |
| 5. Private group | 20–40 | Invite two friends, complete a shared event, check challenge scores, and confirm a removed friend loses access to shared summaries |

**Total** — 55–105 hours for the personal version and 75–145 hours including the first social features. At 10 hours a week, budget about 6–11 weeks and 8–15 weeks respectively. Use the first version for a week of real workouts while building the next milestone.

## Budget and upgrade decisions

| Option | First year | Later years | Decision |
|---|---:|---:|---|
| Home-screen app, free tiers | $0 | $0 while within limits | Recommended for personal use and the initial group |
| Home-screen app, Supabase Pro | From $300 | From $300 | Consider for uptime and managed backups or if actual usage exceeds free limits |
| Both app stores, free backend | $124 | $99 | Consider only if native features justify the extra development and review work |

- [Cloudflare Pages](https://developers.cloudflare.com/pages/functions/pricing/) serves static assets for free. [Supabase Free](https://supabase.com/pricing) includes a 500 MB database, 5 GB of egress and 500,000 Edge Function invocations. A free project can pause after one inactive week. Monitor database growth and bandwidth monthly. Pro starts at $25 per month.
- The [USDA API](https://fdc.nal.usda.gov/api-guide/) offers public-domain nutrition data with a key. Check coverage in the users’ region. A commercial database, photo recognition, paid AI, custom domains, and paid development tools are excluded.
- Native distribution adds [Apple's $99 annual fee](https://developer.apple.com/help/account/membership/program-enrollment) and [Google Play's $25 registration](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en). New personal Google Play accounts also have [testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en). Fees exclude developer labor and any taxes.
- The subscription being replaced costs about $360 per year. A free-tier app can save that in cash. If you hire someone, multiply the estimated hours by their rate. At an illustrative $50/hour, the first social release would cost $3,750–$7,250 in labor.

**First field test** — Use the phone in airplane mode for a workout, lock it between sets, reopen mid-session, finish, and reconnect. Confirm every set appears exactly once on a second device and the next workout shows the correct previous numbers. Repeat with a timed activity. Fix any lost or duplicated data before adding social sharing.
