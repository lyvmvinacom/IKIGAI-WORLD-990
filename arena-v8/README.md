# IKIGAI Arena — integrated account equipment

## Quick question bank

Only vocabulary and Kanji are selected: 1,175 entries (600 vocabulary, 575 Kanji), no grammar. A 30-question deck draws 15 from each category. The existing 15-second timer is unchanged. N5 retains 300 Minna vocabulary questions and 235 Kanji questions. N4 retains 300 Minna vocabulary questions and uses 340 short reading questions from the current teacher-edited JFT A2 bank, distributed 114/113/113 across three explicit groups. JFT groups are displayed separately from Minna lesson ranges; no fictitious Minna lesson is assigned to them.

`jft-kanji-source.json` is a read-only export of the 19 JFT Kanji sets (371 source rows) on 2026-12-01. Duplicate words are merged; the kana-only row and two incomplete fragments are excluded. Multiple verified readings are merged and removed from distractors, leaving one valid offered answer. The JFT source in the database is unchanged. `tools/build-arena-quick-bank.py` rebuilds the arena snapshot deterministically and writes `question-bank-report.json`. `node --test tests/arena-question-bank.test.mjs` validates lengths, choices, source answers, map coverage, category filtering and balanced sampling.

Replaces the old arena entry with the tested six-map renderer (N5 Minna 1–25, N4 26–50). Uses the existing approved World login through a same-origin gate. No auth token is passed to the iframe.

## Equipment

AK47 is a built-in default for every account and every costume, with no inventory insert or coin charge. Paid items: Lu gạch 3,000; Pháo 5,000; Rìu 8,000; Boomerang 12,000 xu. Purchases use the existing transactional shop RPC and ledger. Character, pet and weapon occupy independent equipment slots. Client room messages are decorated with server-verified appearance and weapon IDs.

Weapon overlays are opt-in only on leaderboard podiums/rank rows and in the arena. Map and lesson-room actors receive no weapon slots. Arena images are normalized once from alpha bounds with preserved aspect ratio, and the companion uses the opposite side from the weapon.

## Match flow

Normal correct answer: two 5-HP hits; POW: two 10-HP hits, two charges. The host adjudicates the first received correct answer; this release does not claim network-latency compensation or server-side anti-cheat. No new wallet/XP reward endpoint is added by this renderer.

Authenticated six-digit rooms replace the offline Python relay. RPCs enforce approved accounts and room membership. Chat and completed-turn acknowledgements use the same room. The host advances 1.5 seconds after both clients finish the current effects; wrong/timeout rounds also advance. A missing participant heartbeat closes the room after 45 seconds. Rooms expire after one hour.

## Validation

- `node arena-v8/verify-client.cjs`: pure-JS component test with DOM/transport doubles; covers account boot, owned equipment, matching, names, slow-client barrier, both attack directions, POW, two-way plain-text chat, auto progression, both wrong and leave cleanup. The visual renderer is stubbed in this test.
- `arena-v8/verify-integration.sql`: transactionally creates synthetic approved users, exercises real shop/arena RPCs and rolls everything back. No real student wallet is charged.
- Production JS syntax checked and embedded assets extracted from saved prototype version 7 (trial 08).
- Mobile landscape layout retains the balanced FX budget, large left POW, right chat and independent scrolling for unusually long questions.
- No new browser/device rendering test was possible in this session; the local executor/browser were unavailable. Earlier prototype visuals were reviewed at desktop and phone-landscape sizes. iPhone 11 hardware FPS is not certified.

## Database rollout order

1. `shop/weapons-sync.sql` (paid catalog initially unpublished).
2. `arena-v8/online-relay.sql`.
3. `arena-v8/room-heartbeat.sql`.
4. `arena-v8/account-cleanup.sql` (temporary rooms cascade when an account is removed).
5. Deploy this source, then publish WPN002–WPN005 in the existing catalog.

Keep existing character/pet inventory and purchases intact. The previous arena implementation remains in app.js but is no longer used by the arena map entry; restoring that entry provides a source-only rollback.

## Arena audio update

`audio.js` owns one shared Web Audio route for the cached 34 MP3 Foley clips and quiet music. Real gestures inside the iframe unlock it; rejected playback falls back to a primed pool of six HTML audio elements. Failed decodes retry on later gestures. Interrupted contexts can be recreated, with a timeout on resume. Music has its own gain and switch, fades in at 0.13, and ducks during attacks. Map loops reuse six existing original IKIGAI audio assets; two decoded music buffers are retained at most. Hidden pages stop voices/music; leaving the arena releases listeners and closes its context before parent music resumes.

`node arena-v8/verify-audio.cjs` covers all 34 bank entries, six maps, one music loop, independent saved mutes, polyphony, background/resume, decode retry, blocked-context fallback and cleanup using audio/media doubles. `verify-client.cjs` exercises the game with the production audio module loaded. This update has no new device/browser audition: executor and browser were unavailable; iPhone playback still needs a real-device check.

## Opening hours (Vietnam time)

Students may play Monday–Saturday at 17:00–19:00 and 22:00–07:00 the next morning. Sunday is open all day, so Saturday 22:00 through Monday 07:00 is continuous. Closing boundaries are exclusive. Teachers are unrestricted, verified against the existing server account-status function and auth app metadata, never profile or user metadata.

Apply `opening-hours.sql`. The private guard shared by all live RPCs rejects closed hours. The access RPC takes no client clock and returns server time, next opening and closing. The client uses a monotonic short lease, refreshes periodically, closes an active match without recording a win/loss at cutoff, and shows the next opening. Map practice, FX previews and two-player entry share the same gate. No cron job is needed.

Validation: `node --test tests/arena-hours.test.mjs`, `node arena-v8/verify-client.cjs`, and the rolled-back `verify-hours.sql` (70 calendar boundaries plus real RPC permissions). The existing integration SQL uses a fixed-open fixture only inside its rollback transaction.
