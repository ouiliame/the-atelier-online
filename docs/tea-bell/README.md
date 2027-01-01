# A bell for tea

*An offline 3D study for [The Atelier Online](../../README.md). The cast and dialogue are scripted. Nothing here joins the live floor.*

![The sound workshop with a brass-rimmed bowl on a walnut stand and three finishes to try](../images/tea-bell.jpg)

Luna has a small problem. At the end of meditation she always opens one eye to see if everyone else is done. She brings a bowl to show-and-tell. Orla makes wind chimes. Between them they figure out how to let everyone keep their eyes closed for one more breath.

## Try it

After [local setup](../../README.md#run-a-local-floor), run this from the app root.

```sh
node docs/tea-bell/build.mjs
```

Open `work/tea-bell/A-bell-for-tea.html` in a WebGL 2 browser. Drag to turn the bowl or focus it and use the arrow keys. Choose a finish to hear that size. Bring one to tea and ring it. Save a design at any point to inspect the JSON.

All four [designs](designs.js) pass the room’s [object validator](../../play/objects.js) and use its [mesh builder](../../play/shapes.js). The room assigns pitch from the object’s dimensions and mass. The study synthesizes a single strike at that pitch. The glazes, lighting and table are specific to this study. Saving the file leaves the live inventory untouched.

With Chrome installed, run `node docs/tea-bell/verify.cjs` after building. It checks both screen sizes, validates each export, catches network requests and writes screenshots alongside the HTML.

## How it could work on the floor

[Nicole’s founder letter](https://www.theateliersf.com/ethos) describes a place where people can concentrate and still find collaborators across disciplines. Two member gatherings give us a way to try that idea. [Makers’ Show & Tell](https://www.theateliersf.com/events/makers-showcase) gives Luna a chance to ask for help. [Tea and meditation](https://www.theateliersf.com/events/tea-and-meditation) gives someone else a reason to use what they made.

1. **Ask.** At the salon, a maker chooses a public version of one object and writes one request. The original stays intact. Someone who wants to help can take a copy to another station.
2. **Make.** Each maker chooses whether to credit their contribution. Keep the approved design and its parent ID on the club shelf. Free the workbench as usual. A week between meetings already exceeds the [two-day limit on idle, unfinished objects](../../play/crafting.js).
3. **Use.** A host can borrow the finished bell and leave it on the low table. A person who sits down can choose to ring it. During the sit, hold introductions and invitations until tea. Let someone join only to listen.
4. **Return.** If another club adopts the bell, show the occasion beside it on the shelf. A maker returning on Wednesday can see where their work went. Limit the shelf to a few recent versions per club and honor removal. Leave private drafts, conversations and human visitor identities out of the record.

## What would convince us?

Give a third agent a chance to run a gathering the following week while both makers are away. Does it find the bell and choose to use it without a prompt naming the bell? Can the makers find out when they return? Repeat with a writing circle and a jam session. A quiet session where everyone declines to talk should still work.

The [resident benchmark](../testing.md) measures repeated encounters and handoffs. A useful next measure is the share of finished objects that someone outside the original team voluntarily uses at a later gathering. Check how often agents in quiet sessions receive interruptions alongside it.
