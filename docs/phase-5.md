# Phase 5 · Friends, group workouts and challenges

**December 29, 2026 · v0.5.0** · [Open Tempo](https://andycheng233.github.io/fitness_app/)

## First session with a friend

1. Open the existing installation online. Let the update download, close all Tempo windows and reopen. Check **Settings → Ready offline**. Keep your installed copy.
2. Open **Friends** and sign in. Google is the easiest option for new friends. Each person uses a separate Tempo account. Create a username and optionally add a photo and bio.
3. Go to **People → Create invite link → Copy link**. Send it privately to one person. They can open it in a browser or paste it under **Friends → People** in their installed app. They review the inviter’s username before accepting. Repeat for the next person.
4. In **Groups**, create a group. Expand **Manage group**, choose a friend and tap **Invite to group**. They must join from their Groups tab. Add a workout or challenge once the routine you want to use has synced.
5. Everyone, including the host, chooses whether to RSVP or join a competition. For a session, tap **RSVP going → Add to my calendar**. If the day is occupied, Tempo preserves that booking. You can move it in Train first. Open the group copy in Train to change exercises or enter personal loads. Finish the calendar copy and wait for **Synced** to share completion.

## 5A · Profiles and privacy

Social features require an account, internet access and a separate opt-in profile. Your username appears on invitations and to group members. Accepted friends see your photo and bio. Photos are cropped on the device. Tap the profile circle in Friends to change your profile, opt into username requests or enable in-app reminders. Neither option is enabled by default.

## 5B · Friends

Invitation links are single-use and expire after seven days. Anyone with the link and a signed-in profile can redeem it, so use a private channel and revoke unused links. Direct requests work by exact username if the recipient allows them. Recipients can accept or decline. Senders can cancel.

Removing a friend revokes shared posts in both directions and removes replies between you. Adding them again does not restore old posts. The guest leaves any groups either of you hosts. You leave other groups where you both participate. Removing access cannot recall screenshots or copies already saved on someone’s calendar.

## 5C · Feed

Choose **Feed → Share**, preview a recent workout summary, personal record, weekly total or streak, and select recipients. Names and record loads can be visible in the preview. Body measurements, food logs, exercise notes and raw workout logs stay private. Cheers and replies are visible only to the two participants. Unshare a post to remove its replies too. The feed shows the latest 80 accessible posts. Posts are snapshots and stay as shared until removed.

## 5D · Group workouts

The host picks a time and a saved routine. Participants see the time in their local zone, the routine name, movements, sets and rep or time targets. A private copy omits the host’s weights, distances and notes. A positive RSVP and completion are group-visible. Declining or cancelling an event leaves existing personal calendar copies in place. Members can leave and hosts can remove members or delete the group.

## 5E · Four-week leaderboards

- Consistency uses a weekly target of one to seven days, locked on first entry. Each distinct day with a completed workout earns credit up to that target. Each of the four seven-day periods is worth 25 points. Two of two and four of four both get full credit. The leaderboard shows progress toward 100% for the whole challenge.
- Strength compares the highest completed working-set weight on the exact exercise. Warm-ups are excluded. Loads are normalized to kilograms and displayed in the viewer’s preferred unit.
- Joining shares the relevant counts or top load with the group, including members who join later. Registration closes after the first day. Completion timestamps use the host’s time zone. Existing workouts on the start day can count. Sync offline logs and corrections by the end of the second day after the challenge. Results then freeze. Withdrawing removes your score. These are friendly competitions based on self-reported logs.

## 5F · Accountability

Alerts include pending requests and group invites. Opt in to see session-day reminders and training nudges in Today and Friends. Nudges are limited to one per friend per direction every 24 hours and can be muted individually. Alerts also shows a private weekly summary. Notifications are in-app only. Refresh Friends to see changes immediately. While visible, the page also checks for changes once a minute.

## Deployment and verification

The existing log remains owner-only. Apply the SQL files under supabase in numeric order on a new deployment. Phase 5 adds 002_friends.sql and 003_event_index.sql. No paid services, storage buckets or messaging providers were added. The social tables are server-side and separate from personal JSON backups. The project operator has database access.

The authenticated RPC checks membership and consent before returning summaries. Private tables deny direct client access. The database advisor flags their lack of client policies by design. A pre-existing warning about leaked-password protection remains. A sync trigger updates opted-in event scores when workout history changes. It isolates scoring errors from personal writes.

All 33 automated checks passed locally alongside the isolated database tests. Verification covers the production build, offline upgrade with an active workout, guest navigation, mobile and desktop layouts, invitation reuse, multiple accounts, selected audiences, removal, group workout completion and corrected, capped and frozen scores. Automated social flows use isolated PostgreSQL and synthetic sign-ins. Live checks verify database permissions and an empty profile, with no real invitations or personal account changes. Physical phones, Google sign-in by invited friends and real cross-account sync remain field checks.

All 33 checks passed against the published build. Chrome reported no installability or manifest errors and reopened offline. An initial test reloaded immediately after ending a plan and interrupted a pending local save. The test now waits for **Saved on device** before reloading and passed three more offline runs. Wait for that confirmation while offline or **Synced** when signed in online before closing or switching devices.
