/**
 * The words that say something to a person choosing a game, for the traits
 * that two games can share.
 *
 * IGDB has about 10,000 keywords. Most of them note a detail ("british
 * accent", "infinite spawn"), and the rarer they are, the more they seem to
 * tell. So only a keyword that is listed here is a reason to suggest a game.
 * The list was made in December 2026 from the 3,800 most used keywords, which
 * cover 98 % of all their uses.
 *
 * On the left is what a page calls the trait. On the right are the other
 * spellings IGDB has for it. The word on the left counts as one too.
 */
type Words = Record<string, string>;

function split(list: string): string[] {
  return list.split(", ").filter(Boolean);
}

/** How a game plays. */
const PLAY: Words = {
  // Shooting
  "shoot 'em up": "shoot'em up, shootemup, shmup, stg, scrolling shooter, horizontal shooter, vertical shooter, space shooter, fixed shooter, caravan shooter, shoot the core",
  "bullet hell": "danmaku, manic shooter, bullet grazing",
  "bullet heaven": "survivors like, vampire survivors, horde survival, auto-shooter",
  "twin-stick shooter": "twin stick, twin stick control",
  "run and gun": "",
  "rail shooter": "on-rails, light gun, shooting gallery",
  "first-person shooter": "first person shooter, multiplayer fps",
  "third-person shooter": "",
  "top-down shooter": "top down shooter",
  "boomer shooter": "",
  "looter shooter": "",
  "arena shooter": "",
  "movement shooter": "",
  "extraction shooter": "extraction, extraction horror",
  "tactical shooter": "",
  "squad tactics": "squad based shooter, squad based, squad",
  "cover shooter": "cover system",
  "sniping": "sniper",
  // Fighting
  "2D fighting": "2d fighter",
  "3D fighting": "3d fighter",
  "platform fighter": "platform fighting",
  "brawler": "",
  "stylish action": "character action, spectacle fighter",
  "swordplay": "sword fighting, sword fight",
  "wrestling": "professional wrestler, wrestling game, lucha libre, wwe championship, wrestlemania",
  "boxing": "boxer",
  "parrying": "",
  // Jumping and moving
  "2D platformer": "",
  "3D platformer": "3d platform",
  "precision platformer": "precision platforming, technical platformer, kaizo",
  "puzzle platformer": "physics-based platformer",
  "cinematic platformer": "",
  "collectathon": "",
  "metroidvania": "metroidbrainia",
  "endless runner": "infinite runner, runner, auto runner",
  "rage game": "rage platformer, foddian",
  "parkour": "acrobatics, first-person platforming",
  "climbing": "rock climbing, wall climbing",
  "grappling hook": "grapple",
  // Role-playing
  "action RPG": "action-rpg, arpg, action adventure rpg",
  "turn-based RPG": "",
  "tactical RPG": "tactical rpg ( trpg ), trpg, srpg, strategy rpg",
  "JRPG": "japanese rpg",
  "CRPG": "western rpg",
  "party-based RPG": "party-based, party-based combat, party system",
  "soulslike": "souls as currency",
  "dungeon crawler": "dungeon crawling, drpg, blobber",
  "mystery dungeon": "",
  "roguelike": "roguelite, rougelike, rougelite, roguelike horror, roguelike platform",
  "action roguelike": "action roguelite",
  "traditional roguelike": "",
  "roguelike deck-builder": "roguelike deckbuilder",
  "permadeath": "",
  "loot hunting": "loot, loot gathering, looter, diablo-like",
  "creature collecting": "creature collector, creature collection, monster capturing, monster catching, monster tamer, monster taming, monster collector, pokemon clone",
  "tabletop RPG rules": "based on - tabletop rpg, dungeons & dragons",
  "moral choices": "moral decisions, choices matter, choice matters, meaningful choices, many choices, choice and consequence, choose your own adventure, dialogue choice, timed choices",
  "branching story": "branching storyline, branching plot, branching narrative, branching paths, multiple storylines, multiple routes",
  "multiple endings": "bad endings with story",
  // Strategy and combat with thought
  "turn-based combat": "turn-based",
  "turn-based tactics": "tactical turn-based combat",
  "real-time tactics": "real time tactics",
  "real-time combat with pause": "pausable real time combat",
  "auto battler": "autobattler, auto chess, autochess, auto-battle",
  "tower defense": "base defense",
  "grand strategy": "",
  "space strategy": "",
  "wargame": "",
  "god game": "",
  // Cards, boards and luck
  "deck-building": "deck building, deckbuilding, deckbuilder",
  "card battles": "card battler, card based combat, strategy card",
  "collectible cards": "collectible card game, collecting card game - ccg, trading card game, tcg, card collection",
  "classic card games": "playing cards, blackjack",
  "solitaire": "klondike",
  "poker": "",
  "hanafuda": "hanafuda card games",
  "board game": "based on - board game, tabletop, boardgames, boardgame adaptation, digital board game",
  "chess": "chess puzzle",
  "mahjong": "",
  "mahjong solitaire": "",
  "shogi": "",
  "Go": "",
  "reversi": "othello",
  "checkers": "",
  "backgammon": "",
  "dominoes": "domino",
  "dice": "dice game, dice rolls",
  "casino games": "casino, gambling, gambling simulation, slot machine, slots, russian roulette",
  "pachinko": "pachislot",
  "game show": "futuristic game show",
  // Puzzles
  "match 3": "match 3 game, match three, match 4, match 2, tile matching, block matching",
  "merging things": "merge, merge game, suika game, suika, tile merger, 2048 clone",
  "falling blocks": "tetris, tetris clone, falling sequence, puyo puyo, puzzle bobble",
  "block puzzle": "blocks",
  "brick breaking": "block-breaking, brick breaker, breakout, breakout/arkanoid clone, brick game",
  "box-pushing puzzles": "sokoban, sokoban-like",
  "logic puzzles": "logic puzzle, logic, deduction, grid-based puzzles",
  "nonograms": "nonogram, picross, picture-based logic-puzzle",
  "sudoku": "",
  "jigsaw puzzles": "jigsaw puzzle",
  "sliding puzzles": "sliding puzzle",
  "crosswords": "crossword puzzles",
  "word game": "word puzzle, word search, words, wordle, wordle clone, scrabble, hangman",
  "physics puzzles": "",
  "environmental puzzles": "",
  "hidden objects": "hidden object, i spy",
  "spot the difference": "",
  "minesweeper": "",
  "memory game": "memory",
  "maze": "labyrinth",
  "maze chase": "maze crawler, pac-man clone, pacman",
  "escape room": "escape game",
  "spotting anomalies": "anomaly hunt, anomaly game",
  "mathematics": "math, math games, numbers",
  "riddles": "",
  // Stories and talk
  "audio game": "audio based",
  "text adventure": "interactive fiction, text-based, text-based adventure, graphical interactive fiction, multiple-choice interactive fiction, text adventures with illustrations, text parser",
  "interactive movie": "full motion video, fmv, live action, live-action cutscene",
  "walking simulator": "",
  "dating sim": "dating simulation, dating",
  "otome": "",
  "kinetic novel": "",
  "raising sim": "raising simulation",
  "solving crimes": "detective, private detective, detective mystery, detective investigation, investigation, investigations, crime solving, interrogation, forensics, sherlock holmes",
  "murder mystery": "",
  "social deduction": "among us",
  "hide and seek": "prop hunt",
  // Building and running things
  "city building": "city builder, town building, city building game",
  "base building": "settlement building, base management",
  "colony building": "colony simulator, colony simulation, colony builder",
  "building": "builder, construction, building simulation, house building",
  "crafting": "",
  "survival crafting": "open world survival craft, crafting survival",
  "resource management": "",
  "automation": "factory, factory simulation, logistics",
  "mining": "digging, space mining",
  "terraforming": "",
  "tycoon": "business simulation, business simulator",
  "management": "managment, managerial, management sim",
  "shop keeping": "shop management, shop keeper, shopkeeper, shop simulator, shop life simulator, store management, store simulator, supermarket simulator, supermarket",
  "running a restaurant": "restaurant management, restaurant, cafe",
  "hotel management": "",
  "dungeon management": "",
  "sports management": "sports manager, football manager, soccer manager",
  "trading": "trade and economics, merchants, commerce, supply and demand, buy and sell, stock exchange",
  "political simulation": "",
  "farming": "farming simulator, farm, agriculture",
  "gardening": "garden",
  "cooking": "cooking simulation, chef",
  "fishing": "bass fishing",
  "hunting": "",
  "monster hunting": "monster hunter, vampire hunter, demon hunter",
  "life sim": "life simulation, life simulator, social simulation",
  "virtual pet": "virtual pet simulation, vpet, digital pet, pet raising, tamagotchi",
  "job simulator": "occupational simulation",
  "decorating": "decoration, decorate, interior design, renovation",
  "cleaning and tidying": "cleaning, tidy up, organizing, sorting, sorting game",
  "dress-up": "fashion",
  "idle game": "idle, idler, incremental, incremental game, clicker, clicker game, semi-active idle, idle shooter",
  "inventory puzzles": "inventory management",
  "time management": "",
  // Driving, flying and sailing
  "racing sim": "racing simulator, automobile sim",
  "arcade racing": "arcade racers, arcade driving physics",
  "kart racing": "go-kart, kart",
  "street racing": "illegal racing",
  "off-road driving": "off-road racing, off-roading, rally, motocross, monster truck",
  "futuristic racing": "anti-gravity racing",
  "combat racing": "",
  "drifting": "",
  "motorsports": "race cars, grand prix, car racing",
  "driving": "",
  "boat racing": "",
  "horse racing": "",
  "motorbikes": "motorcycle",
  "car chases": "police chase, car chase",
  "vehicle combat": "vehicular combat, car battle",
  "tank battles": "tank, tank combat, tank game, tank simulator",
  "truck driving": "truck simulator, trucks",
  "bus driving": "bus simulation",
  "trains": "train simulator, railroad simulation",
  "flight sim": "flight simulator, flight simulation",
  "air combat": "combat flight simulator, airplane combat",
  "space combat": "space battle, space battles, space warfare",
  "space sim": "space simulation, spaceship customization",
  "sailing": "ship simulator",
  "naval combat": "naval warfare, naval, battleship, sea battles, ship deck battle",
  // Sports
  "soccer": "",
  "American football": "nfl, national football league",
  "basketball": "nba, national basketball association, street basketball",
  "baseball": "major league baseball",
  "ice hockey": "national hockey league",
  "golf": "golf simulator, disc golf",
  "mini golf": "minigolf",
  "tennis": "",
  "table tennis": "",
  "volleyball": "beach volleyball",
  "bowling": "",
  "billiards": "pool, snooker, billiards game",
  "digital pinball": "pinball machine",
  "cricket": "",
  "rugby": "",
  "dodgeball": "",
  "darts": "dart",
  "archery": "",
  "cycling": "bicycling, biking, bicycle, bmx",
  "skateboarding": "skating",
  "snowboarding": "",
  "skiing": "alpine skiing",
  "winter sports": "ice skating, curling",
  "surfing": "",
  "Olympic sports": "olympics, summer olympics",
  "extreme sports": "stunts",
  "future sport": "",
  "fitness": "exercise, fitness game, real world fitness, workout, yoga",
  // Music, making things and the rest
  "rhythm": "rhythm game, music and rhythm, music based",
  "karaoke": "singing",
  "dancing": "dance mat",
  "playing guitar": "guitar playing, guitar hero",
  "making music": "music creation",
  "drawing": "painting, coloring, coloring book",
  "photography": "",
  "programming": "coding",
  "typing": "typing game",
  "hacking": "hacking simulator, hacker",
  "minigames": "minigame, minigame collection, micro games, fast mini-games, mini game",
  "level editor": "in-game map editor, level creation, user generated content",
  "time manipulation": "time rewind, time stopping",
  "bullet time": "slow-motion",
  "time loop": "groundhog day scenario",
  "portals": "",
  "gravity tricks": "gravity control",
  "playing with physics": "physics, physics-based, physics manipulation",
  "destruction": "destructible environment",
  "waves of enemies": "horde mode, endless waves, wave attack, survival mode, horde",
  "boss rush": "",
  "heists and theft": "heist, theft, robbery, thief",
  "immersive sim": "",
  "asymmetric multiplayer": "asymmetric gameplay, asymmetrical, asymmetrical survival horror",
  "augmented reality": "geolocation",
  "streamers join in": "games to interact with your stream chat, chat interaction, twitch integration, twitch plays",
  // Fear
  "survival horror": "",
  "psychological horror": "",
  "cosmic horror": "lovecraftian, eldritch horror, h. p. lovecraft, h.p.lovecraft, cthulhu",
  "mascot horror": "",
  "analog horror": "found footage, vhs, videotape",
  "body horror": "",
  "ghost hunting": "ghost hunter, ghostbusting, exorcism",
};

