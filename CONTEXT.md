# Terms

The words used in the code, in the database and on the pages. Where IGDB uses a word differently, that is noted.

## The name

**GoodPlay**
The site, in one word with a capital G and a capital P, as in GoodWatch. Technical names are all in lower case or all in capitals: the repository, the package, the database, services, cookies, storage keys and `GOODPLAY_…`.

## The computer

**Computer needs**
A writer's estimate for a Windows game after patches. Just playable and comfortable each name a graphics step, a processor step and GB of system memory. A required SSD and headset are separate cautions.

**Computer hint**
Runs well when the computer meets comfortable, just about when it meets only just playable, probably too demanding when a minimum is missed. Unknown comes before too demanding in the list. None of these measures speed or counts towards a score.

**Game for a computer**
One that runs on somebody's own PC: on Windows, Mac, Linux or DOS, in a browser, or with a headset that hangs on a PC. Old home computers such as the C64 are none. That is a fact and no estimate. So whoever has chosen a computer doesn't see a game in Top games, in All games or by feel that is out for other platforms only, unless they ask for a platform. One without any known platform stays, and so does one that is probably too demanding.

## The catalog

**Game**
Something to play that has a page of its own. Remakes, remasters, bundles and standalone expansions are games too, and link to each other as other versions. So is a port with a name of its own.

**Main game**
The game that editions, add-ons and ports of the same name are folded under. IGDB also uses "main game" for a type of game. We mean the role.

**Edition**
The same game sold in another package, such as a deluxe edition. It has no page: its address leads to the main game, and its name finds the main game in search. Its Steam reviews count for the main game, because Steam often sells a game as nothing but its "Game of the Year Edition". A better version that replaced its game on the same Steam page is an edition too, such as a director's cut, and so is a bundle of one game with its add-ons.
_Avoid_: version (that is a remake, remaster or bundle)

**Add-on**
Something that needs its main game: DLC, an expansion, an episode, a season, a pack or an update. A season pass, which is a bundle of nothing but add-ons, is one too. So is an edition or port of an add-on. Their votes stay with them.

**Port of the same name**
IGDB gives many ports an entry of their own. One with the name of its game is that game, and so is an expanded version with the same name: they share one page, with the platforms, releases and votes of all. The best known entry stands for them. Only critics of a port that came out more than a year away from its game don't count: they review the port. A remake or remaster with the same name is a game of its own.

**Folding**
The link from an edition, add-on or port of the same name to its main game. Calculated in every rebuild. An edition that IGDB files as a game is known by its name, when the same company made both. An add-on whose main game is unknown stays a game of its own, so nothing disappears.

**Release**
One game coming out on one platform in one region, with a date that is only as precise as IGDB knows it: day, month, quarter, year or unknown.

**Full release**
A release of the finished game. IGDB marks other kinds: early access, an alpha or beta test, advanced access a few days before the full release for those who paid more, and later patches for a newer console. A release without a mark is a full one.

**Release date**
The day that answers "when did it come out". The year on a page, the year filter and the order "Newest releases" all use it. The first of these that fits decides:

1. The game is out: its first full release, on any platform and in any region. Early access before it and ports after it don't change the date. A port that is a game of its own has its own date. The dates that IGDB gives a port of the same name count only when the game has none.
2. The game is in early access: the day that began. A full release that is only planned changes nothing until it comes. An exact day for the full release ends early access. A vague one such as "2026" doesn't, as long as IGDB's status of the game says early access, alpha or beta.
3. The game isn't out yet: the first day it is announced for, be it early access or the full release.
4. Only other kinds of release are known: the first of those.

A game without any date on IGDB has the year that Wikidata says, if that has passed and nobody on IGDB still follows the game.

A vague date counts as the end of its period. The date depends on the day it is calculated, so a planned release takes over in the next rebuild.

**Catalog**
The list of all games as the pages show and filter it, one row per game. Calculated, never edited.

**Erotic game**
A game that IGDB gives the theme "erotic", or a keyword that only such games have. It stands on no wall and in no list until somebody asks for erotic games. In the search it comes up by its whole name.

**Correction**
What we know better than the source about one game: its name, its year, or that its reviews are of another game. The list is in `core/catalog/corrections.ts` and wins in every rebuild. It is for games that no rule can find.

