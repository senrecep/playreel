# A large game with several agents

Read this when a game has three or more large parts that touch different files, such as ground, figure, buildings and sound, and the rules already run in
a grey version. For anything smaller stay alone: one agent that plans, builds and looks is faster, costs less and has nothing to join. Say before you start how
many agents you want and for how long, and wait for a yes.

The numbers come from one game in the browser. They are one project, not a rule.

| Round | Agents | Time | Where the time went |
|---|---|---|---|
| Research and plan | 8 | 79 min | Too long. Collecting models could have run at the same time |
| First parts | 9 | 88 min | Four reviews, and all four said "repair" |
| Repairs, light, sand, dust | 9 | 2 h 41 min | Six finished parts waited for the slowest before any review began |
| Real models, joining, review, repair | 9 | 3 h 20 min | The review found nine serious faults after the join |

## What can run at the same time

| Together | One after the other |
|---|---|
| Research, and the search for models | The shared base before everything that uses it |
| Figure, buildings, sound, menus | Light before every colour: dust that was tuned in the old light looked like flames in the new one |
| Reviews of different parts | Speed measurements, one at a time on a graphics card. Two at once disturb each other |

## The order

1. **Plan.** One agent writes which part owns which files, the shared interfaces, a budget for frame time and download, the order of joining, and what is
   cut first when it does not fit. One file has one owner. New files are named in the plan too: two parts once wrote two different files with one name. A file that everybody needs is written once in the base and then closed.
2. **Check the claims.** Researchers sound sure and are sometimes wrong: here the planner corrected at least four claims at the source, about a texture size, a shadow setting, a
   light effect and a tool. Open the page or the code behind each number that the plan stands on. A sentence in four places is one source when they copied each other, and the result of a model is no measurement.
   Then ask what somebody with experience would look for and not find. Six researchers in a row had left out see-through layers, the memory of the card and the loss of the card.
   Then let somebody who did not write the plan try to refute it, against the running code and with measurements, and build each risky piece once in a copy that is thrown away. One plan for a new
   place read well, and its author had been to the top of it. The one who refuted it sent 150 imitated players through the real rules, and 1 arrived. The place was planned anew before a model was made.
3. **Base.** The shared part alone: interfaces, light, measuring tools, tests. **Before it is closed, use every interface once** as each part will, with ten
   lines that run. Two parts could not get their data here, because nobody had tried the interface while it was written.
   Plant a few known faults in every check the project makes for itself, and see it find them before anybody relies on it.
4. **Numbers from one place.** Positions and sizes come from the file that makes the models. When they are copied by hand, the parts wait for each other. Nothing is added by hand to a file that a tool writes:
   the next run loses it, or rolls its dice anew and moves everything. What is placed by hand gets a short list of its own, and the game reads both.
   Must two agents work on one place, such as its rules and its model? Fix the shared sizes and names before both start, and let a test compare the two sides.
5. **Parts,** each in its own copy of the repository, with its own port and its own output folder:

   ```
   git worktree add ../game-sand -b sand
   ```

   Run `npm ci` in each. Each agent commits at every step that works, so a stopped one loses little.
6. **Review each part as soon as it is ready.** The reviewer did not build it, gets the brief and the "I reject it if" list, and waits for no other part.
7. **Join** one part after the other, with types, bot and page tests after each. "When parts come together" below.
8. **Review the whole** with two fresh agents. One reads the code. The other plays, with real keys, every wish of the person one by one, and takes the pictures that
   `look.md` in `playreel:playtest` lists. In a later round only the player saw a colour that jumped and a camera stuck to a back. Here the one who joined missed a wall that was burnt out
   to white, because no picture on the list showed it.
9. **Repair,** and then **a second short review** of only the repaired points. A repair can break something else. The cause that a reviewer names is a guess: here it was wrong
   more often than right, and the fault was there all the same. Measure first. A rule that never ran and now does also makes every older number for the balance worthless.

The review was the most useful step. The builders had not seen their own faults, or had called them small.

## When parts come together

- **No conflict mark does not mean that it works.** Play every feature of every branch once in the joined game. After one join, with both branches fine alone, the new picture was drawn only in the old place, and git had said nothing.
- **Two branches can pass alone and fail together.** Do not tune until the one seed that failed passes. Take many more seeds: 24 in place of 5 showed here that the fault was older than both branches, and that the first repair made it worse.
- **Parts do not know each other's places.** A camp stood beside the shooting range, and a giant walked towards the train. Let a test measure all places against each other.
- **A generated file is not merged by hand.** Take either side, and run its tool once after the last branch is in.
- **An old test can lose its meaning.** "Has the first wave come?" was answered by people who now stood there from the start. Read what the bot did, not only that it passed.
- **One question, one function.** Where two branches ask the same thing with two filters, keep one.
- Entries of the journal get their number at the join. Two branches of one day had used the same.
- **Long lines** conflict although different words changed. Merge by word, then run types and tests. Tried with GNU `sed` on one line that both sides had changed in different places:

```bash
f=src/list.ts; t=$(mktemp -d)   # in the middle of a merge that stopped at this file
for n in 1 2 3; do git show :$n:$f | sed 's/$/\x01/; s/ /\n/g' > $t/$n; done   # one word a line
git merge-file -p $t/2 $t/1 $t/3 > $t/all; echo "$? conflicts left"
tr '\n' ' ' < $t/all | sed 's/\x01 \?/\n/g' > $f   # with 0 left. Else repair $t/all first
```