/** What a game is about: its world, its time and who lives in it. */
const SUBJECT: Words = {
  "zombies": "zombie, zombie survival, zombie shooter, zombie apocalypse, zombie virus, nazi zombies",
  "vampires": "vampire, dracula, vampirism, castlevania",
  "werewolves": "werewolf, lycanthropy",
  "ghosts": "ghost, spirits, poltergeist",
  "haunted houses": "haunted house, haunted",
  "demons": "demon, demon invasion, hell, devil",
  "the undead": "undead, undead invasion, skeletons, skeleton",
  "witches": "witch",
  "the paranormal": "paranormal, supernatural, supernatural mystery, occult",
  "the Backrooms": "the backrooms, backrooms",
  "liminal spaces": "liminal space, dreamcore",
  "SCP": "",
  "creepypasta": "slender, slender man, siren head",
  "giant monsters": "kaiju, godzilla",
  "dinosaurs": "dinosaur riding, tyrannosaurus rex",
  "prehistoric times": "prehistoric, caveman, stone age",
  "dragons": "dragon, dragon riding",
  "fairies": "fairy",
  "mermaids": "mermaid",
  "aliens": "alien, alien world, ufo, xenomorph",
  "alien invasion": "alien attack, alien abduction",
  "robots": "robot, androids, robot protagonist",
  "mechs": "mech, mecha, robot combat",
  "space": "outer space, spaceship, spaceships, space ship, space ships, astronaut, space station, moon, planet",
  "space exploration": "space travel, space flight, space adventure",
  "Mars": "",
  "cyberpunk": "cyberpunk rpg, transhumanism",
  "steampunk": "dieselpunk",
  "airships": "airship",
  "the end of the world": "post-apocalyptic, apocalypse, apocalyptic, nuclear fallout, wasteland, nuclear holocaust, armageddon, end of the world",
  "dystopia": "dystopian, dystopian future",
  "time travel": "time machine, time paradox",
  "parallel worlds": "alternate reality, alternate dimensions, dimension travel, alternative universe",
  "another world": "isekai",
  "alternate history": "alternative history",
  "dark fantasy": "dark fantasy adventure",
  "sword and sorcery": "sword & sorcery, sword sorcery, high fantasy",
  "urban fantasy": "contemporary fantasy",
  "magic": "wizards, magician, mages, spellcaster, spell caster, spells",
  "alchemy": "potion, potions",
  "magical girls": "magical girl",
  "fairy tales": "fairytale, based on - fairy tale, based on - folk tale, cinderella, little red riding hood, storybook",
  "Alice in Wonderland": "alice in wonderland",
  "folklore": "slavic folklore, brazilian folklore, urban legends",
  "mythology": "gods, goddess",
  "Greek mythology": "greek mythology, hercules, ancient greece",
  "Norse mythology": "norse mythology, viking mythology, nordic mythology, norse",
  "Japanese folklore": "youkai, yokai, japanese mythology, japanese folklore",
  "King Arthur": "king arthur",
  "vikings": "",
  "medieval times": "medieval, medieval fantasy, middle ages, middle ages europe, knights",
  "samurai": "feudal japan, sengoku period, edo era",
  "ninjas": "ninja",
  "ancient Egypt": "ancient egypt, egypt, egyptian mythology",
  "ancient Rome": "ancient rome, roman empire, rome, gladiators",
  "ancient China": "ancient china, historical china, wuxia",
  "the Three Kingdoms": "romance of the three kingdoms",
  "the Wild West": "western, wild west, cowboys",
  "pirates": "pirate, undead pirates",
  "treasure hunting": "treasure hunt, treasure hunter, tomb raiding, archeology",
  "World War I": "world war i - ww1",
  "World War II": "world war ii - ww2, nazis",
  "the Cold War": "cold war, soviet union, soviet russia",
  "the Vietnam War": "vietnam war, vietnam",
  "modern military": "modern warfare, military, special forces, navy seals, united states army",
  "future war": "futuristic warfare",
  "spies": "espionage, spy, secret agent, double agent, james bond, agents",
  "assassins": "assassin, assassination",
  "crime": "",
  "organized crime": "mafia, italian mafia, yakuza, gangster, gangs",
  "police work": "police, cops, swat, police simulator",
  "firefighters": "firefighter",
  "prison escape": "prison, escaping imprisonment",
  "medicine": "medical, doctor, hospital, nurse, surgery in game",
  "politics": "political, political thriller",
  "superheroes": "superhero, super hero, superman, batman, spider-man, comic book character",
  "superpowers": "psychic abilities, telekinesis, psychics",
  "martial arts": "kung fu, karate, taekwondo",
  "underwater worlds": "underwater, underwater gameplay, ocean, aquatic, scuba diving, diving",
  "submarines": "submarine",
  "desert islands": "castaway, islands, island, tropical",
  "lighthouses": "lighthouse",
  "nature": "forest, woodland, ecosystem, ecological, environmental, environmentalism",
  "beekeeping": "",
  "falconry": "",
  "insects": "giant insects, bugs, ants, bug",
  "cats": "cat",
  "dogs": "dog",
  "horses": "horse riding",
  "animals": "wildlife",
  "playing as an animal": "animal protagonist, animal protagonists",
  "school life": "high school, students, college, magic school",
  "coming of age": "friendship, power of friendship",
  "everyday life": "slice of life",
  "love between men": "boys love, yaoi, bl, boy x boy romance only",
  "love between women": "girls love, yuri",
  "LGBTQ+": "lgbtq, lgbt, queer, lesbian, gay, transgender, gay protagonist, transgender protagonist, nonbinary, nonbinary protagonist",
  "mental health": "depression, mental illness, anxiety, psychological trauma",
  "dreams": "dream world, nightmares, nightmare, dreamlike",
  "memory loss": "amnesia",
  "conspiracies": "conspiracy, illuminati",
  "film noir": "noir, neo noir",
  "religion": "christianity, religious, religious themes, christian themes",
  "playing the villain": "villain protagonist, you play as the villain",
  "Christmas": "christmas, santa claus",
  "Halloween": "halloween",
  "circuses and clowns": "clowns, circus",
  "theme parks": "amusement park",
  "zoos and aquariums": "zoo, aquarium",
  "toys": "toy soldier, based on - toy, dolls",
  "rock music": "heavy metal",
  "idols": "idol, japanese idols, idol simulation",
  "streamers and VTubers": "vtuber, virtual youtuber, hololive, streamers, streamer game",
  "making games": "game development",
  "internet memes": "memes, meme, meme game, based on - memes, based on - internet phenomena",
  "the 1980s": "1980s, 80s",
  "knitting": "",
};

