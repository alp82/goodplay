# The look: a wall of covers

The better a game's score, the bigger its cover. Cover art is the color of every page, and the interface around it stays dark and quiet.

**Read [liked.md](liked.md) first.** It says what people like here and what was dropped. This page has the details of what is built, so read only the part that you change.

## Nothing needs explaining

**A page never explains how it works.** A sentence such as "Press a word when it's wrong" or "The bigger the cover, the more it's you" is a sign that the page has to change. Taking the sentence away is not enough, because then the thing is just unexplained.

- **What may stand there:** something about a game ("Melancholy, like Silent Hill 2"), the name of a thing ("Your games"), and what a button does ("Show all games").
- **Instead of a sentence:** a sign that everybody knows and that means the same everywhere, such as a heart that a press fills or empties. The thing itself, such as the covers somebody loved in place of a description of them. Or one meaning for one look: a big cover means a high score everywhere.
- **How to find out:** give pictures of the page to somebody who has never seen it, or to a fresh agent, without a word about it. Ask what each thing means, what can be pressed and what happens then. Change what they get wrong, and ask somebody else.

**One thing has one name.** The page is "For you", and its wall is "Games for you", with the mark as its sign: at the start, on the wall itself, and on the pill that leads there. What somebody loved is "You loved", with a pink heart, wherever those games lie together. "For me" beside "For you" looked like something else.

One sentence that doesn't follow this is left: the note in the filter for scores.

## How big a cover is

[`app/wall/cover-size.ts`](../app/wall/cover-size.ts) has the rule: a cover grows at 80, 85 and 90 points.

The steps come from the real catalog. On 26 December 2026 it had 350,219 games, 8,508 of them with a combined score. Of those, 922 reached 80, 159 reached 85 and 19 reached 90. The highest was 94. When these numbers change a lot, look at the steps again.

- **Only critics or only players:** one step smaller, because half of the score is missing. Eight such games reached 90, alongside 19 with both sides.
- **No score, or fewer than 80 points:** the smallest size. An unknown game must not look better than a known one.
- **Nothing on the page reaches a step:** all covers are equally big and hang in even rows, larger than small covers in a mix.

No page puts this rule into words.

### Critics, both or players

Above every wall someone can pick whose scores count. It is both until they do. The choice is in the address as `side`, and `withSide` keeps it in every link to another list or game.

- **Covers for players grow at 80, 86 and 92.** Of 40,385 games with a player score, 207 reached 86, 40 reached 90 and 14 reached 92. The 14,350 games with a critic score follow the same steps as combined scores. In both groups about 11% reached 80. At 85 the shares were 1.8% for critics and 1.9% for both. The steps for players used to be 82, 88 and 94, before Steam's votes were pulled harder to the average. With the old steps, 56 of the critics' walls and 58 of the players' had a few big covers among small ones, on 61 real lists.
- **A game that this side hasn't scored** hangs with the smallest cover and says so: "No critics yet", or "Too few critics" when there were some. In "highest score first" it comes last. It never disappears, because picking a side isn't a filter.
- **Nobody is punished for half a score** once one side was picked. That side is the whole question then.
- **"Highest score first" and "At least … points" follow the side** too. Otherwise the biggest covers wouldn't come first. All other orders stay as they are, so covers grow and shrink where they hang and the browser needs no answer from the server. The start page keeps its games for every side as well, or a side would swap in games hardly anyone knows.
- **A side that stands alone fills the whole ring.** Half a ring beside "Players 85" looked like 50 of 100. With both sides there, each has its half. When the side that was picked has no score, the ring stays empty.
- **A cover changes only when its score crosses a step.** The wall for one side has as many columns as the one for both (`layoutLike`), and opens with the same game unless that side thinks far less of it (`biggestFirst`). Before that, covers of the same size got narrower, and a phone swapped its first cover for one point. Of 47 walls, 43 stay without a gap that way. One with more than a single gap may choose its own columns.

## The first screen of a game

From 1200 px across, the cover and my opinion stand together on the left. The title, shops, score and ways to play have the right side to themselves. The space in between lets the artwork show. A third column made it hard to see what to read first.

- The cover takes its size from both the width and the height of the window and stops at 474 px. The start of Gameplay fits below it even at 1440 × 900. On a tall screen a wider poster would leave most of the other column empty.
- The outer edges are the same from the header down to the critics, videos and lists. The Gameplay heading starts under the cover, its first area under the game’s name. [The wide layout](../app/game.css) sets these edges once.
- A square, tall or landscape cover opens out inside its frame on the way from a wall. It stays whole once it lands. Similar games keep their places and fetch their covers as they approach the screen.

## The scene behind a game's page

A game's page stands in front of its own wide picture. [`core/igdb/scene.ts`](../core/igdb/scene.ts) picks it: key art without a logo, then a banner of Steam's library, then one of several artworks, then a screenshot. It explains why, with numbers from looking at 180 pictures. On 23 December 2026, 203,977 of the 355,991 listed games had one: 4,072 of the 4,800 with a combined score, and 1,686 of the 2,000 most popular.

- **The picture is bright where nothing stands on it**: above and around the cover. Below the words lies a shade that was measured on a white picture, so that text has at least 4.5 to 1 there, and more on every other one. Measure again when you change the shade or move words.
- **Without a picture** the cover gives the page its glow. On smaller screens it is larger, too. That is a page of its own and not a hole where something is missing.
- **There are widths of 1280, 1920 and 3840 pixels**, as IGDB makes them. `sources` offers only those that the picture really has.

## The way back from a game

The game's own cover leads back to where somebody found it. Above it stand a small arrow and the name of that place, in the words that the place uses itself: an open word, "Top games", what was searched for, another game. [`way.tsx`](../app/back/way.tsx) puts it on the page.

- **At rest there is almost nothing.** Of the covers that hang beside this one there, only dark slivers are seen next to it. Under a hand, or with the keyboard on the cover, they light up behind the words, from the cover outwards and after a short pause ([`row.tsx`](../app/back/row.tsx)). Nothing moves or makes room for them. A row that was always bright was too noisy, and so was a cut-out with an edge.
- **Words stay as readable as without it.** Where they stand each lit cover hangs on a dark one, which takes as much light from the page's own picture as the lit one brings ([`veil.ts`](../app/back/veil.ts)). Measured with white covers and a white picture, no word loses anything. The arrow and its name have a soft shade of their own, and reach 5 to 1 even there.
- **The page before waits below the game's page, asleep** ([`pages.tsx`](../app/back/pages.tsx)). So the way back is there at once, at the same spot, without asking the server. Asleep it draws nothing and hears no key; only a wall of the planet turns and brings its covers, unpainted. Only one page waits, and none on a device with up to 2 GB of memory. What two pages take comes once the browser has time ([`two.ts`](../app/back/two.ts)). Until then one page simply takes the place of the other.
- **The way there and back is one zoom around the cover** ([`flight.ts`](../app/back/flight.ts)). Everything around it comes along, so one sees where one goes. A press on the way counts, and turns it round where it is. The header stays above both pages. On wide screens its two ends follow the edges as the cover flies. From a list that is gone by then, such as the one below "Find a game", nothing flies, and the way back names the page that somebody was on.
- **Before the wall of the planet of words the wall comes to the cover, and not the page to the wall** ([`lands.ts`](../app/back/lands.ts), [`landing.ts`](../app/word-planet/landing.ts)). While the game's page is there, the wall below it turns until the cover hangs right below the place where the page has it, on a phone beside it. On the way back the words of the page leave first. The row that was seen beside the cover then settles as one piece, and the other rows grow around it, ring by ring: a ripple. The ground, the word, the die and the arrows come last, from a little lower. Into a game it is the same way backwards.
  - **The row stays calm.** All of it sets out at once and stops once. When each cover beside the first one set out a little later, the row bent like a wave, and that was seen as a second swing. Only its light spreads outwards.
  - **On a wall that goes round the nearest copy of the game comes.** The gap and its line lie in the row as they were seen, and the wheel turns the short way ([`turn-to.ts`](../app/word-planet/turn-to.ts)). A wall with so few games that it lies still doesn't turn, and the row flies to where it hangs.
  - **Nothing waits for the way to end.** Each cover has a spring of its own and goes from where it is to where it belongs ([`ripple.ts`](../app/word-planet/ripple.ts)). So turning round, pressing another cover and rolling the wall count at once.
  - With less movement the pages only fade into each other, and the wall has turned by then. After a reload and with the whole planet in sight there is no wall to land on, and the zoom does it. Whoever came with the keys finds the wall as it was, because keys mean what hangs in the middle.
- **No picture waits for both pages.** The parts of a game's page below its head carry `data-later`, and one of them comes with each picture. [`moving.ts`](../app/back/moving.ts) asks the browser for all sizes before it changes anything, because each question after a change costs a whole look at both pages. Before that, one picture took 80 to 120 ms, and that was seen as a jerk.
- **The page that waits keeps its styles** ([`styles.tsx`](../app/back/styles.tsx)). The router takes the styles of a page away with it, and the planet or the wall would fly back bare. So each rule in the styles of a page has to belong to a name of that page.
- **Where somebody came from is kept in the history of their tab** and nowhere else. So the name is right after a reload, and no server hears of it. Whoever opens a game from outside or in a new tab came from nowhere: they get the planet's sign and the region where the game hangs, and a game without a place says "All games".
- **What a veil hides is never beside another game.**
- **Escape goes back, too**, after it has closed what is open. Whoever has scrolled past the cover gets the same way as a round arrow in the lower corner.
- **A finger is never above anything**, so on a phone the row stays dark, and the arrow says it all. Arrow and name stand above the small cover, and the signs beside it. A large cover in the middle with the signs below it pushed the game's name to the lower edge of a small phone.

## How to play it

Below the score stands a row of signs, each with a word: with whom one plays, in which language, and from what age ([`how-to-play.tsx`](../app/components/how-to-play.tsx)). It answers "can we play this tonight?" before anybody reads the rest.

- **It is built like the areas above the score:** a small sign beside its name, and the rest below both, from the same edge. With signs of its own size, in the middle of their lines, the head fell apart into three stacks. On a phone both have the same two columns. Color stays with the areas, because their words can be pressed.
- **What critics and players make of each other stands between the score and this row**, because it is about the score.
- **A sign only for what is so.** Nobody wants to read a table of yes and no, and IGDB's "no" mostly means that nobody filled it in.
- **The number belongs to the place:** "2 on one screen, up to 4 online", and "2 on one screen or online" where it is the same.
- **One language, the reader's own**, as their browser names it. Voices in another one are named only to those who don't get their own. The rest is a link away, among the facts.
- **"No German known"** and never "Not in German", because of 43 well-known games like that about four have it. Where IGDB names one or two languages only, its list is unfinished, and the sign names what is known: "In English".
- **One age rating**, with the sign that stands on the box. The reader's region decides, then what most games have.

