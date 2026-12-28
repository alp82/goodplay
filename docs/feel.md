# Finding a game by feel

Somebody names games they like and says what they want more or less of, and GoodPlay finds games that feel that way. This explains how the search works and how we know that it does. How the page looks is in [`look.md`](look.md#finding-a-game-by-feel), and where fingerprints come from is in [`fingerprints.md`](fingerprints.md).

Everything is in [`core/feel/`](../core/feel/). Pages import from `index.ts`, and components that run in the browser take the reading and writing of links from `query.ts`.

## From fingerprints to a search

1. **All fingerprints stay in memory** ([`memory.ts`](../core/feel/memory.ts)) as one table: a row for each game, a column for each aspect. New ones are read in the background every minute while somebody asks. A search that is under way keeps the table it began with. A new list of traits answers from the moment it has half as many fingerprints as the one before.
2. **An aspect is the smallest thing one can ask for**: a score, a flag, one choice of a trait, or a blend. A blend ([`blends.ts`](../core/feel/blends.ts)) is one word for what the list has in several places. "Ships" is the place, the vehicle and the sailing.
3. **Two games are as alike as their arrows point the same way** ([`likeness.ts`](../core/feel/likeness.ts)). What nearly every game has counts less than what few have. What nobody could judge counts as in the average game, never as 0.
4. **Points from 0 to 100 say how far that is above two games picked at random**, so they mean the same with 300 and with 20,000 games. 15 is a random game, 65 is clearly alike, 90 is nearly the same.
5. **Every wish grants a share** ([`wishes.ts`](../core/feel/wishes.ts)), and the fit is their average together with the likeness to the start games.
6. **What a search is about is a must** ([`musts.ts`](../core/feel/musts.ts)). An average alone brings rally games for "trains, realistic, with snow at night": they have everything but the train.

| In a link | In words | What it does |
|---|---|---|
| `lots=` | a lot of, very | It should be what the game is about, and weighs more than other wishes |
| `more=` | more, with | One of the main things |
| `bit=` | a bit of | It is there and not the main thing |
| `slightly=` | a little less, not too | It may be there, as long as it isn't the main thing |
| `less=` | less, not very | Little of it |
| `hardly=` | hardly any | As good as none, however much the start games have |
| `never=` | no, without | Shuts the game out |

With start games, a wish is also about the change from there. "A bit more tension" than a calm game finds other games than "a bit more" than a tense one.

`never` doesn't shut out a game when nobody could judge the aspect. The game stays, and `unsure` says so.

### What is a must

- **Things are musts, and how a game is decides the order.** Trains, football, farming and a school are what a game is about. Cozy, hard, short and pretty say which of those games come first. The groups of the list tell the two apart. Who can play at all is a must too: an age, a number of people, a game that works without sound.
- **The rarer a thing, the more it is meant.** One game in fifty has trains, and one in eight has snow. Without the rarest thing a game loses 60% of its fit, and without the others less, as far as they are more common.
- **Beside a start game no wish is one.** Whoever says "like XCOM, but with wizards" has said what it is about, and the wizards say how it should differ. As musts they made such sentences worse: the blind half fell from 47 to 37.
- **No word is picked as the main one.** Every thing counts by its own rarity, whether somebody typed a sentence or added words one by one, and in whatever order. So no word suddenly takes the lead from another. From "more" to "a lot of" 83% of the first page stays, and it was 66% before.
- **The page is never emptier than without this.** When fewer than 24 games fit, those that come closest follow. A cover says first which must it lacks, and the line below the wall says how many games really fit.

## From a sentence to a search

[`understand.ts`](../core/feel/understand.ts) cuts a sentence at commas and words like "but", and reads each piece:

1. **Is it a game?** After "like", or at the front: "skyrim if it was in space". A name counts when enough people know the game, and "zelda" means the best known of its series. When the words also say something by themselves, a game has to be famous to win.
2. **Which way?** "More", "hardly any" and "nothing with" turn what follows. "I would like" and "scary as hell" turn nothing.
3. **What is meant?** [`vocabulary.ts`](../core/feel/vocabulary.ts) knows the labels of the list and the [other words](../core/feel/other-words.ts) for them. The longest words that mean something win: "short runs" before "short" ([`phrases.ts`](../core/feel/phrases.ts)). A word that is spelled right isn't taken for a slip of another one. [`people.ts`](../core/feel/people.ts) reads ages and group sizes, and [`sayings.ts`](../core/feel/sayings.ts) what a list of words can't hold: who "runs a hotel" isn't in one.
4. **From when, for what and with whom?** [`among.ts`](../core/feel/among.ts) finds "from the 90s", "made in the last few years", "we have a ps5" and "for two on one couch" before anything else is read. They set the filters that stand on the page anyway, and leave alone what a sentence doesn't mention.

- **"In the 80s" is where a game plays, and "from the 80s" when it was made.** So are "music from the 80s" and "feels like a game from the 80s" about the game.
- **Who only says "PlayStation", "Xbox" or "Nintendo"** gets the PlayStation 4, the Xbox One and the Switch. Their games run on the next console too.
- **Of two platforms none counts**, because the search knows one. Both words are then named as not understood.
- **With whom one plays needs a number and a place**, or a place that needs two at least by its own word: "couch co-op", "split screen" and "online co-op" are for two. "For two" can be on a couch or online, "with friends online" can be two or twenty, and a couch alone says nothing about others. Each of them stays a wish for how a game should be. "With my son" is a number too: the two of them.
- **Three count as four**, on one screen and online. In the default catalog, 130 games have a stated maximum of three on one screen and 4,150 have a maximum of two. Five through eight use the requested number. Larger groups keep their group wish without a smaller play filter.
- **The words for company count as wishes too.** The filter says what two can play on one couch, and the wishes what is good there. With the filter alone, "two players on one sofa, she never plays" brought up Fruit Ninja and Angry Birds, and without the number Quiplash, which needs three.
- **Company on a platform** follows the game when the platform has no multiplayer record. A record for that platform or its port confirms the ways it names. When it describes a different way, the game's other ways move to "perhaps". A stated maximum below the requested number rules that group out.
- **A port is as old as the game itself.** An old game on a new console isn't one from the last few years. For the platform the port counts.

- **A whole label from the list always means itself**, however long it is. "Love with someone who isn't human" refuses nothing, and in "switching between two worlds" nobody names the game "Two Worlds".
- **Who has it and who is it are two things.** "With a dragon" is a game that has one, and "as a dragon" is a game in which you are one. "I want to be a shark" is both, because the list has no trait for playing a shark.
- **A verb can hide a trait that nobody means.** What "runs on an old laptop" has no runs, and who can "beat" a game wants no rhythm. "Paint as a weapon" is about paint, and "dating, monsters" about love with them. `plainly` in [`sayings.ts`](../core/feel/sayings.ts) says such things the way the rest knows them.
- **After "no" stands a game only when it is famous:** "no mercy" is a wish, and "No Man's Sky" a game.

**What nothing fits is named and not guessed at.** A wrong guess brings up twelve wrong games, and a word that is left out only a few. The rest of the sentence counts all the same.

**A new word goes into `other-words.ts`**, beside the trait that it means. `npm run judged -- sayings` lists the sentences that are understood otherwise than they are meant, and `npm run judged` says how many. A word that already means something else there can break more than it mends, so run it before and after.

### Words on all games

The line on ["All games"](look.md#the-line-on-the-planet) reads its words with the same rules ([`core/find/`](../core/find/index.ts)), and gives another kind of answer. `/feel` ranks what comes closest. "All games" and "Top games" say yes or no: whoever types "dragons" gets every game with dragons, from the whole catalog.

- **A game is found when the words are in its name, or when it is what they mean.** A fingerprint says that, and has to fit by 80% (`ABOUT` in [`meant.ts`](../core/feel/meant.ts)). Only one game in seventeen has one, so "horror", "puzzle" and 22 others are also looked for among IGDB's genres and themes ([`genres.ts`](../core/find/genres.ts)). Names come first.
- **This year** runs through December. Upcoming, unreleased and not out yet require a date wholly in the future, no votes and no status indicating another release state. A year or month already under way is uncertain. By feel carries that choice in its links as `upcoming=1`.
- **A console, years and company are filters**, also as a single word: "zelda ps5", "racing 90s".
- **A name that people know is only a name.** "Mario Kart Wii" says nothing about a console, and "Journey" nothing about traveling. "Horror" is the name of a game too, which nobody knows ([`read.ts`](../core/find/read.ts)).
- **"Games like Zelda"** gives all that fit, the most alike first, as `/feel` ranks them.
- **An exclusion needs a known answer** where only game numbers come back. The By feel list can include a game with an unknown answer because it names the uncertainty beside that cover.
- **The server reads it, and nothing on the page does.** The prototype understood words in the browser, for 85 kB of code and 299 kB of names, and could disagree with the list. An answer takes 0.1 to 0.4 seconds, and the planet waits longer than that for the hand to rest.

**A filter gives way before the page stays empty.** Hardly any game about football from the 80s has a fingerprint. So with less than a page that fits, football from other years follows, the nearest first ([`outside.ts`](../core/feel/outside.ts)). It never counts as fitting. For another platform games follow only when nothing fits at all.

## The games of a word

[The planet of words](look.md#the-planet-of-words) shows the best games for each of its 1,537 words, at most 240. A fingerprint says of two thirds of these words only yes or no, so it can't say which game with trains is the most about trains. [`core/word-planet/strength.ts`](../core/word-planet/strength.ts) works that out from everything else:

- **Would one guess the word** from all other things that are known about the game?
- **Is it said** in the name, the summary or a keyword?
- **Does it stand out** among what there is to say about the game?

Then what a game is about counts more than how well known it is, and the first 24 are all of another series. For two or three words the weakest one counts as much as all of them together ([`common.ts`](../core/word-planet/common.ts)).

**The small towers can show different games side by side.** [The tower choices](../core/word-planet/towers.ts) use the fit already saved for each game and word. The neighbours depend on which words still have games after filtering. Only the first ten games compete, and the complete ranking stays on the wall.

**With a computer the same games come in four turns:** runs well, just about, unknown and probably too demanding (`turnsFor` in [`computer.ts`](../core/catalog/computer.ts)). Each turn keeps the order of the word, and what there is for no computer is gone. Nothing of that changes how well a game fits.

**A wall hangs up the games that the line counts, and no others**: those that have every word, that a filter leaves, and that the lists show. "Archery" and "seen over a table" have five games in common, so five hang there. Until December 2026 games with only a little of a word came along where there were few, and 32 hung beside "5 games". "Top games" and the number beside each word say the same ([`keeper.ts`](../core/word-planet/keeper.ts)). Of more than 240 the best 240 hang there.

**`/feel/farming` hangs the games in this order, and so does a search for that one word.** A search with more in it ranks as above. The list and the description of a word use the same filtered count as the line. The list says how many matches it shows and when the other games only come close. The description names only matches and never names a game behind a spoiler cover.

The site does this by itself, see [upkeep.md](upkeep.md#its-planets).

## Similar games on a game's page

[`similar.ts`](../core/feel/similar.ts) puts two ways into one list. Where both games have a fingerprint, how they feel decides, with a small bonus for a shared series, developer or rare keyword. A suggestion by keywords that nobody has judged yet stands at the place that such a suggestion usually deserves. A game without a fingerprint keeps the list it had.

## How we know that it works

**Whether somebody gets good games for what they ask** is measured with judged lists: 124 sentences and 80 games, with a grade from two judges for every game that could answer. `npm run judged` says how good the answers are, and [`judged.md`](judged.md) has the results.

Whether the likeness below them holds is a question of its own:

```sh
npm run feel    # reads the catalog, changes nothing, takes about ten seconds
```

It checks likeness against three things that likeness doesn't know:

- **Series.** Do games find others of their series, without being told that there are series?
- **IGDB's similar games**, without those of the same series or franchise.
- **Common sense.** [`common-sense.ts`](../core/feel/common-sense.ts) has comparisons such as "Tetris is more like Dr. Mario than like Candy Crush". They were written down before the first measurement.

_Order_ is how often a game that belongs comes before one that doesn't. 0.5 is a coin toss and 1 is perfect. Measured on 23 December 2026 with 4,732 games:

| | Another of the series in first place | Among the first ten | Order, series | Order, IGDB | Common sense |
|---|---:|---:|---:|---:|---:|
| Every score counts the same, nothing else | 84.7% | 93.3% | 0.984 | 0.908 | 98.3% |
| **As it is** | 84.7% | 94.2% | 0.989 | 0.911 | 98.4% |
| The same without weights for the groups | 85.0% | 95.3% | 0.992 | 0.912 | 96.4% |
| Only what one does | 78.8% | 90.1% | 0.974 | 0.895 | 98.8% |
| Only how it feels | 83.9% | 93.7% | 0.982 | 0.860 | 96.6% |
| Only setting, look and story | 78.9% | 94.4% | 0.991 | 0.869 | 83.8% |

- **The fingerprints do the work, not the weights.** Counting every score the same is nearly as good. So the weights in [`weights.ts`](../core/feel/weights.ts) are plain opinions with a small effect, and new fingerprints don't make it necessary to change them.
- **What the weights are for:** without them, setting and look pull games together that play differently. That finds a few more of a series and gets twice as many comparisons of common sense wrong.
- **Rarity is worked out anew** with every few fingerprints, so it needs no tuning.
- **Writers agree.** For the 100 games that two of them judged, the scores go together at 0.96 in the middle. The few traits below 0.8 are hardly in any of these games, and the answers are 0.2 points apart there on average. So no trait counts less for being unreliable.

Some pairs with their points, and the place among all 4,731 others:

| | |
|---|---|
| Life Is Strange | Oxenfree 83 (7th), The Last of Us 48 (372nd) |
| Tetris | Dr. Mario 94 (4th), Puyo Puyo Tetris 84 (9th), Candy Crush Saga 61 (58th) |
| Civilization VI | Stellaris 85 (48th), Crusader Kings III 74 (108th), StarCraft 63 (217th) |
| Half-Life 2 | Portal 2 65 (142nd), Counter-Strike 2 15 (2,963rd) |

### Where it is wrong

- **The Walking Dead comes out closer to The Last of Us Part II than to Life Is Strange.** Two sad stories after the end of the world have a lot in common, and that one of them is a conversation and the other one a fight counts for too little.
- **The Last of Us comes out closer to Left 4 Dead 2 than to Uncharted 4.** Uncharted has the same studio and the same camera, and it is a cheerful adventure. The comparison may say more about the studio than about the games.

## Before you change something

- **`npm run judged` before and after**, whatever you change here. [`judged.md`](judged.md#before-you-change-a-word-a-blend-a-weight-or-a-rule) says how, and which questions nobody may look at.
- **`core/taste/` uses the same weights.** Run `npm run feel` and `npm run taste` before and after a change to `weights.ts` or `likeness.ts`.
- **After a new list,** `npm run feel` names every address that the code has words, blends or weights for and the list doesn't have any more.
- **A new word** goes into [`other-words.ts`](../core/feel/other-words.ts). A minus sign in front makes it the opposite: "easy" is less of "How hard it is".