/** How a game looks and feels. It adds to a reason and is a weak one alone. */
const STYLE: Words = {
  "exploration": "explorable world, world exploration, exploration driven",
  "rich story": "story rich, narrative, narrative-driven, story driven, story-driven campaign, lore rich, narrative adventure, dialogue heavy, text-heavy",
  "atmosphere": "atmospheric, immersive, dark atmosphere, ambient, dark ambient",
  "cozy mood": "cozy, cosy, cozy adventure, wholesome, relaxing, chill, calm, heartwarming",
  "cute looks": "cute",
  "surreal world": "surreal, surrealism, psychedelic, weird, trippy, bizarre, absurd, surreal horror",
  "dark humor": "dark comedy, surreal comedy",
  "parody": "satire",
  "jokes about being a game": "breaking the fourth wall, metafiction, meta",
  "strong emotions": "emotional, emotional narrative, dramatic",
  "high difficulty": "difficult, challenging, hard, challenging gameplay, unforgiving",
  "speedrunning": "speedrun, speedrun mode",
  "chasing high scores": "score attack, high score, highscore",
  "competitive play": "competitive, competitve, esports, esport, ranked match",
  "PvP": "player vs player, online pvp",
  "gore": "bloody, gore system, extreme violence",
  "gothic style": "gothic, gothic horror, gothic romance",
  "realism": "realistic, realistic ballistics",
  "randomly built levels": "procedural generation, procedurally generated, randomly generated maps, randomly generated dungeons, random level generation",
  "creating a character": "character customization, customizable characters, character creation",
  "character classes": "class-based, job system, class change",
  "pixel art": "pixel graphics, pixelart, pixelated, pixels, pixel, pixel art game",
  "1-bit graphics": "1bit, 1-bit",
  "hand-drawn art": "hand-drawn, hand-animated, hand-painted, watercolor",
  "anime style": "anime, manga, based on - anime, based on - manga, anime girls",
  "comic book style": "comic book, comicbook style, comics, comic book cutscene, based on - comics",
  "low-poly look": "low-poly",
  "PlayStation 1 look": "ps1 inspired, ps1 style, haunted ps1",
  "voxel graphics": "voxel",
  "clay and stop motion": "claymation, stop motion",
  "cel-shaded look": "cel-shading",
  "ASCII graphics": "ascii",
  "minimalist style": "minimalist, minimalism, minimalistic graphics",
  "abstract style": "abstract, abstract art style, geometry",
  "retro style": "retro, retro graphics, retro styled, retro arcade, deliberately retro, old school, oldschool",
  "neon and synthwave": "synthwave, vaporwave, neon",
  "experimental": "art game, artistic, artsy",
  "animal characters": "anthropomorphism, talking animals, anthro animals, furry, kemono",
  "female protagonist": "",
  "blockchain": "nft, nft gaming, crypto, blockchain game, play to earn",
  "gacha": "gacha system",
  "fan game": "fangame, fanmade, fan project",
  "ROM hack": "rom hack",
  "Pokémon fan game": "pokemon fangame, pokemon rom hack",
  "Mario fan game": "mario fangame, super mario bros rom hack",
  "Sonic fan game": "sonic fangame, sonic rom hack, sonic hacking contest 2024",
  "Touhou fan game": "touhou fangame, touhou project",
  "Five Nights at Freddy's fan game": "fnaf fangame",
  "Yume Nikki fan game": "yume nikki fangame",
  "Undertale fan game": "undertale fangame",
};