## The header

Three places and the person ([`root.tsx`](../app/root.tsx)): "By feel", "All games" and "Top games" stand together, and "For you" with a small heart stands apart from them, beside a flag for the language and a round button with a person.

- **Each place is a word with a sign beside it**: a finger that touches for "By feel", four covers for "All games", the steps of a podium for "Top games". The word is what one reads, and the sign what one finds again. A cup would have meant awards. **Dropped:** small planets as signs, which nobody understood without the word.
- **The signs in the header and in the line are drawn by the styles** (`--sign` in [`line.css`](../app/line.css), `--feel-sign` in [`app.css`](../app/app.css)). So no page brings a script for them, they have the color of their word, and nobody hears them read. They look like those of [`<Icon>`](../app/components/icons.tsx): the same frame of 24, the same line, round ends. "Feel" is the same sign in both.
- **"By feel" shines on everything that belongs to it**: the start page, a word, a search and the guessing game. A game's page belongs to neither.
- **A person as an outline is signed out, and a filled one in the two colors of the score is signed in.** Without a word it has to be seen at a glance. Its menu opens My lists even before a first rating, and leads to sign-in or the account. The full footer links to My lists too.
- **The language of the page stands there as its flag**, a small plain rectangle, and a press shows all of them, each with its flag and by its own name ([`languages.tsx`](../app/components/languages.tsx)). It leads to the same page with the same choices, and works without scripts. Whoever lands in the wrong language looks at the top. **Dropped:** "EN" and "DE" on a disc, because a flag is simpler. "Deutsch / English" at the end of every page, because nobody scrolls that far in a language they can't read, and an offer in German that came once above the header, because the first page comes in the right language now ([a text](recipes/language.md#which-language-a-visitor-gets)).
- **It is the only way between the planets and Top games.** A pile of covers in the line of each planet led there with everything that was chosen, the covers flew along, and a colored ball led back. A place in the header is found at once, and the line is calmer without them.
- **The same controls keep their places relative to the edges.** On wide game pages the edges follow the two columns. The name follows the left edge. Search and navigation follow the right. `journeys/header` goes through all pages and compares.
- **The header reaches as far as the line on a planet.** The page takes its width and left edge from `--reach` and `--begin` in `app.css`. Only [a wide game page](#the-first-screen-of-a-game) sets its own values. Texts stay as narrow as they read well. Its type grows a little from 1300 pixels on.
- **All of that counts from the window, `100vw`, and not from the page, `100%`.** A bar for scrolling takes 15 pixels from the page, and planets have none. So a new part of a page uses `--begin`, never `margin: auto`.
- **The field in it leads to one game, and the line on a planet narrows what one sees.** Both are on the planets and in Top games. "Find a game" with a magnifier stands above, and words for a view with a sign for sorting out stand below, so nobody takes one for the other. "/" goes to the field in the header, on every page.
- **Up to 1,152 pixels the field is its magnifier.** A press opens it over the whole row, and the cross, Escape or a press elsewhere closes it. Nothing moves, because the field lies unseen in the sign and only covers the row.
- **On a phone the sign stands above a small word**, also for "For you", and all of it is one row. Each place is at least a finger wide and high. The words are as large as the row allows, 11 to 12.5 pixels, and set narrower there, in German more than in English. Up to 350 pixels "All games" takes a second line, and the signs still stand in one row.
- **Up to 960 pixels the mark stands for the name, and up to 404 it is gone**, because "By feel" leads to the same place. **Dropped:** all of them, which left 11 pixels for the words at 360, and a mark in place of "By feel", which has to be known.
- **The name and both places show the first view of their planet**, also for whoever is on it already: all of it, nothing open and nothing typed ([`anew.ts`](../app/components/anew.ts)). Only "back" and a reload lead to where somebody was ([`comes-back.ts`](../app/planet/comes-back.ts)).

## The start page

`/` is [the planet of words](#the-planet-of-words), and nothing else. Whoever goes to its empty field is asked "What do you feel like playing?", with twelve ideas and the guessing game ([`begin.tsx`](../app/components/feel/begin.tsx)). As soon as somebody asks for something, the answer takes its place ([`feel.tsx`](../app/routes/feel.tsx)).

- **It is one page with everything below `/feel`.** The same planet goes on between `/`, a word and a search, forwards and back, also while it moves. Bare `/feel` leads to `/`.
- **The question, the line and a list of games are in the server's page**, and nothing moves when the planet comes. With one, the browser never builds the list and never loads its covers. Without WebGL or without scripts it is the page: popular games, high scores, what is just out, and every word as a link ([`on-ground.tsx`](../app/planet/on-ground.tsx)).
- **A word that somebody takes stands in the line at once**, while its games are still on their way. Ctrl+Z and "back" lead to the start page again, and whoever types goes on in the field.
- **A word that doesn't come leaves the planet alone.** The page asks again by itself, a little later each time, and never becomes an error page because of it ([`quietly.ts`](../app/word-planet/quietly.ts)).
- **"Pick one for me", the sides and the orders are in [Top games](#top-games)**, one press away in the header. The filters that the search by feel has are here too: with whom, on what, and from which years. They change the planet itself: the towers keep only games that are left, and each word says how many it has.
- **Somebody's own games are on [For you](#games-for-you)** and not here. A row of six stood below the planet, where nobody scrolls any more.

## The planet

"All games" is a planet of covers. Every game with a fingerprint hangs beside those that feel like it, the best have large covers, and names stand over what lies together. It has all of the window. [`stage.tsx`](../app/planet/stage.tsx) puts it on the page, [`pilot.ts`](../app/planet/pilot.ts) flies and [`globe.ts`](../app/planet/globe.ts) draws.

- **It opens with all of it in sight**, between the header and the line in every window, and as large as it fits ([`motion.ts`](../app/planet/motion.ts)). It opened so near that its edge was cut off, and nobody saw that it is a ball. Nobody goes further away than that.
- **The planet is the one clear first thing.** It turns until somebody touches it. Wheel, two fingers, plus and minus lead closer, and a press on a small cover, too. A press on a large one opens the game.
- **Nothing lies below either planet.** A list of the same games looked up from there until December 2026, and it got in the way more often than it was useful: every wheel turned outwards led into it. What it could do is in [Top games](#top-games) now, and every old address leads there for good (`movedToCharts` in [`address.ts`](../app/charts/address.ts)).
- **The number of games that are left stands at the end of the line**, quietly, because nobody can press it ([`count.tsx`](../app/components/line/count.tsx)). It stands above its noun, so that the field gets the room.
- **Up to 1,000 px the line has two rows**, as on a phone: the field and the number above, what can be chosen below. In one row a few chosen filters pushed the end of the line out of the window. Above that they glide where they don't fit.
- **The links of the footer are one small row** below the line ([`credits.tsx`](../app/components/credits.tsx)). IGDB is a link there, and so are all others. We owe these credits, so a planet goes dark behind the line before it reaches them, and the line throws its shadow below them. The names of the wheels ran through them until December 2026. After them come the signs of our two links, and "GoodWatch" beside its own. Six names and two signs that a thumb can hit need 452 pixels, so on a narrower phone only the names we owe are there, and the end of every other page has both links.
- **What somebody asks for becomes a planet of its own.** The covers that were found leave their neighbours and gather on a smaller one, and all others go. Up to 40 hang side by side in front of us, the best in the middle ([`crowd.ts`](../app/planet/crowd.ts)). Dimming the others was tried first: a hundred games among 20,000 were still hard to see. When a turn leaves none of those covers in sight, the planet turns back to them once the hand lets go.
- **A computer is a filter of the planet like the others.** The games for it gather on the smaller planet, in the order of Top games. They are most of all games, so the best wouldn't be seen among them: the first 400 hang together in front, and all others keep their neighbours behind them. It is let go of in the line, alone or with everything else.
- **Everybody sets off from where they are.** So a wish can change while the covers still fly to the last one, and no hand has to wait for them.
- **Top games and the planet have the same answer**, from one question to the server. The number in the line has the games without a place too. When nothing else was found, they stand in front of the planet, up to five. When somebody typed the name of one of them, and others were found that do have a place, it stands beside the planet with its cover: most games have no place, and whoever types a name wants that game ([`unplaced.tsx`](../app/components/unplaced.tsx)).
- **Only one game in seventeen has a fingerprint, and all others are in Top games.** The server still sends the first page of the list with the planet. Search engines and browsers without WebGL get the list. On either planet Tab reaches “Show as a list” and the same place leads back. The name, year and score of the cover selected by the keys are announced together once the wall rests.
- **A piece of the planet stands on the game's page** ([`piece.tsx`](../app/planet/piece.tsx)): the game among its neighbours, with the name of its region. On a phone it stands right below the score. A press flies from its cover to its place, and whoever came from there finds the planet as they left it. The [arrow above the cover](#the-way-back-from-a-game) names the same region then. The piece is drawn with styles alone, so the page doesn't bring the planet along. A game without a place has none.
- **Going back leads to the same spot**, and the cover flies back to where it hung.
- **It opens in plain colors** after half a megabyte, and the covers come by what is in sight. Nobody waits for all of them.
- **The two holes at its poles are where new games go.** Hands don't turn it that far, and a flight does.

**A small planet has small names**, and none of them reaches over its edge ([`labels.ts`](../app/planet/labels.ts)).

**Names of regions** come from [`names.ts`](../core/planet/names.ts), and what a game there has more of than others chooses one. A trait without a name in that file is never written on the planet.

## The line on the planet

One line of dark glass lies on the lower edge of the window, on both planets and in Top games. It takes words, and behind them stand eight choices, each with a sign beside its word: computer, feel, kind, platform, year, with whom, age and score ([`line.tsx`](../app/components/line/line.tsx)). Its words narrow what one sees, and a title works there too. [The header](#the-header) has the field that leads to one game.

- **Words mean something.** "Horror on the Switch", "games like Zelda" and "cozy" are read as on `/feel`, and beside that they are looked for in names. How that goes stands in [feel.md](feel.md#words-on-all-games).
- **"Age" asks how old the youngest one is**, and a choice is a whole answer: "For 6-year-olds". A game whose age nobody knows isn't shown then, because a filter for children never guesses. Nothing says so on the page. When nothing is found, the age is the one thing that the line never lets go of by itself.
- **What is chosen is pink, sign and word, whichever it is.** A line below a word says that its panel is open.
- **The panel of the computer has four presets and "My computer" below them**, always in that order, and the three parts in one place below all five. A changed part moves the mark: to a preset when all three parts are its own, otherwise to "My computer". Nothing else moves, and the field keeps the focus. Own parts are kept while a preset is chosen or the filter is off, and come back with a press on "My computer". Only "Forget computer" forgets them. Which one it is, and its name, says [`parts.ts`](../app/computer/parts.ts) for the panel and the line on every page.
- **The field always has room for its example.** Beside three long choices only "Cozy, dr…" was left of it. Now a chosen name gives way before the field does, and ends with "…". Its button still says all of it, and so does its panel. Years are never cut, because half of them are other years. What still has no room glides, and fades where it goes on.
- **A choice moves its neighbors as little as possible.** The cross that lets go of everything has its place before it comes, and the number of games is as wide with few as with many. So what stands behind a choice stays, and what stands before it glides aside in 0.2 seconds ([`glide.ts`](../app/components/line/glide.ts)).
- **The rest of a word stands behind it in grey, and stays there.** Tab and the right arrow take it, and on a phone a press on it. A rest that went away after half a second looked like a fault. It answers each letter, because the words for it are in the browser already ([`complete.ts`](../core/find/complete.ts)).
- **The planet waits until the hand rests**, and then shows what the word and its rest say together. How long that is depends on how quickly somebody types: 0.45 to 0.7 seconds. With 0.5 for everybody a third of all people got a half answer in the middle of a word, and with 0.7 the quick ones waited for nothing.
- **Tab and Enter search at once.** Enter takes the rest along when there is only half a word. "Port" is a word, so there Enter means "port", although "portal" stands there.
- **What the words say lights up among the choices.** "On the Switch" shows as "Nintendo Switch", with a cross that takes it out of the text.
- **Pointing at a choice shows on the planet what it would leave**, after 0.2 seconds, so that nothing jumps when somebody only passes. The planet moves aside for an open panel, because it would hide the answer otherwise.
- **When nothing is all of it, the games hang there that lack one thing**, and the number in the line says which: "307 without “ps5”". That choice is marked, and a press on its cross lets go of it.
- **The glass is painted.** `backdrop-filter` above WebGL cost Firefox pictures. A dark ground at 94% and more, a light edge and a shadow look the same, and white words have a contrast of 14:1 even over plain white.
- **No straight edge may run across the planet.** Some computers with Chromium cut it off above the line. `journeys/planet-cut` looks for that.
- **It grows with the window**, what is typed from 22 to 34 pixels and the choices from 17 to 22, and its panels grow along.
- **Without scripts it is a form** with the lists of the browser.

## Top games

`/top-games` answers "What is the best …?" for whatever somebody chooses ([`charts.tsx`](../app/routes/charts.tsx)). The title says the question as one sentence: "The best cozy games to build things in". Below it stand the years, then the first five games, each larger than the next, and then all others as a wall that goes on for as long as somebody reads.

- **Only games with a complete score have a place.** "Best" says that one is better than another, and a game with one half of a score can't take part. Those stand behind the last page, under "Without a complete score", without a number.
- **The number of a place is not the `rank` of the catalog.** It counts from the top of this very list.
- **Each year shows its best game**, of what was chosen. A press keeps to that year, and "All time" leads back. The strip begins in 1970, because before that hardly anything has votes.
- **Three orders and the alphabet**: best, most popular, newest. Only in the first two somebody has won, so only there are places.
- **A game that somebody has played lights up**, in their pink and quietly: a thin line and a glow around the cover, and around the year that it won. An opinion says so, and so does any state but "Want to play" (`isPlayed` in [`verdicts.ts`](../core/taste/verdicts.ts)). At rest nothing here asks for an opinion, because one looks something up.
- **Covers that stay travel to their new places**, and those that leave fade first, so that a change never looks like another page ([`rehang.ts`](../app/charts/rehang.ts)).
- **With a computer the whole page is about games for one**: the list, the years, the picture behind the top, the number beside the title and "Pick one for me". What runs well comes first, in the list and in each year. A game that is out for consoles only is gone, until somebody asks for its platform. Nothing on the page says so.
- **All of that changes at once**, when the answer is there. Until then what hung before stays. The server can't know that a browser has a computer, so its page is for none: whoever comes back with one sees the title and an empty place of the same size, and never the games for none ([`early.tsx`](../app/computer/early.tsx)).
- **Search engines know one address for each list:** Top games for a genre, a theme, a platform or a wish for company, and [the planet of words](#the-planet-of-words) for a word. The same list on "All games" names the one in Top games.

### Choosing by how it feels

"Feel" is the first choice in the line, on All games and in Top games. Its panel has all 1,537 words of [the planet of words](#the-planet-of-words), in the same order and with the same names ([`words-panel.tsx`](../app/components/line/words-panel.tsx)).

- **First the seven areas, each with its groups below it, in columns.** On a wide screen Action, Story and World each have two columns across the top. Mood, Brains, Building and For when each have one below. Not one word is there yet. All words at once were overwhelming, and these are 61 names.
- **A press on a group opens its words**, and the groups of its area stay beside them. The other areas step back to their names above, on a phone to their signs, so any of them is one press away.
- **A word is there as long as it leaves games, and says how many.** The numbers follow whatever else is chosen, so nobody runs into nothing.
- **The panel stays open**, because people choose several. Everything behind it follows at once: title, years, covers, number and address. Up to six words go together.
- **What is chosen always stands in the same place**, in the last row of the panel, with how many games have all of it. A press takes a word away there, and so does one on the word in the list, on the cross in the line and on the word in the title.
- **A word is a word, and no box.** What is chosen shines in the color of its area with a line below, as on a game's page.
- **Drawn and not taken:** a strip through the words like the wheel of the planet, which showed eleven of 1,537 at a time, and a wheel of areas around a middle, which was pretty and slow.

## Finding a game by its name

On every page the field in the header shows five games while somebody types, each with its cover, year and score ([`games-named.tsx`](../app/components/games-named.tsx)). "Is it any good?" is answered there, without a page.

- **It is the same list as on `/feel` and `/for-you`** ([`found.css`](../app/found.css)): the arrow keys go through it, and Escape closes it.
- **Enter goes to the first of them**, and the last line of the list to all games of that name on [the planet](#the-planet). Without an answer from the server, without scripts, and when the list doesn't come, Enter does that too. An Enter waits for the list. Typing on, clicking or pressing Escape cancels it, even while the list first loads.
- **The list lies above a planet**, which hears nothing of what the pointer does there.
- **It costs a page nothing.** The list loads when a hand nears the field or somebody goes there. When the server is busy, it stays away and Enter still works.

## Finding a game by whom one plays with

[The line](#the-line-on-the-planet) on "All games" has "With whom". It has ten wishes, from "Alone" to "Team of four online" ([`PLAY_MENU`](../core/catalog/query.ts)).

- **Not more, because each of these leaves enough and says something else.** On 26 December 2026 the default lists had 244,538 games for one, 10,769 for two and 2,507 for four on one screen, 14,044 for two and 10,784 for four online, and 5,307 with many others. A choice for three on one screen would add 130 games to the list for four. Someone who asks for six in a sentence gets 351.
- **"Team of two" names only games that are sure to have one.** IGDB has to say that a team plays right there, and for four that it has so many. On 27 December 2026 that left 3,871 games for a team of two and 1,170 for one of four on one screen, and 7,238 and 3,965 online. For 1,268 more it only says "co-operative" and "split screen", which is wrong for one in six, so they are perhaps for a team. For half of all games only the genre tells a team from opponents, and that never counts. A game's own page has it.
- **"Team" comes first in the name.** The line cuts a long name at its end, and "Four on one screen, as a team" would lose what it is about.
- **The start page doesn't ask with whom.** It appears there once an address or a sentence has said it, and goes with its cross. Everywhere else it stands in the line.
- **What nobody knows is a list of its own.** IGDB says of 34,366 more games that others can join, and names no place. Where it names one, the other is taken as a no: Rust is online, and isn't perhaps for one screen. So the line below the title of [Top games](#top-games) goes on: "2,507 games and 10,000+ perhaps". That is a link, and "2,507 for sure" leads back. Mixed into one list they would be most of it, and left out without a word the list would look complete.
- **A platform with no multiplayer record inherits the game’s modes.** A record that names a different mode leaves the requested one under “perhaps” unless a stated maximum rules it out. For two on one screen on Switch the rebuild kept 1,317 of 1,319 games, moved one to “perhaps” and ruled out one.
- **The search by feel and "For you" have the same wishes in a pill, without the second list.** Both already say "maybe" about something else: how a game feels, and whether it is for somebody. So their walls hang only games for sure. A sentence in the search by feel sets it too, see [feel.md](feel.md).

## Awards

Below the score stand at most six awards: what for in bold, then who gave it and when. Those for the whole game come first, such as "Game of the Year". The others are counted, and the credit leads to all of them.

- **Only givers that a player may have heard of**, and only awards for finished games. The list is [`award-list.ts`](../core/wikidata/award-list.ts). When a giver invents a new one, add its item from Wikidata there.
- **Say it as a reader would:** "Best Role-Playing Game" and not "Outstanding Achievement in Role Playing".

## Critics one by one

Below the sources a game's page names every magazine whose score we know, each with its own words for it: "B+" and "7.5–8.5/10" say more than the number we make of them. A range means that several people or versions got a score.

- **Reviews that can be read come first**, and their whole cell is the link. The others stay, because a paper magazine of 1993 is a critic too.
- **Twelve are there at once.** They fill three rows on a desk and six on a phone. The others open below them.

## How the covers fit together

[`app/wall/layout.ts`](../app/wall/layout.ts) works out three walls, for a phone, a tablet and a computer, and CSS picks one by the wall's own width. The server and the browser get the same result from the same sizes, so nothing jumps when the page wakes up.

- **On a computer and a tablet** it tries some hundred arrangements and keeps the one with the fewest gaps that stays closest to the order of the list. This takes 7 ms for a page, or up to 30 when few arrangements fit, and results are remembered.
- **On a phone** covers go into bands that fill the width: one, two or three beside each other, or a big one with two small ones stacked next to it. A big one without small ones has its words beside it.
- **In an order someone asked for**, such as the highest score, a gap is better than a game far from its place.
- **Where the page chooses the games**, on the start page and among similar games, `fillWall` ends the list where the wall is full. If that isn't enough, it skips up to three games near the end. So a game page shows 8 to 12 similar games, and always the six most similar ones.

Rows on a computer are equally high, so the room for the words must be known before the browser lays them out. [`caption.ts`](../app/wall/caption.ts) estimates it with the type sizes in `.caption` of [`app.css`](../app/app.css). Change those together too.

- **A long name on a small cover** gets a third and a fourth line, with room for its year, because the browser balances both over all lines. Only what needs a fifth is cut, and ends with a sign for it. Large covers, and rows with only short names, keep fewer.

## Finding a game by feel

[The start page](#the-start-page) has one line of dark glass on the lower edge of [its planet](#the-planet-of-words), and that takes the search. That reads as a sentence: "Like Portal 2, but a lot more loneliness, less talk, no guns". There are no sliders, tags or lists of traits, because a form with 475 of them is no fun.

- **Every word opens a menu that says the same word in all its amounts**, from "a lot more loneliness" to "no loneliness", and "Remove". So nobody has to learn what a size or a color stands for. With the keyboard the arrow keys turn a word and Delete takes it away. A place or a season is there or not, so it has two amounts.
- **The more of it, the bigger the word**, within one line. That helps whoever reads it again, and nothing depends on it. The words were as big as a headline before, and six of them filled a phone.
- **A row of ideas says what could come next**: a plus, a minus or a crossed circle, and one word. Four come from the search, and the fifth is something that at most 15% of all games have. The same address always has the same ideas ([`ideas.server.ts`](../app/feel/ideas.server.ts)). Pointing at one dims the covers that it wouldn't keep.
- **The address holds the whole search**, and every change is a step that "back" and Ctrl+Z take back. Several turns of one word within a second and a half are one step.
- **[`words.ts`](../app/feel/words.ts) has a short word for every trait**, because the labels of the list are made for writers. A new word has to fit after "more", has no comma, and says something to whoever has never seen the list: "a connected map" and not "places that fold back". A trait without a word shows its label.
- **A cover says why it hangs there** in the same words, and "maybe guns" when nobody could tell about something that was crossed out.
- **Years and a console in a sentence go into the filters below it.** So they can be seen and changed there, and the line keeps to what a game feels like. The suggestion says them in words: "Horror, since 2021, for Nintendo Switch".
- **A sentence with a word that nothing fits is offered all the same**, and the suggestion names the word: "all but zubbelwutz".
- **Enter takes what was typed**, also before the suggestions are there: it asks at once and takes the first one of the right answer. Typing on calls that off.
- **Where hardly anything fits**, the closest games follow, each with what it lacks, and the line below the wall says so: "3 of 8,453 games fit. The others come closest."
- **Where a filter leaves hardly anything**, games from other years follow, the nearest first, and each says so: "Football, but from 1990". Games for another platform follow only when nothing at all fits, because a platform is what somebody owns. Whom one plays with always holds.
- **Where nothing comes close**, everything that was asked for hangs there with a cross, one press away from being gone.
- **Only games with a fingerprint can be found.** The page says how many those are below the wall, once.

### The planet of words

All 1,537 words that GoodPlay has for games, related ones side by side, and each with the covers of its best games as a tower on the edge. It is for whoever has no wish yet. [`stage.tsx`](../app/word-planet/stage.tsx) puts it on the page, [`scene.ts`](../app/word-planet/scene.ts) brings its parts together, and [`glass.ts`](../app/word-planet/paint/glass.ts) draws.

- **It opens with all of it in sight**: seven areas around it, between the header and the line in every window ([`look.ts`](../app/word-planet/look.ts)). It stands still until somebody turns it, with a hand, the wheel, a key or the die. It turned slowly by itself before, and that was one more thing that moved while somebody wanted to look. It went nearer after a second at first, and the first thing that people wanted was to have it back.
- **A group is there for the eye alone** ([`groups.ts`](../app/word-planet/groups.ts), [`words.ts`](../app/word-planet/words.ts)). How games are found and compared doesn't know it. Its name says what is inside and is like no other: "Building" and "Building games" beside each other misled people, and so did "Party and horror". It has 8 words at least and hardly more than 45, because one with three looks empty and one with 98 can't be taken in. What stands beside each other belongs together, also from one group to the next. A group that gets another name goes into [`moved.server.ts`](../app/word-planet/moved.server.ts), so that its old address leads on.
- **Every group fills its row of covers**, as far as it has games: first the large cover of each word, then the next ones in turns, also with a filter. Each belongs to a word and goes to its tower when somebody comes nearer.
- **From there the wheel leads nowhere, and nearer the other way.** With the arrow keys somebody turns it, and the space bar throws the die.
- **Neighbouring towers share the best examples out** ([`towers.ts`](../core/word-planet/towers.ts)). Five covers stand on each word, the first two on a phone. A game that fits one word much better than the two on either side gets a head start. Where two words want the same cover, the stronger match keeps it. The other word takes its next good example. A familiar game can repeat rather than giving the large spot to an obscure one. With too few good alternatives, the smaller covers can repeat too.
- **The server chooses once for the whole round** after closing gaps left by filters, including across the join between last and first. Turning never changes the choice. The covers on the planet follow the tower order. As a tower opens each game moves to its own place in the original ranking, which the wall keeps.
- **One comes nearer in five steps:** the whole planet, columns with all words of a group (on a phone a fan with the groups of an area), one group with a small tower for each word, the open tower of a word, and its wall. The covers and the words are the same ones all the way. None is swapped for another, and none gets smaller on the way in.
- **The speed has a limit, and the hand has none.** Whatever somebody does while something moves counts at once: it goes on from where everything is and as fast as it was ([`levels.ts`](../app/word-planet/levels.ts), [`wheel.ts`](../app/word-planet/wheel.ts)). Never wait for a movement to end before you listen.
- **The die turns the wheels of the step one is on.** Before the whole planet it also leads one step nearer, to the columns of the word it has drawn, and both are one movement that comes to rest there. Everywhere else it brings nobody nearer or further. Only on an open tower every turn goes out one step first and turns there, in one movement. Before a wall it brings the wall of another word: a few walls stream past, and what is open stays open until the new one is there. From then on somebody is before that wall, and one press leads to its tower, even if a slow computer still draws the way there. That one may stand far away on the planet, so the round is joined anew where nobody sees it ([`seam.ts`](../app/word-planet/seam.ts)). From the wall of a moon it leads to the wall of a word as well, and the moon stands in the sky again. A word comes again only after all others have ([`lot.ts`](../app/word-planet/lot.ts)).
- **Nothing covers the die and the eye.** Where the sentence needs a second row they go up above it, softly, and everything else stays where it is ([`place-die.ts`](../app/word-planet/place-die.ts)). What they would lie on makes room: the last words of a column, and in a low window the name of an area.
- **The lane that somebody points at gets a little lighter, and nothing gets darker for it** ([`lanes.ts`](../app/word-planet/lanes.ts)). The keys give the same light to a group, and before the whole planet to an area. The darker a cover lies the more light it gets, and what is white already stays as it is. A finger leaves no light behind.
- **Two arrows lie below a wall**, far out on the curve of its word ([`arrows.ts`](../app/word-planet/arrows.ts)). A press goes on by as much as a flick, and held they run faster and faster, up to a window and a third in a second. A hand, the mouse wheel or a key takes over at once. Where all games are in sight there is none. Neither is there where a sentence of two rows would cover them. The word, the die and the eye keep out of their place ([`place-arrows.ts`](../app/word-planet/place-arrows.ts)). A phone has none: a thumb rolls its wall up and down anyway, and between the word and the die there is no place for them.
- **A wall goes round** ([`loop.ts`](../app/word-planet/loop.ts)). After its last game the first one comes again, both ways, under a hand, an arrow and a key. Between them is a wider gap with a fine line of light in the color of the word's area, upright on the edge like the columns ([`wall-seam.ts`](../app/word-planet/wall-seam.ts)). On a phone it lies between two rows. A short bright line looked like a handle to pull at, and one that grew out of the ground got lost behind the covers. The wall ended before, and whoever gave it a good push stood before an empty sky.
- **Each game of a wall can be seen whole** ([`hall.ts`](../app/word-planet/hall.ts)). Only whole rows hang between the page's head and the edge, and covers fit themselves so that these fill the sky: three in nearly every window, two in a very low one, and up to six in one that is narrow and high. Another row hung half behind the head before. It had games of its own, and as the wall only turns sideways, nobody could ever see those whole. The keys lead through every row.
- **No game is in sight twice.** One round is always longer than the window, and with few games the gap makes up for what is missing. Where all games fit in with some air, the wall lies still in the middle: it gives a little under a hand and comes back, and the keys go from game to game. That is so up to nine games on most phones and up to twenty or thirty in a window.
- **Until all games of a wall are here**, their number says how long a round is, and dark plates hang in the places of the rest.
- **What is open waits in the line**, dim and with a plus, in the color of its area. One press and it is the sentence, and "back" leads to the word again. So a word on the planet and one in the sentence are the same thing. What the sentence says shines on the planet.
- **A word that somebody has looked at waits in the sky** for a moment when they leave its wall. Caught, it stays as a moon. The second moon flies to the first, and in the skin of both lie the games that have both. With fewer than six in common they stay two, and so do those that somebody has pulled apart, until a hand joins them ([`moons.ts`](../app/word-planet/moons/moons.ts)).
- **Covers that give an ending away sleep under starlings** ([`spoilers.ts`](../app/word-planet/spoilers.ts) says which words those are). A press on one lifts its veil, and an eye right beside the die lifts all of them, there and in Top games. It is there only while one of them is in sight, and only from the towers of single words on: from further away nobody can tell which word hides something. On a phone it comes with the die before the wall, and until then a press on a cover lifts its veil. The die has its place for itself, with the eye and without it. Whoever searches for such a word gets its covers open: they have asked. A word on the page or in an address is no secret, only the cover beside it.
- **In the middle of the whole planet stands the name of the column that has light**, and nothing where none has: not above the die, not between two areas, and not beside the planet ([`middle-name.ts`](../app/word-planet/middle-name.ts)). A finger lights the column that it holds, and the name goes with the finger. It was always there before, and named a group that nobody had pointed at.
- **Above that place a small sign shows the gesture that leads nearer**: a mouse whose wheel rolls forward, or two fingers that go apart ([`nearer.ts`](../app/word-planet/nearer.ts)). It has thin lines, is dim and never moves. A hint lights it up once. Whoever has come nearer once, however they did it, never sees it again.
- **A hint is light, and moves nothing** ([`hints.ts`](../app/word-planet/hints.ts), [`ways.ts`](../app/word-planet/ways.ts)). What can be turned lights up as under a pointer, its edge shines, and a thin arrow stands at each end of its name. All of that swells and fades as one thing, in about four seconds. It comes only after seven seconds in which nothing happened anywhere on the page, one at a time, and the next one only after somebody has done something. At the same place each one waits twice as long as the one before. Whatever somebody does takes it away in 0.3 seconds and counts at once. Whoever has made the movement never sees it again, and nobody sees one more than twice. There is no text about how anything works.
- **Arrows lie where nothing else is:** in the empty middle of the whole planet, beside a name, or in a free lane at the edge of a phone. Where a part of a wheel has no room for them, light alone has to do. Before a wall on a computer its own arrows light up. A comet ran along the way of a hand before, took the wheel with it and let it swing back, and the die hopped: too wild, and hard on the eyes.
- **Arrow keys turn it and lead nearer or further**, and so do "+", "=" and "-" on either planet, with Shift or without. They work as soon as it is there, before anybody has pressed it. Enter opens, Escape goes out and space throws the die. Each press is a level or a word of its own, also while the one before it is still on its way. A gamepad can do the same. Tab leads on to the eye, to the arrows of a wall and then into the line.
- **On a phone all of it is one wheel that only comes nearer** ([`phone/`](../app/word-planet/phone/picture.ts)). Its left edge goes out of the window and its right edge stays in sight, with words on the left, covers on the right, and the die, the eye and what waits in the sky at the thumb. Before the whole planet it shows the areas, then a fan with the groups of one area, the words of a group with one on each spoke, one word with its games beside it, and its wall. A window that is as narrow does the same.
- **Everything there finds its own way.** A cover goes from its place in the fan to the spoke of its word, a name on two lines becomes one line before it turns, and the two columns beside an open word are the first two of its wall. So nothing lies in a heap, crosses something else or comes from nowhere. Each step says where everything belongs, and [`picture.ts`](../app/word-planet/phone/picture.ts) leads it from one to the next. Turned round at any point it goes back the same way.
- **The marks at the right edge are all groups, one below the other.** Whoever holds them sees the names beside the thumb, and the planet goes along. Where the thumb leaves, that group opens. A slow thumb goes from name to name, so it means the one that it reads. After a quick swipe the names are still on their way, and it means the mark under it ([`marks.ts`](../app/word-planet/phone/marks.ts)): before, it opened a group a few marks short of the thumb, and sometimes the one that was open already. A short press leads to the area.
- **A thumb that goes up and down turns the wheel**, to the left it comes nearer, and to the right it goes out, as "back" does. A press leads one step on, to what lies there. A mouse wheel in a narrow window comes nearer and goes out, as in a wide one. On one word a turn stays there and brings the next word.
- **The die on a phone** stands in the free sky below the whole planet, on no cover, and leads from there to the fan. Before the wall it has the right corner, and the eye stands to the left of it. Between the fan and one word there is none, because the marks are there.
- **With "reduce motion"** the steps fade, the veil lifts in 0.2 seconds, and moons sit beside each other.
- **Every word has an address**, `/feel/farming`, every group has one, `/feel/words/feelings`, and so has what two or three words share, `/feel/calm/farming`. Opening a word on a game's page in a new tab leads there. What the line says stands behind it: `/feel?more=make.farming` is the whole planet with only games that have farming, and `/feel/calm?more=make.farming` the word "calm" there.
- **The line thins it out in place.** Whatever is in it, a word, a game to be like, a platform or "your taste", the planet keeps only the games that fit, and only the words, groups and areas that still have any. The others leave no gap, and what stays closes up, whether 60 groups are left or two ([`places.ts`](../app/word-planet/places.ts)). The planet of all games came for a sentence before, and people lost the place where they were.
- **A computer thins it out like the rest of the line**, and games that run well come first in every tower and on every wall, with the usual order within each group on the wall. The probably too demanding ones are last, and never gone. How a game runs is said on a wall below the cover that one looks at, and nowhere on the wheels.
- **A planet waits for the stored computer before it draws anything.** The browser alone knows it, and otherwise all games would stand there for a moment. When the files that show games for a computer don't load, the page is the one for nobody's ([`store.ts`](../app/computer/store.ts)).
- **What somebody looks at stays before them**, on the same level. If the open word has no game left, the closest one that has some opens. A choice that is taken away brings everything back the same way.
- **A word of the sentence stands on the planet like any other**, and has all the games that are left. It shines, as every word of the sentence does.
- **Where nothing fits the planet goes**, and the page says so, with what was asked for last a press away from being gone.
- **What stands there always belongs to what the line says** ([`left.ts`](../app/word-planet/left.ts)). Until the answer is there the games of before stay, which takes a moment. When it doesn't come the planet goes, and asks again by itself.
- **The server's page is a list.** It has the games of the open word and all words as links in their groups. Search engines, screen readers and whoever has no scripts get that, and a browser without WebGL2 too.
- **What pixels need to know stands in one place:** [`moments.ts`](../app/word-planet/moments.ts) says what has just happened and where, and what is in sight. Nothing else on the planet knows that there are effects.

**A new word** goes into [`words.ts`](../app/word-planet/words.ts), beside those that it is related to. Then run `node app/word-planet/letters.mjs`, because its letters are drawn ahead of time. Which games stand on a word, and in what order, is in [feel.md](feel.md#the-games-of-a-word).

### Six areas

Mood, action, brains, building, story and world. Each has a color, a sign and a name in [`areas.ts`](../app/feel/areas.ts), and every word of the search belongs to one. How long a game takes belongs to none.

- **The six colors stay apart** from each other, from critics, players and the pink of the person, and for color-blind people. `test/feel-areas.test.ts` measures it, so run it after changing one.
- **A color never stands alone.** The sign or the word is always with it.
- **On a game's page each is mixed with a little white** (`--tone` in [`feel.css`](../app/feel.css)), because it stands on the game's picture there, and that may be bright. So also "Story", the darkest, has 4.5 to 1 on a white one. The line below a word has the same tone.

### What a game feels like

One **Gameplay** section spans the game page below the score and above the reviews. Its background comes from the game’s own picture. On a wide screen the invitation to explore stands on the left, above a single moving sign. The [most telling words](../app/feel/own-areas.server.ts) stand in two columns on the right. On a phone the invitation and sign sit above the columns.

- **Lead with what stands out.** Up to four areas have a sign and a name in their color. The strongest comes first. Each leads with its most telling word, followed by up to two others. On a phone make room for a long word by leaving out a weaker one.
- **One word at a time gets the spotlight.** The line under it fills while its illustration plays. Then a random visible word takes over, from another area when possible. Pointing or tabbing to a word holds it. Pause stops the illustrations. With reduced motion the picture and line stand still.
- **The whole section opens Atlas.** Pressing an area opens it directly. Pressing a word also selects it. Without scripts or in a new tab a word leads to [the planet](#the-planet-of-words) or its search. Hearts and crosses still mark what somebody likes or dislikes.
- **Leave out empty places.** When no word stands out, the invitation alone leads to the details. Without a safe word there is no section. Its count includes only words that can be shown.

### Atlas

[Atlas](../app/atlas/inside.tsx) belongs to one game. Its cover stands on its scene, surrounded by the signs of its areas. On a phone the cover sits above two columns of signs. “Tonight” has its own place below them for such things as how long a sitting takes and when one can save.

- **The map stands in the middle below the game’s name.** The cover, signs and “Tonight” grow together while there is room on both sides. Inside an area the columns stand together below the title. When they need more room, reading starts at the top.
- **The signs stay at the top inside an area.** Groups follow the dotted path, in reading order. Small details follow the main ones in lighter type. A sideways swipe and the arrow keys change areas. Each remembers where somebody stopped.
- **Choose words across areas.** The count and “Find games” use [the same games](../app/feel/atlas-matches.server.ts). Every word must be known and at least as strong as here. The game itself comes first when it qualifies. Each cover opens its page in a new tab.
- **The game’s name takes you straight back.** Closing Atlas or going back returns to the same word and place. Escape retraces the steps through the matching games, selection, area and map. A shared link ending in `#atlas` opens the map.
- **Only the short description comes with the game.** The illustration loads when Gameplay comes into view. Opening Atlas brings [the traits](../app/feel/atlas.server.ts) and the view. Words that give away the story are left out before either answer leaves the server. The signs use the same pictures as the planet, drawn on small 2D canvases. With reduced motion they stand still.

### Which game is it?

`/which-game` is a small game, for evenings when nobody knows what to play. Six cards say how one well-known game feels, and five covers hang below them. The first card lies face up. The fewer somebody needs, the better.

- **From what many games have to what gives it away.** The first cards fit most of the five, and the last ones only one ([`riddle.server.ts`](../app/feel/riddle.server.ts)).
- **It is fair.** At least two cards speak clearly against each wrong game. No word stands in a name, and none is a matter of taste: those are in `NO_HELP`. Play thirty riddles without looking at the answers after any change to them.
- **A wrong guess costs a card.** Its cover shakes and goes dark, and the next card turns over.
- **When it is found**, its name takes the place of the question, its cover comes forward with a burst, and the cards that nobody needed turn over as well.
- **Nothing moves away under a finger.** The cards, the covers and what stands between them keep their places from the first card to the last, and all of it fits on the first screen of a phone.
- **The address holds a shuffled deck and a number**, so a link shows somebody else the same riddle, no game comes twice in a deck, and nothing in the address says which one it is.
- **What somebody played stays in the browser**: the last rounds in their tab, so that "back" finds them again, and the fewest cards they ever needed.
- **The demo has no riddles**, because its list has few of the words.

## Games for you

What somebody says about games, and what GoodPlay learns from it. How it learns is in [`taste.md`](taste.md). The ring stays with critics and players everywhere. Whatever is about the person has a color of its own, the pink `--you`.

### Saying what one thinks

**Two corners at the foot of every cover, and no number.** At the left is how far somebody is with a game: "Want to play", "Playing", "Finished" and "Stopped". At the right is what they think of it: "Loved it", "It was fine" and "Not for me". One is no answer to the other, so both can stand there. What the words mean is in [taste.md](taste.md#what-is-said-about-a-game).

- **One part for all covers** ([`corners.tsx`](../app/corners/corners.tsx)): every wall, the podium, the shelf, and both planets as soon as a press would open the game. A cover that is hidden because it gives a story away has none.
- **At rest a cover shows only what was said**, as the same sign in the same corner, filled and pink. A check and a cross have nothing to fill, and get a stronger line. Nothing said, nothing there.
- **A pointer on the cover brings the bookmark and the heart**, after 60 ms. On one of them its row unfolds out of the corner, with the word above it. The word is no sign, so a press on it opens the game. So the most common answers are one press, and all others two short ways. What was said lies first, so a second press there takes it back. No sign changes its place under a hand.
- **"Finished" asks "How was it?"** and has the opinions right above it. Nobody has to answer.
- **Every sign is one family:** the same line, one size, the same distance to both edges. Size and distance follow the cover in five steps, at 96, 180, 240, 360 and 640 pixels of width, and the word above is never below 13 pixels. The dark plate below a sign is the same on every cover, because a white one, a black one and a busy one hold together only like that.
- **Two bars are "Stopped", the partner of the triangle for "Playing".** A square said nothing. "Finished" is a flag.
- **While a tall cover goes on below the window** they keep to its lower edge, and in Top games to the line.
- **A game that was once called "Played" shows a fifth sign, a controller**, because what can't be seen can't be taken back. It stays until the hand leaves the cover, or until somebody leaves the game's page, so that nothing moves under a press. No other game has it.
- **On a small cover the four stand in two lines**, two and two, so that they stay on it. Below 96 pixels a cover only shows what was said, and below 64 nothing.
- **On a phone there is one quiet heart in the right corner** of a cover without an answer. A touch opens both rows, with the word below each sign, and says nothing yet. They reach over a small cover and stay in the window and below the menu, because each sign is as large as a thumb. Where a cover on a planet is wider than half of the window, its signs stay in the part that one sees. They close by themselves, soon after an answer.
- **With the keyboard on a cover all signs are there at once**, with their keys 1 to 7. Key 8 only takes an old "Played" back. Beside a mouse "Loved it 1" would read as a count, so the numbers are only for the keyboard.
- **The signs take nothing away from the page or a planet.** The white frame stays around the cover while a hand is on them. A raised cover on a planet stays under the hand on all of it, although its neighbors lie below. No hint of the planet comes while a hand is on them. One drags, turns, zooms and scrolls through them, and a press beside them opens the game ([`hands.ts`](../app/corners/hands.ts)).
- **On a game's page they stand below the cover with their words**, and beside it on a phone, never below 12 pixels there and each as wide as its word needs. Their size follows the cover too, and what they think of it stands above where they are with it. Both rows fill the same width, so three signs above four look meant. On a phone the cover leaves their words the room that they need, also in large type, and is 240 pixels wide at most. A game that nobody has described had a cover two thirds as wide as the page, and its signs lay on each other. Never on it, because the cover leads back.
- **Every word can be taken back**, with "Undo" in the note at the lower edge, with Ctrl+Z, or by pressing it again. So nothing asks "are you sure". Where the note would lie on the signs that were just pressed, it stands at the top.
- **Dropped:** a strip of four along the lower edge, and a sheet from below on a phone. Then signs as glass, pins, a glowing frame and a folded corner, and a row that turned like a wheel. They tried hard, and none was easier to read or to press.

### The start

On a first visit, [one strip](../app/components/taste/setup.tsx) above the covers offers “Connect Steam” with “Import my games” on the same button, the page language and the platforms. Setup and the wall share [a list of checkboxes](../app/components/taste/platforms.tsx). The checked platforms come first on reopening. They stay put while the list is open. On a phone the Steam button fills the width above the two choices. Without Steam the two choices stand on their own. Skip closes the strip. A cover can be tapped straight away.

“Steam & settings” opens it again beside the tabs, including in Your games after an import. On a phone the Steam sign and sliders share that button. Before there are tabs it stands beside the question. Without Steam the button says “Settings”. Opening and closing keep keyboard focus with the controls and need no animation.

On `/for-you`, for whoever hasn't said three games they loved. It is three piles from top to bottom, and each has a look of its own, because in rows of equal covers it wasn't clear which was which:

1. **The covers that ask.** One row, 8 on a computer and 6 on a tablet, right below "What have you loved?" and its four answers. A tap on a cover says it. After an import this row can deal played games with hours on their covers. “Usual games” goes back.
2. **The shelf, "You loved"** ([`shelf.tsx`](../app/components/taste/shelf.tsx), and open [`shelf-opened.tsx`](../app/components/taste/shelf-opened.tsx)). Small covers on a board, with three empty hearts before anything stands there. All loved games stay here. A faded cover is still waiting for a fingerprint. Only distinct fingerprints whose latest verdict is love count towards the three.
3. **The wall, "Games for you"** ([`ideas.tsx`](../app/components/taste/ideas.tsx)). Larger covers in a light of their own, from edge to edge. Until the third loved game its cards lie face down in the dark, and each loved one turns the light up a little.

So a cover goes down onto the shelf, and what comes out of the shelf lies below it.

- **The next question is the one that tells the most** and that somebody can probably answer. Every other one follows what they love, because those are fun.
- **A game that was answered makes room at once**, because the browser already has the next eight. The covers to pick from never move.
- **On a phone the row is pushed sideways.** Three covers and a part of the fourth are in sight, and at the end of eight lies "Other games". Three fixed covers were tried first, and that was little to pick from.
- **The shelf is one line, whatever stands on it.** With more games the covers get narrower, and the last one stays whole. It holds 24 on a computer, 10 on a tablet and 6 on a phone, and the number says how many there are.
- **One press opens the shelf**, and all loved games are there with their names, to answer anew or to open. One that is taken off steps back and keeps its place until the shelf is closed, so nothing moves under a hand and a second press brings it back.
- **The field for a name stands at the shelf, with a heart in it**, so a game that is named there is a loved one, whatever is asked above.
- **The games for somebody are answered like any other**, and lead to their pages. The first two are the best ones and four times as large, on a tablet and a phone the first one.
- **A deal changes only what no longer fits**, and never what is under a hand. So most covers keep their places, and somebody can answer several quickly. Only the answer to the last press is dealt. New games appear at their place. Only the very first ones fly there, out of the shelf.
- **In a window of 1366 by 768 the first small games for them are seen whole**, with names of two lines: they end at 757 pixels. Measure it when you change a height above them.
- **A name goes on to the next line** and is not cut. There is always room for two lines.
- **What was said last lies beside "Undo"**, with its sign on the cover. So "Not for me" has a place to fly to as well, and nobody has to guess what comes back. The note at the lower edge would cover the page, so it stays away here.
- **"See all" goes on, but nobody has to:** the row never ends by itself. Whoever opens a game from here comes back to here, with the shelf as they left it.
- **Whoever was sent here goes back from here.** From a game's page or a search by feel somebody comes for one answer, so from the third loved game on the button says "Back to the game" or "Back to your search" ([`way-back.ts`](../app/taste/way-back.ts)). Before that, they landed on a wall and had lost their question.
- **Dropped:** a row "At once" between two rows of the table, with the loved games folded into its first column. All three piles were covers of one size on one ground, so it wasn't clear what was what. Before that a bar at the lower edge, far from where people looked.

### What it has understood

**One tile for each kind of game**, because the middle of cozy farms and horror is nothing that anybody wants. A tile is made of the covers that somebody loved, since those are what people recognize, and one word names it.

- **"You loved" stands above the tiles**, with the heart and the number that the shelf has at the start, and leads to all of them. On a phone it costs one line.
- **The games are the point of the page.** From 1300 pixels on, the tiles stand in a column beside the wall and stay there while it scrolls. The wall begins right below the header, at 154 pixels in a window of 1366 by 700. On a phone the tiles are one row, and the first covers begin at about 385 of 664.
- **A press on a tile keeps the wall to that kind** and shows all its words. Whoever has only one taste sees its words at once.
- **A word has the badge that a cover gets for the same:** a pink heart for what they love, a red cross for what isn't for them. A press takes it back, as on a game: the heart is empty, the word keeps its place, and the wall follows. A cross for "take this away" was tried first. Beside "Not for me" it meant two things at once. A frame around the word was tried too, and people took it for a filter.
- **A tile has only full rows of covers.** A gap would look like a game that didn't load.
- **What puts them off** stands in "Your games", above the games that weren't for them. It is a detail, so it doesn't stand above the wall.
- **The six colored areas of finding by feel** don't color the tiles. "Coziness" and "Fear" are both moods, so two tastes would get the same color.

### The wall for somebody

- **A cover is as big as its score, as on every other wall.** What fits best comes first. A size of its own would have needed a sentence.
- **Below each cover stands why**, by games they loved. A big one also shows their covers.
- **Games that could go either way** hang below all others, under a heading that says so. This happens when a filter leaves few games. Games whose own page would say "Probably not for you" don't hang at all.
- **A long shot carries the word "Surprise".** The first is the seventh in the list, and then every ninth. Each needs five games before it that fit. Otherwise a filter for the eighties would leave a wall of surprises.
- **The wall stays as it is while they say something about its games.** Otherwise a cover would be gone from under the hand. "Show new games" appears instead.
- **On a wide screen the wall has the eight columns of a computer**, although it is narrower than one beside the tiles (`beside` in [`wall.tsx`](../app/components/wall.tsx)).
- **The address has the kind only as a number** (`?kind=2`), so "back" shows all of them again and nothing in it says what somebody loves.

### Your games

**Every game that somebody has played is here** ([`own-lists.ts`](../app/taste/own-lists.ts), [`your-games.tsx`](../app/components/taste/your-games.tsx)): "Playing", "You loved", "It was fine", "Finished", "Played", "Stopped" and "Not for me", each with its sign and the newest first. An empty list isn't there, so "Played" is only seen by somebody who said it when it was offered. "Want to play" has a view of its own.

- **“From Steam”** stands above the ordinary groups after an import. Its covers show hours, most first, with the date and Steam credit beside the group. The menu beside the date has “Remove Steam games”. It asks before removing the whole import, says how many games that covers and offers Undo afterwards.
- **Of the ordinary groups, "Playing" comes first and has everything they play right now**, loved or not, because that is what somebody looks for. A loved one stands in "You loved" as well, because those are two things, and so that this number is the same wherever it stands. "Your games 22" counts each game once.
- **Of a game that they are done with the opinion says more** than where they stopped, so "Finished", "Played" and "Stopped" have only games without one. The corners of the cover say the rest.
- **A game keeps its place even after the hand leaves.** The signs change at once. The covers and counts in the open view stay together until somebody turns a page, sorts or comes back. This includes “Want to play” and games whose last word was taken back.
- **Each group has pages of 24**, with the order above the covers and page turns above and below. Steam games can go from most to least played or the other way round. The other groups start with the latest additions and can also go by highest score or name.
- **The lists are there from the first game on.** Before it, their address leads to the start, which stays while somebody answers. Above the start stand the same views as soon as somebody has said more than what they loved, which lies on the shelf. They come with the next visit and not while somebody answers, because they push the covers down.

### Below what they have said

"Want to play" and "Your games" end with the six surest games for somebody, under "Games for you" ([`first-ones.tsx`](../app/components/taste/first-ones.tsx)). A press on that leads to all of them. Surprises and games that could go either way only fill what the sure ones leave free. The wall of "Games for you" itself has nothing above it and no such row, because the same games are its first ones.

### On a game's page

[What somebody can say](#saying-what-one-thinks) stands by the cover with all its words, and below it how well the game fits, in words such as "Your kind of game", with the reason. It has no number and no ring, and it is far from the score. Without three loved games it says what is missing. The words that say what the game feels like get the signs of a cover's badges: a pink heart where somebody goes for it, a red cross where it puts them off.

### In a search by feel

The button "Your taste" stands with the filters, because it does what they do: other games hang there afterwards. What suits them comes first and games they know stay out. The address says only `me=1`. So a link that somebody shares shows everybody a wall of their own. On the planet of words only the games that suit them are left, at most 240, and the browser asks for those in the body of a request, never in an address.

- **It has a person as its sign, and turns pink when it is on.** As a word in the sentence ("and for me") it needed another sentence that said what it does.
- **Whoever hasn't said three games they loved** gets to `/for-you` with it, where a table of covers asks for them. Three loved games later they are back at their search, with the button on.

## Signing in

`/sign-in` and `/sign-up` are one page with two headlines, because Google, Steam, Discord and a link by mail don't care whether somebody is new. How it works is in [`accounts.md`](accounts.md).

- **The covers beside the form are the ones an account is for.** Somebody who has said something about games sees their own, loved ones first and with a heart, and the headline is "Save your 12 games". Everybody else sees well-known games. On a phone they are one row above the form.
- **What takes one press comes first.** Then the address with "Email me a link", and a password only for whoever asks for one. The way that was used last in this browser says "Last time".
- **"Check your mail" is a state of the same page**, and offers to open the mailbox when the address tells which one it is. Opening the link in another tab brings this one along. Opened somewhere else, the link leads to a page of the same kind, with the address and one button.
- **Being signed in is quiet:** the outline of a person in [the header](#the-header) is filled, and the note at the lower edge says that the games are in the account now.
- **The account** lists every way with one button each. Signing out needs no question, because nothing is lost by it. Deleting asks once, in its place.

**The invitation** says "Your 12 games are only in this browser." with "Save them", and only to somebody without an account. It stands in "Your games" beside the name of the first list, from ten games on. Above the first wall that hangs for somebody it is a line, from five games on, and after that visit it never comes back there. It is a part of the page and covers nothing.

## The end of every page

A low, wide picture comes out of the dark ([`page-end.tsx`](../app/components/page-end.tsx)). Its left half is in the critics' blue and its right half in the players' amber, and the slanted seam between them follows the pointer. On it stand the name, which leads to the start, "How the score works", "Contact and privacy" and the credits. The second is the only way there besides the link below a game's score, so the header has only places with games.

- **There is much air above it**, and more in a large window: 64 to 160 pixels, and then the picture's soft edge. The last links of a game nearly touched the picture before.
- **The picture is ours, and the same on every page:** a controller in the dark, with light from behind. Its shape is nobody's, and its buttons have no letters. It shows no game, on a game's page neither. The seam runs between its sticks, so the cross is in the critics' light and the four buttons are in the players'.
- **There are two drawings of it.** A wide page is close to it. Up to 960 pixels there would be only two sticks left of that, so there it is whole, seen from higher up. A browser loads only the one that it shows, and only when the end of the page is near: 30 or 16 kB.
- **[`app/two-lights/draw.mjs`](../app/two-lights/draw.mjs) draws both**, and [`controller.glsl`](../app/two-lights/controller.glsl) beside it has the shape, the lamps and the haze. It takes some seconds with a graphics card. They have light and shade only, and the two colors are laid over them in `app.css`.
- **Drawn and not taken:** a broken ring in misty mountains, which was online for a morning before the controller was chosen. An invented map in fine contour lines. The controller as a print of fine dots.
- **Dropped:** the two halves of the score, so large that the page cut them off. Before that, a small paragraph with a sentence for each source. Names are enough here, and [`about.tsx`](../app/routes/about.tsx) says what comes from whom.
- **Our two links stand at the right, above the credits:** who made this, on X, and GoodWatch, for films and series ([`end-links.tsx`](../app/components/end-links.tsx)). Each has its sign on a dark disc of 54 pixels, or 46 on a phone. When the pointer comes near, the rim of the disc catches the critics' blue left of it and the players' amber right of it. The one that it is on, or that has the focus, has the whole ring. On a phone the rings light up once while the end of the page comes into view. The signs keep their form and are white.
- **What answers a hand there comes late:** [`light.ts`](../app/two-lights/light.ts) moves the seam and lights the rims, and a page fetches it with its styles when its end is 600 pixels away. Without it nothing is missing: the links are there, and the seam stands in the middle.
- **What the sources' terms ask for stays:** a link to each, IGDB's as "IGDB.com". That none of them stands behind GoodPlay is said on `/about`. "Data from" is a quieter gray (`--ink-3`) than the names, because only those can be pressed.
- **The words must stay readable wherever the seam is.** `--quiet` in `app.css` makes the picture darker behind them. axe can't look through a picture, so measure it yourself when you change the picture or a size: 4.5 to 1 against the brightest pixel behind each word.
- **Up to 1100 pixels the words stand below the picture**, and on it above that. It goes by the width of the footer and not of the page, because beside the planet it is only a column. Look at 320, 560 and 1024 too.
- **Nothing may lie over it.** So no page has a bar at the lower edge.

## Names in every script

[`app/wall/letters.ts`](../app/wall/letters.ts) knows how much room a name takes and where it may break: a Japanese letter is twice as wide as a Latin one, and Korean breaks between words only. `<Name>` sets every game name. It keeps the year out of an Arabic name, gives higher letters a higher line, and tells a screen reader that a name is Japanese or Korean.

The typeface has Latin letters only. For all others the system's own typeface steps in, so their look differs between computers.

## On a slow line

Nothing on the wall moves when a cover arrives, because its place is known before.

- **The wall loads what is in sight.** The light behind a cover has a picture only while it is on. With `background` on every cover, phones loaded 42 covers at the start instead of 15.
- **The best picture that is there already holds the place** until the right one arrives. `coverArt` knows which one that is. So the biggest cover, a cover that flies to its page and the cards that fly past in "Pick one for me" are never empty when a smaller picture is there.
- **No picture is ever torn.** Use `<Cover>`, or `<SmallCover>` where initials have no room, and never an `<img>` of your own. They show a panel when a cover doesn't come, and the cover once it does ([`arriving.ts`](../app/components/arriving.ts)).
- **Only covers that have arrived fly past in "Pick one for me".** While there are fewer than three, the pick is dealt at once ([`app/wall/deck.ts`](../app/wall/deck.ts)).
- **A stand-in for the typeface**, a system font made as wide as Mona Sans, keeps lines breaking in the same places. The widths are in the `@font-face` rules of `app.css`. Measure them again when the typeface or its widths change.

## Browsers

Checked in Chrome 140 and 161, Firefox 141 and 162, and the engine of Safari 26.0 and 27.2, on 23 December 2026. Four things to know before changing something:

- **The menus of the filters and the panels of the line are placed by script**, not with CSS anchor positioning. With it Safari 26.0 starts the opening animation anew without end, and the menu stays invisible. Safari 27 no longer does.
- **Safari doesn't focus a button that is clicked**, and then frames whatever a script focuses next. `focusOn` in `pick.tsx` says whether the keyboard was used.
- **Safari on a phone gives a tap to the nearest button** that is there when the finger leaves. So buttons that a tap brings up, like the menu of a word on `/feel`, have to wait for its `click`. With `pointerup` the first tap pressed one of them.
- **In Firefox a click on a link made with Enter looks like one made with the mouse.** `SideSwitch` listens to what was pressed instead, because covers move only for a mouse or a finger.

## Motion

Something moves when it answers a person or when the score lands. Only position, size and transparency change, and nothing waits for an animation.

| Moment | What happens | Time |
|---|---|---|
| Opening a game, and going back | Its cover flies to its place on the other page, and everything around it comes along | 460 ms |
| A hand on the cover of a game's page | The covers that hang beside it light up, from the cover outwards | after 0.12 s, within 0.4 s |
| A game's page appears | Critics and players climb their halves of the ring, then the number lands with a burst, larger for a better score | 0.9 s, and the sparks fade for another 0.6 s |
| The end of a page comes up | Its picture rises a little slower than the page. A browser that can't tie this to scrolling shows it in its place | As fast as somebody scrolls |
| The pointer is on the end of a page | The seam between blue and amber follows it, and goes back to the middle afterwards. With a finger, or with "reduce motion", it stays there | 0.7 s |
| The pointer comes near our two links there | The rim of each sign catches both lights, and closes to a ring on the one that is pressed. With "reduce motion" only the ring is there, at once | 0.42 s |
| "All games" opens | The covers come together to a planet | 1.8 s |
| Flying over the planet | It turns to the place, a little higher on the way when that is far | 0.6 to 1.7 s |
| The way from a game to its place | Its cover flies to the middle, and then the planet opens around it | 460 ms, a rest of 0.4 s, then the flight |
| The line leaves other games on the planet of words | Covers and names that stay go along the edge to their new places, softly. What has no place any more gets smaller and fades, and what is new grows or comes in from the side where its word was ([`travel.ts`](../app/word-planet/travel.ts)). What turns goes on turning. With "reduce motion" the picture fades | 0.52 s |
| Another word, year, order or computer in Top games | Covers that stay travel to their new places, those that leave go first, and new ones come into the gaps | about 0.5 s |
| A group of words opens | The groups of its area travel to the left, and its words come up beside them | 0.3 s |
| Asking for something on the planet, and letting go of it | What was found flies together, everything else goes. All of them set off from where they are | about 0.6 s, and with "reduce motion" a fade of 0.2 s |
| `/feel` opens | The planet of words comes up, and its covers after it | 0.3 s |
| Going one step nearer or further on it | The same words and covers move to their new places. A press on the way answers at once | 1.7 s, and 1.15 s to a wall and from it. On a phone 2 s from the whole planet to the fan |
| Holding the marks at the edge of a phone | The names of the groups come up beside the thumb, and the planet goes aside for them. The chosen name flies to where it belongs | as fast as the thumb, and 0.64 s for the name |
| Choosing in the line, or letting go of it | What stands before it glides aside. With "reduce motion" it is there at once | 0.2 s |
| The line of a planet gets a second row | The die and the eye go up above it, and down again when it goes | about 0.5 s |
| Throwing the die | The wheels turn and stop one after the other, the largest last | about 2 to 3 s |
| Throwing it before the whole planet | The wheel turns and comes nearer at once, and both come to rest together before the columns of a word | about 2.5 s |
| Throwing it before a wall | Three to five walls stream past, and that of the new word comes to rest | about 2.3 s |
| Two moons meet, and come apart | They pull on each other, become one and swing a little | still after 0.8 s |
| Lifting the veil | The starlings leave a cover, or all covers as one great flock | 1.5 s, and 3.5 s for all |
| Turning the planet of words | The light on its edge runs along and gathers where it stops. The sign of the group gives way to the next one, and while the wheel is quick one sign melts into the next | as fast as somebody turns, 0.4 s for the sign, and 0.3 s for each melting |
| Pointing at a lane of the planet of words | It gets lighter, and the one before it gives its light away a little slower | about 0.2 s, and 0.4 s |
| Pressing an arrow below a wall | The wall runs on by more than half of a window and out, as after a flick. Held, it gets faster for 2.8 s | about 1.5 s |
| A cover on the planet of words comes closer | A glint passes over its edge once | 1.15 s |
| The light where two moons meet | It runs around the seam and closes to a ring, which fades | 1.05 s, and 1.5 s until it is gone |
| The light where two moons part | Each takes its half of it along | 0.8 s |
| The whole planet of words is seen | The name of one area does something small, and then all of them rest | 1.7 s, and 1.5 s of rest |
| Picking critics, both or players | Covers grow, shrink and move to their new places from wherever they are, so it can be changed again on the way | 0.5 s |
| "Pick one for me" | Seven cards fly off the deck, slower and slower, and one stays. A tap or "Stop" keeps the one that lies on top. Then its score lands on the corner, and the card gives way | 1.5 s |
| "Something else" | The card flies off and the next one comes up from the stack | 0.4 s |
| Asking for more or less of a word | The words after it make room at once. The wall follows when the answer is there | 0.3 s |
| Taking an idea | Its word flies from the row into the sentence, and the next ideas come one after the other | 0.4 s, and 0.3 s for the ideas |
| Gameplay in view | The line fills below one word while its sign plays | 4 s per word |
| Opening Atlas, then an area | Gameplay opens out to the full window. The signs fly to their places. The groups follow the path | 0.41 s, then 0.31 s staggered by 0.028 s |
| Turning over a card on `/which-game` | It rises a little and turns | 0.5 s |
| A wrong guess | The cover shakes and goes dark, and the next card turns over | 0.34 s |
| The right guess | The cover comes forward with a burst, bigger for fewer cards, and the other cards turn over one after the other | 0.46 s, and the cards 90 ms apart |
| Pointing at a cover | The two signs come out of its corners | 0.16 s |
| Going to one of them | Its row unfolds out of the corner, and folds back from wherever it is | 0.18 s |
| Saying something about a game | Its sign fills and swings into its size. For "Loved it", hearts fly from it. When the row closes, the sign goes to the corner | 0.24 s, and 0.7 s for the hearts |
| Answering at the start | A loved game flies to its place on the shelf, and any other one to the button that takes it back. The next one is dealt into its place at once | 0.44 s, and 0.26 s for the next one |
| Three loved games | The light on the wall below goes on, and the first games for somebody come out of the shelf, each to its card that lies face down | 0.4 s after a wait of 0.36 s, and 0.035 s from one to the next |
| Other games for somebody after that | They appear at their place | 0.24 s |
| The shelf opens | Its covers grow from where they stood to their places | 0.4 s |
| "Show new games", or another kind | Covers that stay move to their new places, those that leave fade, and new ones come into the gaps | 0.5 s |
| The page for signing in opens | Its covers come up one after the other | 0.42 s, each 26 ms after the last |
| A link by mail is on its way | The letter lands beside the headline | 0.46 s |
| An answer takes longer than a quarter of a second | The mark turns, and the old results dim | until it is there |

- A score lands once per visit. On a small screen it waits until someone can see it.
- Changes made with the keyboard don't move.
- Between two pages the header stays. Without a flight the new page is there at once.
- A page that opens without a reload says its title to a screen reader, see `app/components/arrival.tsx`.
- With "reduce motion" switched on, both planets stand still and are at once where somebody wants to be, one page fades into the next, cards don't fly or turn, and the pixels stay still or away.

## The card

[`pick.tsx`](../app/components/pick.tsx) deals from a deck of the page's games, and [`deck.ts`](../app/wall/deck.ts) shuffles it: every game comes once before one comes again.

- **Its edge is real.** Eleven layers lie below the face, each a little further back, in the colors of the cover's own border. So the edge is there from every direction, and costs no script. Only the card on top and its neighbors have them.
- **With a mouse** it turns to the pointer on a spring, and the light on its face and rim moves against it.
- **With a finger** there is no pointer to follow, so the card itself moves. It stays under the finger, a flick in either direction deals the next one as fast as it was thrown, and a short pull lets it come back. When a card comes to rest, light runs over it once.
- **By keyboard** the focus is on "Stop", then on "See this game", with "Something else" beside it. Both keep their place, however long a name is.

## Pixels

Pixel effects are the one thing on the site with visible pixels. Beside those of the [planet of words](#effects-on-the-planet-of-words) there are four: the burst when a score lands on a game's page or a riddle is solved, the blow when it lands on a card, the ghost where nothing was found or a game has no score, and the hearts when somebody loves a game. Where nothing was found on a phone it is small, so that the way out stands on the first screen. In a score's ring the ghost looks around three times and then rests. They use the colors of the ring, and the hearts are pink like everything about the person. Text, controls and frames are never pixelated.

[`app/fx/draw.mjs`](../app/fx/draw.mjs) draws them from pixelfx, and says how to run it.

### Effects on the planet of words

They live in [`app/word-planet/effects/`](../app/word-planet/effects/effects.ts), and see and hear the planet only through [`moments.ts`](../app/word-planet/moments.ts). The planet works without them: they load a quarter of a second after its first picture, and when their script or a sheet doesn't come, nothing is missing and nobody is told.

- **Each group has a sign**, a small drawing in the two colors of its area. It stands in the free sky above the covers, only before the groups and before the words. Going into a tower it leaves, and on the way out it is back just before that ends. **As long as a group stays its sign plays on**, whatever moves and however quickly: where it has no room it fades and goes on unseen, and only another group's sign begins anew. The wheel pushes the old one out and the next one in. **Turned quickly from group to group there is only one**, above the middle. It is blurred along the way and melts from the sign of each group into that of the next, and where the wheel stops it sharpens into the one of that group. Each row of its pixels slides from the outline of the one sign to that of the other, so it is one shape all the time (`melt.ts`). *Dropped:* signs that rush past one after the other, because four at once were too much. Pixels that each fly to a new place left holes, and with a fade, or a shape halfway between, one saw two signs at once.
- **No sign ever covers a word, a cover, a moon or the page's head.** It gets smaller in a low window, but its pixels never smaller than one of the page. **Where that isn't enough the window makes room** ([`headroom.ts`](../app/word-planet/headroom.ts)): covers get up to 15% smaller, and the edge goes down by what is still missing. The words stay as large as they are and all of them are there, in more and shorter columns, so fewer groups stand beside the one in the middle. Every group has its sign like that from 1440 × 900 on, and in most lower windows. How much it is depends only on the window, so nothing changes its size while the wheel turns. In a window that is lower still nothing makes room, and there is no sign. **Below moons the edge isn't lowered a second time**, because they push it down themselves and the sign stands beside them. Columns come together there, and the name of a group with them, so it never lies on their first words. On a phone a small one stands beside the name of its group and goes along with it. Every word that can be read counts there, as long and as tilted as it is. Where a long one comes below it, it goes and looks for a new place once the wheel rests. So a group begins with a short word.
- **From far away the names of the areas have a line of pixels** around their smooth letters. One of them at a time does something for 1.7 seconds: a bullet hits it, two letters are welded, a flower opens. Then all rest. Whoever points at an area sees its name answer. Nothing is ever drawn over a letter.
- **The energy is light.** One hair of it lies on the edge above the word in the middle, runs along with the wheel and gathers where it stops. A cover that comes closer glints once. Where two moons meet, light runs down both sides of the seam and closes to a ring. At rest nothing of it moves.
- **With "reduce motion"** the signs and the lines around the names stand still, and there is no light. The edge keeps its own line. Once the last changes of light and covers have settled, a quiet planet skips painting. Without it the planet goes on painting: the die sways, and the signs and names play. It still listens on every frame for a controller and hints, which only swell and fade. Input and new pictures wake it in time for the very next frame.

[`draw.mjs`](../app/word-planet/effects/signs/draw.mjs) draws the signs from the files in [`drawn/`](../app/word-planet/effects/signs/drawn), with the tools of pixelfx: `npm run signs -- <checkout of pixelfx> [name …]`. It needs `cwebp`. The same drawings give the same files, byte by byte. What all of it may weigh is in `verify/budget.json`, below `later`. A new group needs a sign, and `test/planet-effects.test.ts` says so.

## Controllers

With a game controller the directions move over the wall, A opens, B goes back and Y picks a game. The arrow keys move over the wall as well.

On `/feel` the directions also reach the words and the ideas. The shoulder buttons go through the ideas, the triggers ask for less or more of a word, and X takes it away. The first press of a trigger goes to the last word. B closes a menu before it goes back.

On `/which-game` they reach the cards, the covers and the buttons between them.

On `/for-you` they reach the covers on the table, the four words above it, the tiles and their words. Anything else that the directions should reach gets `data-stop`.

What the buttons do ([`controller.tsx`](../app/components/controller.tsx)) loads with the first controller, because few people have one.

## Pictures for shared links

Depth shows the GoodPlay mark, a game or the words of a page on the left, and a wheel of covers receding to the right. The wheel moves by whole covers to make room for a long word. The nearest row belongs to the page. A game without a cover stands there by name. A word that gives a story away shows closed eyes throughout. The start page and pages outside the catalog keep the start picture. See [how the pictures are kept](upkeep.md#pictures-for-shared-links).
