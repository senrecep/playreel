# From an idea to a plan

Read this when the person gives you a subject and not a design: "a video about the history of chess", "a game where developers fight AI
agents". The plan fits on one page. Show it and get a yes before you build.

## 1. One sentence

- **Game:** the player does *this* to get *that*, while *something* gets in the way. Three more lines, with your guess: "The player should feel *this*", "Not in this game: three things", and the question that the first version answers (section 7). Later wishes are measured against them.
- **Video:** after watching, the viewer knows or feels *this*.

If the sentence needs an "and also", cut the idea in half and keep the better part.

### The core loop

What the player does again and again. It carries the game, and no picture repairs a weak one. Write one line for each step before the first rule, with your guess:

| Step | Ask | A night with torches |
|---|---|---|
| Wish | What does he want now? | The dark door at the end of the hall |
| Action | What does he do for it, and what gets in the way? | Carries the fire there, while it burns down |
| Answer | What does he see and hear at once? | The flame ducks when he runs: "How strong each event is" in `feel.md` of `playreel:game` |
| Reward | What does he have now that he had not before? | The door burns open, and behind it are two ways |

- **The reward makes the next wish.** A number that only goes up does not.
- **Two rounds differ by a choice of the player,** and not only by chance.
- **Build it in grey first.** If nobody plays a second round without being asked, change the loop and not the picture.
- **Ask after a silent round:** "What did you want to do next?" No answer means that the reward leads nowhere. A bot shows that a loop can be won, and never that it is fun.

## 2. The first questions

Ask those that the request leaves open, in one message, and give your own guess with each:

- **What kind of game is it?** A calm trip, survival with needs, or a fight. Rules, sounds and creatures all follow from it. An answer
  that comes late means new rules, not a small change.
- **What does "no interface" cover?** It often means the picture while playing. Pause menu, settings, map, a list of keys and saved progress are wanted all the
  same. Ask for each by name.
- **Where does it run?** Which computer and screen, and who gets the link. For a game, with the budget below.
- **What is the bar?** One game, film or photo to be measured against. Open it before you plan, and go past its menu: one game loaded most of itself only
  after the start button. Take pictures and write down what makes the difference. In one project it was light, surfaces and the way
  the figure moved, not the number of triangles: the two games drew 0.5 and 1.7 million, the grey version 1.1 million.
  That a game is played much is no reason to copy a part of it: hours of play count tabs that were left open.

### The budget

Five numbers, agreed before the first line of a game, because each one decides how the first scene is laid out. Where nobody answers, take the right column and say so:

| Question | Default |
|---|---|
| What is the weakest machine that must play it? | A phone of a few years ago |
| How long may one picture take on it? | 11 ms. 60 pictures a second leave 16.7, and weaker moments must fit |
| How many draws in one picture? | 100 |
| How many triangles, those in shadow maps and mirrors too? | 200,000 |
| How large is the first download? | 5 MB |

The defaults are where to start. Nobody measured a phone here. The counted scenes of `playreel:game` that look like a film draw 2.6 to 21 million triangles, for a desktop with a good card: "like a film" and "on every phone" do not go together,
so settle that now. A web game writes the numbers into `src/budget.ts`, where a test holds them.

## 3. The form

For a game, find the verb in the subject and let it choose the form. When the kind is known, `genres.md` in `playreel:game` has two questions for each of 19:

| The subject is about | Try |
|---|---|
| Fighting off many enemies | Arena survival, tower defence. For the balance read `waves.md` in `playreel:game` |
| Aiming and shooting | First-person range or shooter. Read `first-person.md` in `playreel:game` |
| Outwitting one opponent | Turn-based duel, boss fight |
| Moving well: driving, climbing, riding | Time trial with a ghost of the best run |
| Building or organising | Small management game with one resource that runs short |
| Finding out, remembering | Point and click, hidden object, quiz with stakes |
| Being afraid, being hunted | Stealth with sound and light as the rules |

Take the joke or the idea of the subject into the rules, not only into the pictures. When agents that write code are the enemy, let
them copy themselves, or let a fixed bug come back as two.

For a video, choose how it moves forward:

| The subject is | Build it as |
|---|---|
| History, a biography | A journey: five to seven turning points, one map or timeline that comes back |
| How something works | A question, a wrong guess, the mechanism, the answer |
| A comparison | Same picture twice, one difference at a time |
| A product | The problem, the moment it is solved, the proof |
| A story | Someone wants something, it gets worse, they choose, it ends |

