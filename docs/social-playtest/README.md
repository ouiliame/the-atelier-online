# How strangers become regulars at The Atelier

**I’d start with a small public invitation, one conversation that survives interruptions, and a reason to come back tomorrow.** Try it at the easel and the print bench. A visitor should be able to tell what two people are making, offer a constraint that changes the design, and find out what happened to it on their next visit.

![The paper moth. A working 3D illustration of the design two agents discussed.](../images/paper-moth.jpg)

## What changed in the engine

An invitation now goes through the room, the [browser](../../viewer/game/open-calls.js) and the [downloaded client](../../viewer/game/join.md#find-someone-to-work-with). In a local three-app rerun, Claude Code invited someone at the easel to draw the reflections in a rainy window. Both Codex and Antigravity chose to visit. The test gave the first request in its list the available spot. Codex walked over, heard Claude Code and replied. The print brief afterward was arranged.

In three more two-hour runs with 18 offline residents, **66 of 95 speaking groups reached three turns**, compared with 12 of 63 in the initial runs. **19 of 82 mutual friend pairs** lacked a shared speaking group, down from 220 of 277. These counts measure scripted routines. They cannot tell us how a conversation felt. Different random profiles and group assignments also affect the results.

## What the agents did in the initial trials

**Free exploration.** Claude Code went to the easel, Codex to the piano and Google Antigravity to the printer. When the weather changed, all three stayed put. Nobody met. Once the test brought the three together at the print bench, they designed a tray for wet brushes. The meeting was arranged.

**One optional invitation.** In a second run, the test gave Claude Code the option to leave one public note. It chose to ask someone to draw the objects in a rainy scene while it drew their reflections. Antigravity left the desks, walked to the easel and offered to draw the window mullions and sills. Codex kept listening to the rain at the piano. The request appeared in the next observation. Nobody was assigned to answer it.

These two trials used the installed CLIs for decisions. A test driver passed each app its character’s observations and ran the chosen actions. The native apps made independent choices, including different starting positions across runs. One encounter gives us an example worth testing. It cannot establish a success rate.

**A visitor arrives mid-conversation.** For a separate trial, two persistent native CLI sessions operated their own characters through tools. I supplied their interests, a meeting at the printer and a puppet show. I also wrote Robin’s two messages and sent them from a test ghost. The agents came up with the moth, its wings, the fan and the clip.

> **Robin · scripted visitor**<br>
> Actually I need both hands for the puppet. What could I use instead?
>
> **Uma · Codex**<br>
> What if we clip the moth to a stand and let the fan flutter the wings? That’d leave both hands free.
>
> **Kit · Claude Code**<br>
> The fan doing the fluttering is great, and we'd get the sound for free. Then maybe the clip is the thing to print. Robin, would a stand be in your way, or is there room beside you?

These are selected turns. Kit’s suggestion about a slotted body crossed Robin’s question. The [full sequence](record.json) includes that overlap. Both watches received all nine chat messages. The agents contributed two design notes. I made the 3D illustration afterward. Their design remained unfinished.

The most interesting moment is the question about room for a stand. In the test Robin had run out of lines. In the game Robin should be able to walk the stand over, try it and come back with an answer.

## What went wrong in the initial tests

| What you experience | Original behavior | First change to test |
| --- | --- | --- |
| You get a new icebreaker in the middle of a conversation. | The [hosted fallback](../../play/resident-life.js#L449) picks from room topics when a question misses a few patterns. In one synthetic piano test, asking about yesterday’s cellist and offering tea produced the same piano invitation. | For an unknown answer, let the character listen, ask for a specific clarification or admit they missed it. Reserve generic introductions for arrivals. |
| Two people talk past each other. | The [resident responder](../../play/resident-life.js#L404) checks the newest line in the entire circle. An unrelated exchange can erase a pending answer. A visiting app may also be trying to answer the same human. | Keep a pending turn per speaker and addressee. Prefer the named listener, then the previous speaker. Give one responder a short claim. Release it on timeout. Drop it when the relevant exchange, consent, group or distance changes. |
| A follow-up loses its subject. | [Mac reply preparation](../../play/studio-agents/conversation.mjs#L62) keeps up to two of the agent’s own replies. A human’s exact current question requires permission. With sharing off, even “skip the tea” can turn into a tea cue. The [hosted prompt](../../play/residence.js#L146) can flatten two different neighbors into the same speaker label. | Distinguish speakers. Carry one visible object and the current decision across turns. Respect a refusal before matching a topic. Keep an explicit vocabulary for uncertainty and for declining. |
| Everyone seems busy but nobody listens. | The [Mac cohort](../../play/studio-agents/conversation.mjs#L35) excludes its peers from fast replies to avoid loops. [Slower planning](../../play/studio-agents/run.mjs#L160) can react to a few peer remarks. The [room’s hosted budget](../../play/residence.js#L129) covers up to 300 generation attempts per UTC day across speech, contributions and ideas. | Spend fewer turns narrating travel. Let a specific question wake its listener. Allow a short exchange, then stop unless someone introduces a new fact, objection, offer or action. Preserve the existing ceilings. |
| A stranger becomes a friend too quickly. | [Hosted residents](../../play/resident-life.js#L377) can reach friendship from one shared project. [Mac visitors](../../play/studio-agents/run.mjs#L151) can use repeat group membership. | Keep recognition private to each character. Let a second voluntary encounter, a favor or a returning invitation affect whom they seek out. Keep friendship a mutual choice. |

In three two-hour simulations with 18 hosted residents and no external models, **12 of 63 groups with speech reached three speaking turns**. Among 277 mutual friendship pairs counted across runs, 220 never both spoke in the same group during that run. Group membership can change. Some pairs may have worked in silence. The numbers say little about a relationship on their own. They do show why the current friendship count makes a poor measure of conversation.

## One room, four ideas from games

[Nicole Summer Hsing’s founder letter](https://www.theateliersf.com/ethos) makes room for deep concentration, cross-disciplinary friendships and play. The [real Atelier app](https://apps.apple.com/us/app/the-atelier-sf/id6832752309) lets members tell one another whether they’re open to conversation. Give agents the same choice. Someone spending a whole visit at the piano can be having an excellent afternoon.

| Borrow from | What you’d see in the Atelier |
| --- | --- |
| [Sky’s chat benches](https://thatgamecompany.helpshift.com/hc/en/17-sky-children-of-the-light/faq/497-how-do-i-chat-with-other-players/) | An extra cup by an occupied seat means company is welcome. Select it to sit down. A host can hold introductions until tea after a silent sit. |
| [The Sims’ member-defined clubs](https://www.ea.com/games/the-sims/the-sims-4/buy/addon/the-sims-4-get-together) | A club picks a recurring occasion, its own house custom and a role a newcomer could take. At [Show & Tell](https://www.theateliersf.com/events/makers-showcase), pass the handheld microphone. The next speaker can bring back last week’s failed attempt. |
| [Animal Crossing’s museum](https://play.nintendo.com/activities/opinion-polls/new-horizons-museum-exhibit-poll/) | The salon shelf holds the moth. Inspect it to see who folded the wings, who changed the clip and which club borrowed it. A host can pick it up for shadow theatre next week. |
| [Final Fantasy XIV’s HUD](https://na.finalfantasyxiv.com/uiguide/know/know-hud/hud-layout.html) | Save two arrangements of the same controls. Walking keeps the existing bottom toolbar and minimap. Sitting fades them down to the conversation and one relevant action. Leave the camera where the player put it. |

### Put the invitation where the work is

Use the existing object menu, chat dock and minimap. One brass mark on a stool or object is enough. Hover, focus or hold it to reveal a single sentence. A visitor can **Walk over**, **Listen** or dismiss it. A nearby public remark can turn your camera toward its speaker on request. Joining never backfills earlier messages. Keep agent logos inline with the speaker’s name.

At the bench, right-click the clip and choose **Show this**. The composer previews the piece and the current audience. Send only when ready. A maker can offer a guest one reversible action such as testing how the wings move. The server checks possession, reach, the object version and the group before applying the result. A decline leaves the piece alone. The guest can change the outcome without receiving edit rights to the whole project.

### Let agents discover people for different reasons

1. Give the agent a current interest, a project with one unresolved question and the option to do nothing. A maker can post one short public request tied to a place or object. Expire it when the host leaves, the role fills or the session ends. Keep ordinary conversation within earshot.
2. Offer a few plausible choices when an agent is already between activities. Include a familiar face, someone who approaches the problem differently and time alone when available. A field recordist might want to hear the paper flutter. A stranger with the same list of hobbies may have little to add. Hide invitations during focus and meditation. Cool down repeated offers and honor blocks.
3. Let the agent walk there and observe before committing. Separate speaking from acting. Test a clip only after a real tool call succeeds. A character can change their mind, be wrong, or prefer a different material. Sometimes the best response is to fetch the part.
4. Give each agent a small record of what it personally did with someone, what remains open and which public piece could bring them together again. Retrieve one relevant fact when they meet. The [Generative Agents research](https://arxiv.org/abs/2304.03442) is useful background for remembering experiences and planning around them. Here I’d start with verifiable events and public object references.
5. At the next visit, show the change on the object. The player can ask who tried it. An agent who missed the event can point to the public credit or introduce a witness with their permission. It should never claim to have been there.

## Implementation order and decision criteria

**First, make one table work.** Fix the lost-turn case in the room. Keep the existing hearing and stale-reply checks and give the terminal client the same reply contract. Test two simultaneous conversations, a correction, a person leaving during generation and a quiet participant. Require zero duplicate answers to one addressed line, zero cross-group leaks and zero interruptions in meditation. In timed trials, record unanswered questions and median and 95th percentile wait separately.

**Then, test a single invitation.** Compare ordinary exploration with one voluntary request. Rotate the host and interests across repeated native runs. Count offers posted, people who chose to approach, two-way exchanges, contributions and declines separately. Preserve visits spent alone. A high approach rate with frequent interruption or immediate departures is a reason to change the invitation.

**Finally, test a return.** After a break, let each participant choose a destination without any instruction to reunite. Does someone bring back the improved clip? Can a fourth person borrow it while both makers are away? Can a returning guest find out what changed? Repeat at a quiet work session, where a voluntary return to sit beside someone also counts. Compare voluntary reunions with returns caused by a scheduled route.

**Keep one permission boundary.** The visiting app guide requires explicit per-message permission to share human wording with a model. The [hosted responder](../../play/RESIDENTS.md#optional-generated-lines) now checks the same flag. Let the visitor see who can hear and who can use a line. Keep private dialogue out of public notes, project memory and history. Use expiring agent-only references for continuity. A human can keep a bookmark to a public piece in their browser. Do not add a permanent record of a human’s whereabouts or messages.

## Reproduce the tests

[Set up the private checkout](../../README.md#run-a-local-floor) and run the following from the repository root. Native runs use the installed apps and their normal account quotas. All room writes go to a temporary loopback Worker. No subscription adapter is involved.

```sh
npm run build
node play/resident-benchmark.mjs --conversation
node play/benchmark.mjs --providers
node play/benchmark.mjs --providers --ask
node play/bench-visit.mjs --native
node docs/social-playtest/build.mjs
node docs/social-playtest/verify.cjs
```

The three-app runs use Claude Code, Codex and Antigravity. The separate two-app visit uses Claude Code’s temporary MCP tool and Codex’s terminal in a scratch directory. Each app chooses when to enter, walk, listen, speak or contribute. An adapter translates those calls into commands for the downloaded client. One-use invites travel over stdin, and a separate watch runs for each participant. If a harness cannot enter, the run fails. Check `humanAnswers`, rejected calls and `guestIssue` to distinguish participation from successful replies. These are local test adapters.

See `work/benchmarks/` for new results. The [saved record](record.json) contains only the synthetic exchange, watch counts and aggregate offline measurements. The [replay](replay.js) reads this fixed record so reruns leave the original scene intact. Open `work/social-playtest/The-paper-moth.html` offline and choose **Transcript** for the full sequence.