**Way to play**
With whom somebody plays a game, where, and how many at most: _alone_, _together_ as one team, _against each other_, _with others_ when nobody says which of the two, or _with many others_ in one online world. The place is one screen, one room with a screen for everybody, or online. IGDB says who can be a team. That the others are opponents follows from the genre.
_Avoid_: co-op, multiplayer, PvP, MMO, couch, modes

**Company**
With whom somebody wants to play: alone, two or four on one screen or online, the same as a _team_, or many others online. Where others can join a game and nobody says where at all, or how many there, it is _perhaps_ for them. Those games are a list of their own.
_Avoid_: player count, mode

**Age rating**
From which age a game is, by one of seven boards such as USK or PEGI. A page shows one: that of the reader's own region, or the next best.

**Age**
How old the youngest one who plays is, as somebody chooses it in the line. Each game has one age for that: 0, 6, 12, 16 or 18, made from all its age ratings, and from Steam's where no board has rated it. A game without any is _of unknown age_ and never shown for a child.
_Avoid_: age group, parental control, for kids

**Series**
Games that belong together. IGDB splits this into collections and franchises. Pages say "series" for both.

**Popularity**
How well a game is known: its followers and votes on IGDB, or its Steam reviews divided by 200, whichever is more. It orders the catalog and decides who is asked about first. It is not shown and never part of a score.

## Where scores come from

**Source**
Who we have it from: IGDB, Steam, Wikipedia or Wikidata. Each has an entry in `core/sources.ts`. The first three say how good a game is. What Wikidata knows about critics counts as Wikipedia's, because both name them one by one. Its names and links are no part of a score.

**Audience**
Whom a source speaks for: critics or players. IGDB speaks for both, and each is kept apart.

**Observation**
What one source said about one game for one audience at one time: the raw value, its scale, the number of votes and a link. It stays as it was. When the source says something new, the old observation ends and a new one begins.

**Vote**
One critic review, player rating or Steam review, as counted by its source.

**Critic**
One magazine or site that wrote a review itself, with the score it gave on its own scale. It is one critic, however many of its people, or versions of the game, got a score.

**Collector**
Somebody who only gathers the reviews of others, such as Metacritic. Its numbers never get in, and neither does a critic's score that was found there.

**Match**
The decision that a Steam app or a Wikidata item is a certain game. Only a _verified_ match brings Steam totals, or names and links, to a game. A _candidate_ waits for a person, and a _rejected_ one is not used.

**Item**
A page of Wikidata about one thing, with a number such as Q279446. An item can cover a game together with its ports, and Wikidata sometimes has two items for one game. A game is matched with one item at most. An item that only has the ids of a later version is the original with its name and year.

## The score

**Critic score**
What critics think, from 0 to 100: IGDB's critic average or the average of the critics on Wikipedia, whichever has more critics. Never both, because they are mostly the same critics.

**Player score**
What players think, from 0 to 100: the average of IGDB's player rating and the share of positive Steam reviews, for those that have enough votes. The one with more votes, measured by the average ones it starts with, weighs more.

**Lately, and on Steam Deck**
How many of Steam's reviews are positive among those of the last 90 days, and among those of people who play the game mostly on a Steam Deck. Both stand beside Steam's total and never count for a score, because the total has them already.

**Combined score**
Half critic score, half player score. It exists only when both sides have enough votes. On pages it is just "score".
_Avoid_: rating (that is what a player gives on IGDB)

**Pull to the average**
Every source starts with some votes at the average of all games. A game with few votes stays close to the average, and one with many votes doesn't notice. Steam starts with 2,000, because the reviews of a small game come from people who chose it knowing what it is.

**Steam calibration**
The share of positive reviews runs higher than ratings do. So a share counts as the IGDB player rating that as many games reach, measured on the games that have both.

**Score state**
What a game's score can say: _complete_ has both sides, _critics-only_ and _players-only_ have one, _too-few-votes_ has votes but not enough, and _none_ has none.

**Rank**
Where a game stands when sorted by score. A missing side counts here as what the other one makes likely, so an old game that no critic of today has reviewed has a fair place. Few votes are pulled to the average a second time, so that no list begins with luck. Never shown.