## What to give each agent

First of all: "look for the place where the game already does this". A round hole in the sand needed one new line, because a square one was there. Then the goal in the person's words, the files it owns, the files it only reads, the interface, the "I reject it if" list, the numbers to report, and what it must not
start: a second browser, another port, a push. Ask for the commit, the commands with their results, and a list of what was not checked.

**One graphics card, many agents.** Let each browser test wait for a lock: `flock -o /tmp/gpu.lock npm run play` (Linux). Start a server that stays **before** the lock, never inside it:
without `-o` it inherits the open lock file, and the lock stays shut after the test has ended. This once cost 12 minutes. `lsof /tmp/gpu.lock` names the holder. While the card is busy,
shapes can be judged without it: "Look without the card" in `blender.md` of `playreel:assets`.

## A new part behind a switch

A part that takes days grows in the released game, behind a switch in the address such as `?cave`. Then it is never far from the rest, and the person can try it on every device.

```ts
if (new URLSearchParams(location.search).has('cave')) (await import('./cave.ts')).open(world);
```

- **Without the switch nothing of it is loaded, not one file.** Test it: collect `page.on('request')` in a run without the switch and look for its files. A model once came down for everybody, because its name was not
  in the list. So decide by a rule, one folder or one beginning of the name, and not by a list of names.
- **What was made for the part must stay in it.** An effect for its narrow rooms also ran outside in the sun, until a reviewer saw it. Play the old places with the switch on and off, and compare the pictures.
- **Keep all switches in one list,** and let one word open the whole list. Parts that were only tried alone meet there for the first time.
- **Open it in the release build too,** in every test round. There a late file can wait for ever for the one that waits for it: "Separate files" in `ship.md` of `playreel:game`.
- **It opens for all when strangers find their way.** Open means: seen at the plain address. One part was called open while its button in the menu still asked for the switch, and every check had used the address with the switch. Opening is a change
  of its own, so run all old tests again with the part open: a new question at the start held the keys in five of them. "Can it be found, not only reached" in `levels.md` of `playreel:game` has the steps: a checklist, imitated players, pictures, people who do not know the place.
- **Before each release** measure the new build against the one online by turns (`photoreal.md` there), open saves of the online version (`story.md` there), and compare changed rules over the whole map (`levels.md`).

## When the work is cut off

A limit, a crash or a closed lid stopped one project four times. What helped, and what did harm:

- **Commit at every step that works,** and keep one note beside the journal: what runs, in which folder and branch, what is next, what is known to be broken. Write it before the stop, not after.
- **First close what the stopped agents left:** servers, browsers, tests that wait for a lock. Such a queue once held the graphics card for 50 minutes. Stop them by process id, never by name.
- **Waiting is dear.** An agent that waits for a test reads its whole history again at every step. Start long tests in the background, write their output to a file and read only its last lines.
- **Give work that is nearly done to a cheaper model,** with a short note: what is finished, what is left, how to prove it. It went on and cost less.

## When the person has a new wish in the middle

Write it into a roadmap, under the release where it fits, and say so. Beside each idea stands the result that would make you drop it, written before anybody tries it. Change the running round only when it would build the wrong thing. Here two
wishes came before the base was written. The round was started again twice, and nothing was lost.

Let the person play a fixed build at its own address while you work. When the development server reloads the page, their progress is gone.

## Keep a journal

One file, a few lines after each round: what was asked, what was done, the numbers, what went wrong, its cause, and what to do differently. Write
"not checked" where that is true. It is what a new session reads first.

## Keep a reference book

The journal goes by time. After a few weeks nobody finds in it how the doors work. So a game of this size also gets a book by feature, in `docs/`: a tree of the features, and for each one what it does, in which files, **why** it is as it
is, what was tried and dropped, and what another game can take over. Refer to code as `src/sim.ts#between`, by file and name, never by line. Whoever changes a feature changes its page in the same commit.

Without a test the book is wrong after the first busy week. This one, as `tests/docs.mjs`, finds files without a page, names that are gone and a missing version. It needs Node 22 and ran as written:

```js
import { existsSync, globSync, readFileSync } from 'node:fs';

const read = (file) => readFileSync(file, 'utf8'), pages = globSync('docs/*.md'), wrong = [], book = pages.map(read).join('\n');
for (const file of globSync('{src,tests}/**/*.{ts,mjs}')) if (!book.includes(`\`${file.replaceAll('\\', '/')}`)) wrong.push(`no page names ${file}`);
for (const page of pages) for (const [, file, name] of read(page).matchAll(/`((?:src|tests)\/[\w./-]+)(?:#([\w$]+))?`/g)) {
  if (!existsSync(file)) wrong.push(`${page}: ${file} is gone`);
  else if (name && !new RegExp(`\\b${name}\\b`).test(read(file))) wrong.push(`${page}: ${name} is not in ${file}`);
}
if (!book.includes(JSON.parse(read('package.json')).version)) wrong.push('no page names the version in package.json');
if (wrong.length) { console.error(wrong.join('\n')); process.exit(1); }
```

It cannot check a reason. It cannot check a promise either, so do in the game what the page says: one page said that the player is told when the card is lost, and he got a white page. Two readers found about 30 mistakes in one book that passed: mostly lists of "take these files along" that lacked one. Make such lists from the import lines with a script, not from memory.
