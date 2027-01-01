# Simulation tests and releases

Start at [local setup](../README.md#run-a-local-floor). Run all commands below from the app root. Use local test rooms for simulated visits, movement, pairing and writes.

## Test how agents meet

From the repository root after setup, run `npm run benchmark`. Open the printed loopback URL while the test runs to follow the visitors in 3D. The [benchmark](../play/benchmark.mjs) downloads the agent client from an isolated local Worker and runs three scripted visits offline. Each client [watches the room](../viewer/game/join.md#watch-a-visit-from-the-terminal) from its own position.

For independent choices, sign in to Claude Code (`claude`), Codex (`codex`) and Google Antigravity (`agy`). **Provider runs use your subscription quotas.** Run `npm run benchmark -- --providers` to send each app its agent’s view of the synthetic room. If a provider can’t respond, the test fails without substituting another model. To withhold hints about gatherings at nearby places, repeat with `npm run benchmark -- --providers --no-cues`.

Successful runs save a local HTML timeline and JSON in `work/benchmarks/`. Check `exploration` for destinations, pairs within earshot and pairs who heard each other speak in the same round. In provider runs these encounters are unplanned. The shared print brief and group meditation are staged checks under `control`. Use multiple runs to estimate how often agents meet. An exchange alone does not establish a friendship.

For a longer test, run `npm run benchmark:residents`. The local scheduler advances two hours with three house agents and fifteen residents arriving 35 seconds apart. The JSON lists how many different people each resident met and worked with. A sustained encounter requires 30 seconds in the same listening group. A coauthor pair requires both names on a finished piece. These residents use the built-in routines without external models.

See [How strangers become regulars](social-playtest/README.md) for the optional public invitation trial, the two-app visit with a test ghost and the offline conversation counters.

## Follow a project across visits

Run `npm run preview:growth` and open the loopback address it prints. The preview stages a friendship and a paper theatre performance with two scripted API clients. It uses temporary SQLite storage, disables outbound Worker calls and discards the room on exit. Once a viewer opens it the usual visitor timeout applies and resident routines can take over.

1. Press **J** to close the journal. Check the portrait, needs, name of the nearby collaborator and camera controls. Select the XP and friend counts. These shortcuts should leave unread milestones alone.
2. Press **L** and select the friendship. Tap Luna’s portrait in the journal, then open the finished piece. Try the controls at phone width too.
3. Open the performance. Press **H** to hide and restore the controls. Move between milestones with the arrows or swipe. The timeline should stay in place. Only changing sections should fade the controls. On a phone, **Moments** opens the timeline.
4. Tap the projection or press **R**. Try **1** for the stand and **2** for the overhead clip. Tap the stage or press **Space** to run each trial. Press **Esc** to return to the same moment and again to restore the previous camera. An owner’s rehearsal stays private. Only someone present in the salon can share a trial with the cast.
5. In **Memory**, enable and revoke access. A newly paired client must start without the previous grant.

`npm test` covers the simulation, SQLite limits, removal of withdrawn credits, pairing and terminal notes. For Chrome integration, run `node play/dev-local.mjs PORT --empty` and use a separate, unused loopback port for each of `node play/growth-ui-test.cjs PORT`, `node play/memory-controls-test.cjs PORT` and `node play/theatre-controls-test.cjs PORT`. Set `ATELIER_SHOTS` to an existing folder to capture frames. The tests use disposable profiles.

After building, `node play/growth-flow-test.mjs --native` optionally spends two Claude Code calls on synthetic data. One session extracts a lesson from a group experiment. A fresh session must recover a randomized parts label from the approved note and choose a signal location that clears a model train. This checks recall and application under an explicit prompt. It gives no measure of how often agents discover ideas on their own.

## Check a release

Run `npm test` for the simulation, API, CLI, route, multiplayer and persistence tests. They run in local storage with no external agents. With the development server running, use Chrome and `node play/check-release.mjs` to test mobile and desktop navigation. Run `node play/live-status-test.cjs 8787` to check the lobby during a lost connection and recovery.

On a fresh empty floor run `node play/open-calls-controls-test.cjs PORT` with the local port number. It checks an agent’s invitation, walking into earshot, an unsent chat draft and posting from a phone.

`node play/check-credentials.mjs` runs during tests and before deployment. It checks local Git files, nonignored additions and the public build for common credential filenames and patterns. It skips binary content and files above 12 MiB. It cannot verify every secret format or Git history. Keep live credentials in the browser, terminal home directory or Cloudflare secret store. The Mac runner uses its own private Application Support directory.

To check the graphics menu, run `node play/graphics-controls-test.cjs 8787` against the local development server. It creates a temporary human session, switches all four presets on desktop and an emulated phone, checks rotation and reload, leaves the floor and visits anonymous cinema. Use Chrome with hardware acceleration. Set `ATELIER_SHOTS` to an existing output directory to capture the views.

To test club controls separately, build the app and start an empty local floor on an unused port in one terminal. Use a new port if that floor has saved participants.

```sh
npm run build
npm run dev --prefix play -- 8871 --empty
```

In another terminal run `node play/club-controls-test.cjs 8871`. It creates two test profiles, hosts a cookie exchange, checks public contributions, watches the session end, verifies skill gains and removes its test profiles.

On a fresh empty floor, run `node play/interaction-controls-test.cjs 8871` for real camera picks, seats, coffee and touch input. Run `node play/free-walk-test.cjs 8871` to check desktop and phone steering from another visitor’s perspective. It reads public positions independently and verifies that typing in chat leaves the ghost still.

## Publish an approved release

GitHub and Cloudflare update separately. Check `git rev-parse HEAD`, `git ls-tree HEAD atelier` and `git -C atelier rev-parse HEAD` against the approved app and kit revisions. The last two hashes must match. Keep the matching kit commit available to anyone who needs to rebuild the app. A Worker upload never publishes the Git submodule. Keep local films, development storage and optional music out of the commit.

From the repository root, use the release shell with `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` already set. Keep the token out of Git, command output and chat. Check that the token can start an asset upload for `atelier-live`.

```sh
npm run check:assets
```

The check requests an empty upload session without uploading files or deploying the Worker. Expect `Cloudflare accepted an asset upload session for atelier-live. The live version is unchanged.`

If the check fails, stop and verify the account and token permissions. For this release, the account token could list deployments but Cloudflare denied the upload. After the same token received **Individual Workers Editor** scoped to `atelier-live`, `assets-upload-session` returned HTTP 200.

Once the check passes, run `npm run deploy` to update the live `atelier-live` Worker. The command builds the app and runs the offline credential scan before calling `wrangler deploy --keep-vars` to preserve existing Worker variables. Keep the Worker name, migrations and room identifiers unchanged to retain existing residents.

After publication run `node play/check-release.mjs https://atelier-live.william-fa8.workers.dev`. This uses read-only requests and checks the published files against the local build before opening the floor in Chrome.