/**
 * Genres, themes, modes and perspectives. They have a shorter name here where
 * IGDB's reads badly in a sentence, and the keywords that mean the same.
 */
const FACTS: Record<string, { label?: string; worth?: Worth; keywords?: string }> = {
  // Too many games of too many kinds are one of these for it to mean something that two are.
  "genre:Adventure": { worth: "general", keywords: "action-adventure" },
  "genre:Arcade": { worth: "general" },
  "genre:Simulator": { worth: "general" },
  "genre:Strategy": { worth: "general" },
  "theme:Action": { worth: "general" },
  "theme:Non-fiction": { worth: "general" },
  "mode:Multiplayer": { worth: "general" },
  "perspective:First person": { worth: "general" },
  "perspective:Third person": { worth: "general" },
  "perspective:Bird view / Isometric": { worth: "general" },
  "perspective:Side view": { worth: "general" },
  // Any game with much to read or to hear.
  "perspective:Text": { worth: "general" },
  "perspective:Auditory": { worth: "general" },

  "genre:Card & Board Game": { label: "card and board games" },
  "genre:Hack and slash/Beat 'em up": { label: "hack and slash" },
  "genre:Music": { label: "music", keywords: "musical" },
  "genre:Platform": { label: "platformer" },
  "genre:Puzzle": { label: "puzzles" },
  "genre:Quiz/Trivia": { label: "quizzes", keywords: "trivia game, quiz game, trivia battle" },
  "genre:Real Time Strategy (RTS)": { label: "real-time strategy" },
  "genre:Role-playing (RPG)": { label: "role-playing" },
  "genre:Sport": { label: "sports" },
  "genre:Tactical": { label: "tactics" },
  "genre:Turn-based strategy (TBS)": { label: "turn-based strategy", keywords: "turn based strategy" },
  "genre:MOBA": { keywords: "multiplayer online battle arena" },
  "genre:Visual Novel": { keywords: "sound novel" },

  "theme:4X (explore, expand, exploit, and exterminate)": { label: "4X strategy", worth: "play" },
  "theme:Business": { label: "business" },
  "theme:Comedy": { label: "comedy", keywords: "funny, humor, humour, silly, goofy" },
  "theme:Drama": { label: "drama" },
  "theme:Educational": { label: "learning", keywords: "education, edutainment, learning, language learning" },
  "theme:Historical": { label: "history", keywords: "historical events, historical fiction" },
  "theme:Horror": { label: "horror", keywords: "creepy, scary, spooky, horror games, first person horror, atmospheric horror" },
  "theme:Kids": { label: "made for children", keywords: "family friendly, kid friendly, kids game" },
  "theme:Mystery": { label: "mystery" },
  "theme:Open world": { label: "open world", worth: "play", keywords: "semi open world, free roam, open world adventure" },
  "theme:Party": { label: "party game", worth: "play", keywords: "party games, online party game" },
  "theme:Romance": { label: "romance", keywords: "love story, love triangle" },
  "theme:Sandbox": { label: "sandbox", worth: "play" },
  "theme:Science fiction": { label: "science fiction", keywords: "futuristic, space opera" },
  "theme:Stealth": { label: "stealth", worth: "play", keywords: "shadow stealth, active stealth" },
  "theme:Survival": { label: "survival", worth: "play", keywords: "survival management, survival rpg" },
  "theme:Thriller": { label: "thriller", keywords: "psychological, psychological thriller, suspense" },
  "theme:Warfare": { label: "war", keywords: "war" },

  "mode:Co-operative": {
    label: "co-op",
    keywords: "online co-op, online coop, local co-op, couch co-op, coop, 4 player co-op, co-op campaign, asymmetric co-op, friendslop",
  },
  "mode:Split screen": { label: "split screen", worth: "style", keywords: "split-screen multiplayer" },
  "mode:Massively Multiplayer Online (MMO)": {
    label: "MMO",
    keywords: "massively multiplayer, online mmorpg, indie mmorpg, browser mmorpg, discontinued mmo, classless mmo",
  },
  "mode:Battle Royale": { label: "battle royale", keywords: "battle royales" },

  "perspective:Virtual Reality": { label: "virtual reality", keywords: "vr only, vr experience, virtual reality experience" },
};