## Similar games

**Trait**
Something two games can share that means something to a person choosing a game: how it plays, what it's about, how it looks, its series or its developer. It comes from IGDB's keywords, themes, genres and modes, and different spellings of one thing are one trait. A specific trait includes the general one, as a bullet hell is a shooter. The fewer games have a trait, the more it weighs.

**Detail**
A keyword that isn't a trait, such as "british accent". It helps a little to put similar games in order, and is never a reason. In a game with many keywords, things that are only seen somewhere in it are details too, such as a dart board.

**Neighbour**
A game that IGDB itself calls similar. It gets ahead a little in the order, and is never a reason: for a game it knows little about, IGDB names the same few games again and again.

**Reason**
The short line that says why a game is suggested, made from the traits that weigh most. It names the most specific traits and each only once. A common trait alone, such as "role-playing", is a weak reason: such a game comes last and only when there are few others. Without a reason a game isn't suggested, so a game nobody has described has no similar games. Where both games have a fingerprint, the reason names what they have in common by it.

## Fingerprints

**Fingerprint**
What a game is like, as a fixed list of traits. It is calculated from the answers of one, two or three writers. Its _vector_ holds the scores that decide how alike two games are, and its _attributes_ hold everything else.

**List**
The traits that a fingerprint has, with what each of them means. A list has a version, and an answer belongs to one version.
_Avoid_: definition (that is the file a list comes from)

**Fingerprint trait**
One line of the list: a score from 0 to 10, a flag, or a set of choices. It is not the _trait_ that two similar games share.

**Writer**
An agent that judges games by the list, one at a time and without seeing other answers. It has a name that it keeps.

**Answer**
What one writer said about one game. It is stored once and never changed.

**Left out**
A choice that a writer named and the list doesn't have. It counts for nothing and is kept beside the answer, because it shows what the list lacks.

**Unknown**
A trait that nobody could judge. It is never a 0: a trait that is left out was judged as absent.

**In hand**
Given to a writer and not answered yet. After an hour without a sign of life the game goes to somebody else.

**Clash**
Two answers that contradict each other in a trait. With too many of them, a third writer judges the game.

**Settled**
A fingerprint that has all the answers it needs.

**Judged game**
The best known form of a game. Its fingerprint also stands for the ports, remasters and expanded versions, and for bundles in which it is the best known game.

## Finding by feel

**Aspect**
The smallest thing one can ask for: a score, a flag, one choice of a fingerprint trait, or a blend. Its _address_, such as `feel.tension` or `world.places.ship`, stands in links.

**Blend**
One word for what the list has in several places. "Ships" is the place, the vehicle and the sailing. It has as much of it as the strongest of its parts.

**Start game**
A game that a search begins with: "like Oxenfree".

**Wish**
An aspect that somebody wants more of, less of or never. Its _degree_ says how far to go: a little or a lot.

**Must**
A wish that says what a game is about, such as trains, or who can play it at all. The rarer it is, the more of its fit a game loses without it. Wishes for how a game is, such as cozy or hard, are none.

**Likeness**
How alike two games are by their fingerprints. Its _points_ go from 0 to 100, and 15 is a game picked at random.

**Fit**
How well a game suits a whole search, from 0 to 100: its likeness to the start games together with the wishes. A game that lacks a must loses a part of it.
_Avoid_: score (that is what critics and players say)

**Essence**
The six scores that make a game what it is, compared with all others.

