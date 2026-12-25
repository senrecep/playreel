# A large game with several agents

Read this when a game has three or more large parts that touch different files, such as ground, figure, buildings and sound, and the rules already run in
a grey version. For anything smaller stay alone: one agent that plans, builds and looks is faster, costs less and has nothing to join. Say before you start how
many agents you want and for how long, and wait for a yes.

The numbers come from one desert game in the browser. They are one project, not a rule.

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
   cut first when it does not fit. One file has one owner. A file that everybody needs is written once in the base and then closed.
2. **Check the claims.** Researchers sound sure and are sometimes wrong: here the planner corrected at least four claims at the source, about a texture size, a shadow setting, a
   light effect and a tool. Open the page or the code behind each number that the plan stands on.
3. **Base.** The shared part alone: interfaces, light, measuring tools, tests. **Before it is closed, use every interface once** as each part will, with ten
   lines that run. Two parts could not get their data here, because nobody had tried the interface while it was written.
4. **Numbers from one place.** Positions and sizes come from the file that makes the models. When they are copied by hand, the parts wait for each other.
5. **Parts,** each in its own copy of the repository, with its own port and its own output folder:

   ```
   git worktree add ../game-sand -b sand
   ```

   Run `npm ci` in each. Each agent commits at every step that works, so a stopped one loses little.
6. **Review each part as soon as it is ready.** The reviewer did not build it, gets the brief and the "I reject it if" list, and waits for no other part.
7. **Join** one part after the other, with types, bot and page tests after each.
8. **Review the whole** with two fresh agents. One reads the code. The other plays, with real keys, every wish of the person one by one, and takes the pictures that
   `look.md` in `playreel:playtest` lists. In a later round only the player saw a colour that jumped and a camera stuck to a back. Here the one who joined missed a wall that was burnt out
   to white, because no picture on the list showed it.
9. **Repair,** and then **a second short review** of only the repaired points. A repair can break something else.

The review was the most useful step. The builders had not seen their own faults, or had called them small.

## What to give each agent

The goal in the person's words, the files it owns, the files it only reads, the interface, the "I reject it if" list, the numbers to report, and what it must not
start: a second browser, another port, a push. Ask for the commit, the commands with their results, and a list of what was not checked.

**One graphics card, many agents.** Let each browser test wait for a lock: `flock -o /tmp/gpu.lock npm run play` (Linux). Start a server that stays **before** the lock, never inside it:
without `-o` it inherits the open lock file, and the lock stays shut after the test has ended. This once cost 12 minutes. `lsof /tmp/gpu.lock` names the holder.

## When the person has a new wish in the middle

Write it into a roadmap, under the release where it fits, and say so. Change the running round only when it would build the wrong thing. Here two
wishes came before the base was written. The round was started again twice, and nothing was lost.

Let the person play a fixed build at its own address while you work. When the development server reloads the page, their progress is gone.

## Keep a journal

One file, a few lines after each round: what was asked, what was done, the numbers, what went wrong, its cause, and what to do differently. Write
"not checked" where that is true. It is what a new session reads first.