/**
 * What a well-known game has somewhere: a dart board, a cat, a lake to dive
 * in. Such a game can have hundreds of keywords. Only a game with few of them
 * is about its dart board.
 */
const SCENERY = new Set(
  split(
    "airship, alchemy, amusement park, ancient greece, animals, another world, ants, aquarium, archery, armageddon, " +
      "blackjack, blocks, boxer, bug, bugs, building, buy and sell, car chase, casino, castaway, cat, cats, christianity, " +
      "circus, climbing, clowns, commerce, construction, cops, cricket, dancing, dart, darts, decorate, devil, digging, " +
      "diving, doctor, dog, dogs, dolls, dragon, dragons, dreams, fairy, farm, fishing, forest, gambling, gangs, garden, " +
      "geometry, ghost, ghosts, giant insects, goddess, gods, grapple, gravity control, guitar playing, hacking, heavy metal, " +
      "hell, hide and seek, horse riding, horses, hospital, hunting, insects, interior design, island, islands, karate, " +
      "kung fu, labyrinth, lighthouse, magician, maze, memory, merchants, mermaid, military, minigame, minigames, mining, " +
      "moon, motorcycle, nature, nightmare, nightmares, nurse, ocean, parallel worlds, photography, planet, playing cards, " +
      "police, pool, portals, potion, potions, prison, religion, religious, restaurant, robbery, robot, robots, rock music, " +
      "scuba diving, singing, skeleton, skeletons, slot machine, space ship, space ships, space station, spaceship, " +
      "spaceships, spells, spirits, squad, stunts, submarine, sword fight, tank, terraforming, theft, thief, trading, " +
      "treasure hunt, trains, trucks, tyrannosaurus rex, ufo, underwater, underwater gameplay, videotape, wizards, woodland, yoga",
  ),
);