**Judged list**
A question with a _grade_ for every game that could answer it, from 0 (doesn't fit) to 3 (exactly this). Two _judges_ gave it without seeing each other or where a game came from. It has nothing to do with a _judged game_, which has a fingerprint.

**Open and blind questions**
Open ones may be looked at while something is mended. Blind ones are read by nobody, so only these say how good a recommendation is.

## Somebody's own taste

**Connect Steam**
“Import my games” stands below “Connect Steam” on the same button. It asks for a one-time import, separate from signing in. Press again to update it.

**From Steam**
The games somebody played on Steam, in _Your games_, most _hours played_ first. A game with an opinion or a state goes in its usual group instead. “Imported” gives the date or range of dates the hours came from. “Remove Steam games” removes the import and keeps what they said. “Usual games” changes only the covers on the start.

**Opinion**
What somebody thinks of a game: _loved_, _fine_ or _no_ (it isn't for them). Pages say "Loved it", "It was fine" and "Not for me". Whoever has one has played the game.
_Avoid_: rating (that is a number on IGDB)

**State**
Where somebody is with a game, whatever they think of it: _want_ (to play it, or once more), _playing_, _finished_ or _stopped_. Pages say "Want to play", "Playing", "Finished" and "Stopped". A fifth one, _played_, says nothing more than that. Nobody can choose it any more, but games from before keep it, and pages say "Played".
_Avoid_: status, progress

**Verdict**
The one word by which the lists of somebody's games sort a game: the opinion, or _want_ for a game without one that somebody wants to play. Before there were states that was all one could say.

**Corners**
The two lower corners of a cover, where somebody says a word about the game and sees what they said: the state at the left, the opinion at the right.

**Form**
All opinions, states and corrected traits of one person, as their browser keeps them. It is sent along with a question. The server stores it only in their account.

**Taste**
What follows from a form: how well every game fits. It lives as long as one request.

**Kind**
A group of loved games that have something in common, such as cozy farms. Somebody can have up to four, and each gets its share of the wall. In the code it is a _strand_.

**Leaning**
What somebody corrected about a fingerprint trait: they go for it, it says nothing about them, or it puts them off. It counts before what the games say. Pages ask only for the second one: a press empties the heart of the word.

**Portrait**
What GoodPlay has understood: a tile of loved covers for each kind, with the words that they have in common. Every word can be taken out.

**Own match**
How well one game fits somebody, as one of six _levels_ in words, from "Made for you" to "Probably not for you", or "Hard to say". It is never a number, so that nobody takes it for the score. It has nothing to do with the _match_ of a Steam app.

**Long shot**
A good game that is unlike everything somebody named, and still has a lot of what they love. One hangs on their wall now and then. Pages call it "Surprise".

**Waiting**
A game with a verdict and without a fingerprint. It counts as soon as it has one.

**Blind player**
An invented player whom nobody looked at while the taste was tuned. Only these say how good it is.

## Accounts

**Account**
One person's list on the server, and their ways to sign in. It has an address or none, and no name. Nobody needs one.
_Avoid_: user, profile (there is nothing to look at)

**Way**
How somebody signs in: a link by mail, a password, Google, Steam or Discord. An account can have several. _Outside_ ways are the last three.

**Proof**
Something that was started and isn't finished: a link in a mail, or a visit to Google. It works once and for a short time.

**Stand-in**
The made-up address of an account that has none, because Steam gives none. It is never shown and never gets a mail.

**Link**
In a mail, the address that signs somebody in. In the code of the list, also what ties the browser's copy to an account: _joining_, _in_ or _ended_.

**Revision**
Counts the changes of one account's list. A device names the last one it has seen and gets what came after it.

## Staying up to date

**Upkeep**
Everything that has to be done again and again: reading the sources, calculating, backups and tidying up. A _run_ of it does the _steps_ that are due.

**Roll call**
Asking IGDB for a few numbers of every game. It finds the games that are gone, which IGDB doesn't announce, and those that changed without a new change date.

**Doubt**
Numbers from a source that can't be right, such as half of all games gone. The step stops, what we had stays, and a person can accept them. In the database such a step is _doubted_, and one that ran into an error has _failed_.

**Pace**
How often a game's Steam reviews are asked about: the faster they grow and the better the game is known, the more often.

## Data that isn't real

**Made-up**
Invented games for tests, the demo and speed measurements. They live in databases of their own, and every page and score says so.

## The wall

**Wall**
Games shown as covers of different sizes that fit together with as few gaps as possible. The order stays close to the list's, but a cover may move a few places to fill a gap.

**Side**
Critics or players: one half of a score. Above a wall someone picks whose scores count: critics, both or players. It is both until they do. The word on pages is always the side's own name, never "side".

**Cover size**
How big a game's cover hangs on a wall, in four steps. It grows at 80, 85 and 90 points, and at 80, 86 and 92 when only players count. When both count, a game with only one side stays one step smaller. A game without a score that counts has the smallest. It means the same on every wall, also on the one for somebody.

**Ring**
The score as a picture: critics fill the left half, players the right half. When only one side has scored, it has the whole ring in its own color. When one side was picked, its half is thick and the other one thin.

**Scene**
The game's own wide picture that its page stands in front of. It is one of IGDB's artworks or screenshots without a logo on it. A game without one has the glow of its cover instead.

**Banner**
A picture of 1920 by 620 points, as Steam's library shows it above a game. Steam allows no words on it, so it makes a good scene.

**Deck**
The games of a wall as cards, in a random order. "Pick one for me" deals from it until one card stays, and that is the pick.
_Avoid_: reel

**Idea**
A change of a search by feel that makes sense now, such as "less talk". A row of them stands below the search, and taking one puts its word into it.
_Avoid_: card, hand (a row of ideas was a hand of cards once)

**Top games**
The best of whatever somebody chooses, in order, with the best game of each year. The other two orders are the most popular and the newest. Only a game with a complete score has a place among the best. In the code it is `charts`.
_Avoid_: charts, ranking, leaderboard, top list, results

**Place in Top games**
A game's number in one of these lists, counted from its top. It is not the `rank`, which only sorts and is never shown.

**Way back**
What leads from a game's page to where somebody opened it: the game's own cover, with an arrow and the name of that place above it. Whoever comes from outside gets the place where the game hangs on the planet. Two old files called `way-back.ts` are about other things: signing in, and the start of "For you".

**Row**
The covers that hang beside a game where somebody found it, behind the words of its page. At rest only slivers of them are seen.
_Avoid_: strip (the versions and mods of a game stand in one)

**Planet**
All games with a fingerprint and a cover as one ball, alike ones side by side. It is what "All games" opens with.
_Avoid_: globe, map (the map is the file that says where each cover hangs)

**Place**
Where a game hangs on the planet. It gets one when its fingerprint is there, and keeps it.

**Region**
A part of the planet with a name, such as "Open worlds". The name says what the games there have more of than others.

**Line**
Where somebody asks on the two planets and in Top games: a field for words and some choices in one row, on the lower edge of the window. On a planet it ends with the number of games that are left.
The field in the header is no line: it leads to one game by its name, from every page.
_Avoid_: search bar, filter bar

**Planet of words**
All words for games as one ball, related ones side by side, each with a tower of covers. It is what the start page opens with, and "By feel" in the header.
_Avoid_: moons, word cloud

**Tower**
The best covers of a word, standing on it at the edge of the planet of words. Open, it has fifteen.

**Wall of a word**
All covers of a word as rows around the planet, the nearest one can come to it. It goes round: after the last game the first one comes again.

**Moon**
A word that somebody has kept in the sky of the planet of words. Two that are one show what both have in common.

**Echo**
The word that waits in the sky for a moment after somebody has left its wall. Caught, it becomes a moon.

**Veil**
Starlings, or a sleeping eye in Top games, on a cover that would give an ending away.
_Avoid_: spoiler tag, blur

**Sheet**
One picture with the covers of many neighbours on the planet.

**Riddle**
Six cards about one well-known game and five covers, on "Which game is it?". Somebody turns the cards over until they know which game it is.
_Avoid_: quiz, puzzle (a puzzle is something that games have)

**Round**
One riddle as somebody plays it. Its address is a deck and a number in it.

**Area**
One of seven parts of what somebody looks for in a game. Six say what it feels like: mood, action, brains, building, story and world. The seventh, "For when", says when and for whom, and stands only on the planet of words and in the panel of the line. Each has a color and a sign. It sorts words for the eye and has no part in how alike two games are.

**Group**
Between 8 and about 45 related words in one area, such as "Horror" or "City and empire". It has a name, a drawn sign and an address, and is only there for the eye.
_Avoid_: category

**Own word**
A word on a game's page for what it feels like. It stands in the column of its area.
_Avoid_: tag

**Brick**
The place of one cover on a wall.

**Note**
A line below a cover that says why the game is there: what it shares with another game, what it has of the words in a search by feel, why it fits somebody, or the other name that a search found it by.