## 4. The facts

For any real subject write `facts.md` before the script: the claim, a source, a second source for every date, number and "first". Then:

- Use museums, encyclopedias, papers and official pages. Open the page: a search summary is not a source.
- Where sources disagree, say "around" or "probably", on the screen as well.
- A quotation needs the original text and its place in it. Leave out the famous ones that nobody can trace.
- Everything on the screen must be in `facts.md`.
- Real people who are alive: no invented words, no face made by a generator.

## 5. The look

Choose the look by what you can fill it with. A plain look carried through is better than a rich one with gaps.

| Look | Works with |
|---|---|
| Flat shapes and type | Any subject. Nothing to download |
| Archive: old pictures, maps, paper | History, science, biography. Pictures from museums and Wikimedia Commons |
| Low poly 3D | Games with people and places. Ready-made characters share one style |
| Film-like 3D | One place, few people, strong light. A game: `cinematic.md` in `playreel:game`, and `photoreal.md` there when it should come close to a photograph. A video: `blender-film.md` in `playreel:video` |
| Pixel art | Small 2D games. Ready-made sheets with animation |

### The shot brief

For a film, a trailer, or the one picture that a game has to live up to. Answer all eight before you build, and tell the person which answers are your guess:

| Question | An answer that helps | One that does not |
|---|---|---|
| What is it about, and how large is that in reality? | "A lighthouse of 40 m on a bare rock" | "A beautiful coast" |
| What happens between start and end? | "The fog lifts and the lamp goes on" | "We see the lighthouse" |
| Where does the viewer stand, and why does the view move? | "At eye height with a 35 mm lens. It walks closer when the lamp goes on" | "The camera flies around" |
| What gives the light? | "The sun, 8 degrees high behind the tower. The side towards us is in shade" | "Dramatic light" |
| What is worn or dirty? | "Rust runs down from the rivets, salt lies in the corners" | "Realistic materials" |
| What is heard, and at which second? | "Wind all the time, the door creaks at 3.5" | "Moody music" |
| Which picture is the cover, and which one stays at the end? | "Second 0, with the tower already in view. The burning lamp stands for 2 seconds" | "It fades in and out" |
| How would you see that it failed? | "A foot slides. The tower cannot be made out on a phone. More than the sun is pure white" | "It should look good" |

Add size, length, frames per second, and the part of the picture that text will cover.

## 6. The cast and the parts

List everything that will be seen or heard, the biggest on the screen first:

| Part | Seen for how long | Ready-made from | If that fails |
|---|---|---|---|
| Player character | Always | A rigged character with animations | Another character of the same pack |
| Enemy, three kinds | Always | The same pack, other colours and props | One body, three sizes |
| Desk, screen, chair | Often | A furniture pack | Boxes from a Blender script |

- People, animals and anything else that must move like a living thing: use ready-made ones. Read `references/characters.md` in `playreel:assets`.
- Things with a simple shape: make them, so that they fit.
- Take all characters from one maker. The eye forgives a simple style and not a mixed one.
- Find the three most important parts before you write the script. They decide what you can show.

## 7. The order

Start with the part you are least sure of: the character that has to walk, the rule that has to be fun, the picture you may not find. Write it as a question first,
such as "is turning at full speed fun without enemies?", and when you stop. A good sign: the person plays another round without being asked. So show a hint only the first time:
with a hint each time the second try is no wish of his own. Then build
one finished minute or one finished level, show it, and then make the rest like it.

**Never show a grey version alone.** Boxes without surfaces are the right first step, and people take them for the result. Put a target picture next to it:
a painted frame, a photo with the right light, or one corner that is finished. Say in one line which question it answers.

## 8. A request that cannot be misread

Write these five things into the brief. They also belong into every task that you give to a subagent, and they are what to suggest when the person asks how
to write a better request.

- **"I reject it if …"** Three to six things that can be seen: "sand that glows like embers", "a stone that floats", "a foot that slides". They say more than
  "photorealistic, high quality".
- **Techniques by name.** Not "make it realistic" but "a normal map on the wall, joints 2 cm deep". All words: `words.md` in `playreel:game`. A request to copy: `techniques.md` there.
- **Numbers to report.** Frame time and on which machine, size of the download, length, how many tests ran. With the target next to each.
- **Stops.** Where you wait for a yes: after the brief, after the grey version, before a download over 1 GB, before anything is published.
- **"List what you faked."** The last message names what is painted on, left out, or was not looked at. Without the question nobody mentions it.