/** What says nothing at all about a game: how big its studio is, and that it can be played alone. */
const SILENT = new Set(["genre:Indie", "mode:Single player"]);

/**
 * What a trait already says besides itself, and what that says in turn. A game
 * with it has these too, even if nobody entered them, and a reason names only
 * the most specific.
 */
const COVERS: Record<string, string> = {
  "shoot 'em up": "genre:Shooter",
  "bullet hell": "shoot 'em up",
  "bullet heaven": "waves of enemies",
  "twin-stick shooter": "genre:Shooter",
  "run and gun": "genre:Shooter",
  "rail shooter": "genre:Shooter",
  "first-person shooter": "genre:Shooter",
  "third-person shooter": "genre:Shooter",
  "top-down shooter": "genre:Shooter",
  "boomer shooter": "first-person shooter, retro style",
  "looter shooter": "genre:Shooter, loot hunting",
  "arena shooter": "genre:Shooter",
  "movement shooter": "genre:Shooter",
  "extraction shooter": "genre:Shooter",
  "tactical shooter": "genre:Shooter, genre:Tactical",
  "cover shooter": "genre:Shooter",
  "2D fighting": "genre:Fighting",
  "3D fighting": "genre:Fighting",
  "platform fighter": "genre:Fighting",
  "brawler": "genre:Hack and slash/Beat 'em up",
  "stylish action": "genre:Hack and slash/Beat 'em up",
  "boxing": "genre:Sport",
  "wrestling": "genre:Sport",
  "2D platformer": "genre:Platform",
  "3D platformer": "genre:Platform",
  "precision platformer": "genre:Platform, high difficulty",
  "puzzle platformer": "genre:Platform, genre:Puzzle",
  "cinematic platformer": "genre:Platform",
  "collectathon": "genre:Platform",
  "metroidvania": "genre:Platform, exploration",
  "action RPG": "genre:Role-playing (RPG)",
  "turn-based RPG": "genre:Role-playing (RPG), turn-based combat",
  "tactical RPG": "genre:Role-playing (RPG), turn-based tactics",
  "JRPG": "genre:Role-playing (RPG)",
  "CRPG": "genre:Role-playing (RPG)",
  "party-based RPG": "genre:Role-playing (RPG)",
  "dungeon crawler": "genre:Role-playing (RPG)",
  "mystery dungeon": "roguelike, dungeon crawler",
  "roguelike": "randomly built levels, permadeath",
  "action roguelike": "roguelike",
  "traditional roguelike": "roguelike",
  "roguelike deck-builder": "roguelike, deck-building, card battles",
  "tabletop RPG rules": "genre:Role-playing (RPG)",
  "turn-based tactics": "genre:Tactical, genre:Turn-based strategy (TBS)",
  "real-time tactics": "genre:Tactical",
  "genre:Turn-based strategy (TBS)": "turn-based combat",
  "genre:Visual Novel": "rich story",
  "genre:MOBA": "competitive play",
  "deck-building": "genre:Card & Board Game",
  "card battles": "genre:Card & Board Game",
  "collectible cards": "genre:Card & Board Game",
  "classic card games": "genre:Card & Board Game",
  "solitaire": "classic card games",
  "poker": "classic card games, casino games",
  "hanafuda": "genre:Card & Board Game",
  "board game": "genre:Card & Board Game",
  "chess": "board game",
  "mahjong": "genre:Card & Board Game",
  "mahjong solitaire": "mahjong",
  "shogi": "board game",
  "Go": "board game",
  "reversi": "board game",
  "checkers": "board game",
  "backgammon": "board game",
  "game show": "genre:Quiz/Trivia",
  "match 3": "genre:Puzzle",
  "merging things": "genre:Puzzle",
  "falling blocks": "block puzzle",
  "block puzzle": "genre:Puzzle",
  "box-pushing puzzles": "logic puzzles",
  "logic puzzles": "genre:Puzzle",
  "nonograms": "logic puzzles",
  "sudoku": "logic puzzles, mathematics",
  "jigsaw puzzles": "genre:Puzzle",
  "sliding puzzles": "genre:Puzzle",
  "crosswords": "word game",
  "word game": "genre:Puzzle",
  "physics puzzles": "genre:Puzzle, playing with physics",
  "environmental puzzles": "genre:Puzzle",
  "hidden objects": "genre:Puzzle",
  "spot the difference": "genre:Puzzle",
  "minesweeper": "logic puzzles",
  "memory game": "genre:Puzzle",
  "maze chase": "maze",
  "escape room": "genre:Puzzle",
  "text adventure": "perspective:Text, rich story",
  "dating sim": "theme:Romance",
  "otome": "theme:Romance",
  "kinetic novel": "genre:Visual Novel",
  "solving crimes": "theme:Mystery, crime",
  "murder mystery": "theme:Mystery, crime",
  "moral choices": "branching story",
  "survival crafting": "theme:Survival, crafting, theme:Open world",
  "city building": "building",
  "base building": "building",
  "colony building": "base building",
  "tycoon": "theme:Business, management",
  "shop keeping": "theme:Business, management",
  "running a restaurant": "theme:Business, management",
  "hotel management": "theme:Business, management",
  "dungeon management": "management",
  "sports management": "genre:Sport, management",
  "resource management": "management",
  "trading": "theme:Business",
  "racing sim": "genre:Racing, realism",
  "arcade racing": "genre:Racing",
  "kart racing": "genre:Racing",
  "street racing": "genre:Racing",
  "motorsports": "genre:Racing",
  "futuristic racing": "genre:Racing, theme:Science fiction",
  "combat racing": "genre:Racing, vehicle combat",
  "boat racing": "genre:Racing",
  "horse racing": "genre:Racing, horses",
  "space combat": "space",
  "space sim": "space",
  "space strategy": "space",
  "space exploration": "space, exploration",
  "space": "theme:Science fiction",
  "Mars": "space",
  "naval combat": "sailing",
  ...Object.fromEntries(
    ["soccer", "American football", "basketball", "baseball", "ice hockey", "golf", "tennis", "table tennis", "volleyball",
      "bowling", "billiards", "cricket", "rugby", "dodgeball", "darts", "cycling", "skateboarding", "extreme sports",
      "winter sports", "surfing", "Olympic sports", "future sport"].map((sport) => [sport, "genre:Sport"]),
  ),
  "mini golf": "golf",
  "snowboarding": "winter sports, extreme sports",
  "skiing": "winter sports",
  "digital pinball": "genre:Pinball",
  "rhythm": "genre:Music",
  "karaoke": "rhythm",
  "dancing": "rhythm",
  "playing guitar": "rhythm",
  "making music": "genre:Music",
  "survival horror": "theme:Horror, theme:Survival",
  "psychological horror": "theme:Horror, theme:Thriller",
  "cosmic horror": "theme:Horror",
  "mascot horror": "theme:Horror",
  "analog horror": "theme:Horror",
  "body horror": "theme:Horror",
  "ghost hunting": "ghosts",
  "zombies": "the undead",
  "ghosts": "the paranormal",
  "haunted houses": "ghosts, theme:Horror",
  "the Backrooms": "liminal spaces, theme:Horror",
  "SCP": "theme:Horror, the paranormal",
  "creepypasta": "theme:Horror",
  "alien invasion": "aliens, theme:Science fiction",
  "mechs": "robots, theme:Science fiction",
  "cyberpunk": "theme:Science fiction, dystopia",
  "steampunk": "theme:Science fiction",
  "time loop": "time travel",
  "dark fantasy": "theme:Fantasy",
  "sword and sorcery": "theme:Fantasy, magic",
  "urban fantasy": "theme:Fantasy",
  "another world": "theme:Fantasy, parallel worlds",
  "magical girls": "magic",
  "Alice in Wonderland": "fairy tales",
  "Greek mythology": "mythology",
  "Norse mythology": "mythology",
  "King Arthur": "medieval times",
  "samurai": "theme:Historical",
  "ancient Egypt": "theme:Historical",
  "ancient Rome": "theme:Historical",
  "ancient China": "theme:Historical",
  "the Three Kingdoms": "ancient China",
  "World War I": "theme:Warfare, theme:Historical",
  "World War II": "theme:Warfare, theme:Historical",
  "the Cold War": "theme:Historical",
  "the Vietnam War": "theme:Warfare, theme:Historical",
  "modern military": "theme:Warfare",
  "future war": "theme:Warfare, theme:Science fiction",
  "organized crime": "crime",
  "dark humor": "theme:Comedy",
  "parody": "theme:Comedy",
  "love between men": "LGBTQ+, theme:Romance",
  "love between women": "LGBTQ+, theme:Romance",
  "competitive play": "PvP",
  ...Object.fromEntries(
    ["Pokémon", "Mario", "Sonic", "Touhou", "Five Nights at Freddy's", "Yume Nikki", "Undertale"].map((name) => [
      `${name} fan game`, "fan game",
    ]),
  ),
};

/**
 * How much a trait tells about a game: how it plays, what it's about, how it
 * feels, or next to nothing. The last kind helps to rank but is never named.
 */
export type Worth = "play" | "subject" | "style" | "general";

export type TermKind = "genre" | "theme" | "mode" | "perspective" | "keyword";

export interface Meaning {
  /** What a page calls it, within a sentence. */
  label: string;
  worth: Worth;
  /** What it already says, directly or not. */
  covers: Meaning[];
}

const byLabel = new Map<string, Meaning>();
/** By the kind and name of the term at IGDB. */
const byTerm = new Map<string, Meaning>();

const termKey = (kind: string, name: string): string => (kind === "keyword" ? `keyword:${name.toLowerCase()}` : `${kind}:${name}`);

function define(label: string, worth: Worth, keys: string[]): Meaning {
  if (byLabel.has(label)) throw new Error(`"${label}" is in the vocabulary twice.`);
  const meaning: Meaning = { label, worth, covers: [] };
  byLabel.set(label, meaning);
  for (const key of keys) {
    const other = byTerm.get(key);
    if (other && other !== meaning) throw new Error(`"${key}" stands for "${other.label}" and for "${label}".`);
    byTerm.set(key, meaning);
  }
  return meaning;
}

for (const [worth, words] of [["play", PLAY], ["subject", SUBJECT], ["style", STYLE]] as const) {
  for (const [label, spellings] of Object.entries(words)) {
    define(label, worth, [label, ...split(spellings)].map((word) => termKey("keyword", word)));
  }
}
for (const [fact, { label, worth, keywords = "" }] of Object.entries(FACTS)) {
  defineFact(fact, label, worth, split(keywords));
}

function defineFact(fact: string, label?: string, worth?: Worth, keywords: string[] = []): Meaning {
  const colon = fact.indexOf(":");
  return define(
    label ?? withinSentence(fact.slice(colon + 1)),
    worth ?? (fact.startsWith("theme:") ? "subject" : "play"),
    [fact, ...keywords.map((word) => termKey("keyword", word))],
  );
}

/** Genres are written like headings, such as "Visual Novel". Within a sentence only abbreviations stay large. */
function withinSentence(name: string): string {
  return name.replace(/\b[A-Z][a-z]+/g, (word) => word.toLowerCase());
}

const known = (word: string): Meaning => {
  const meaning = byLabel.get(word) ?? byTerm.get(word) ?? (word.includes(":") ? defineFact(word) : undefined);
  if (!meaning) throw new Error(`"${word}" is covered or covers something, but isn't in the vocabulary.`);
  return meaning;
};
for (const [special, covered] of Object.entries(COVERS)) known(special).covers.push(...split(covered).map(known));
for (const meaning of byLabel.values()) meaning.covers = [...allCovered(meaning)];

function allCovered(meaning: Meaning, found = new Set<Meaning>()): Set<Meaning> {
  for (const covered of meaning.covers) {
    if (found.has(covered)) continue;
    found.add(covered);
    allCovered(covered, found);
  }
  return found;
}

/** What a term of IGDB means to a person choosing a game, or null when it means nothing. */
export function meaningOf(kind: TermKind, name: string): Meaning | null {
  const key = termKey(kind, name);
  const meaning = byTerm.get(key);
  if (meaning) return meaning;
  if (kind === "keyword" || SILENT.has(key)) return null;
  // A genre or theme that IGDB adds later means what it's called, which can be something that was a keyword until then.
  const same = byLabel.get(withinSentence(name));
  if (!same) return defineFact(key);
  byTerm.set(key, same);
  return same;
}

/** Whether a keyword only tells what stands around in a game when the game has many keywords. */
export const isScenery = (keyword: string): boolean => SCENERY.has(keyword.toLowerCase());
