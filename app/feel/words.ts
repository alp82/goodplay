/**
 * What the traits of a fingerprint are called on the pages. The list's own
 * labels explain a trait to a writer, and these fit into a sentence: "more
 * puzzles", "less talk", "no gore". Every word stands after "more".
 *
 * A sign in front says how a trait is dealt as a card: `+` as more of it, `-`
 * as less of it, `x` as none of it. After the bar come other words for it.
 */
const AMOUNTS: Record<string, Record<string, string>> = {
  feel: {
    adrenaline: "+adrenaline | exciting thrill thrilling rush",
    tension: "+tension | tense suspense nervous",
    fear: "+xfear | scary scares horror frightening afraid creepy",
    unease: "+unease | uneasy eerie strange unsettling creepy weird",
    stress: "-pressure | stress stressful hectic",
    vulnerability: "feeling hunted | weak helpless vulnerable",
    power: "+power | powerful strong mighty",
    triumph: "+triumph | proud victory",
    flow: "+flow | zone trance hypnotic",
    one_more: "“one more go” | addictive compulsive",
    calm: "+calm | relaxing relaxed peaceful quiet chill soothing zen",
    coziness: "+coziness | cozy cosy snug comfy warm",
    wonder: "+wonder | awe magical amazing",
    curiosity: "+curiosity | curious",
    playfulness: "+playfulness | playful silly",
    cheerful: "+cheer | happy joyful cheerful fun",
    mayhem: "+glorious chaos | chaos chaotic mayhem",
    mischief: "+mischief | naughty prank pranks",
    over_the_top: "+madness | bombastic crazy over the top",
    order: "+tidying up | tidy order clean cleaning organize",
    attachment: "attachment | care bond",
    melancholy: "+melancholy | melancholic wistful bittersweet",
    sorrow: "+heartbreak | sad sadness cry tears tearjerker",
    hope: "+hope | hopeful uplifting",
    bleakness: "-bleakness | bleak hopeless grim depressing",
    romance: "+romance | romantic love",
    loneliness: "+loneliness | lonely alone solitude isolated",
    grandeur: "+epic scale | epic grand huge",
    nostalgia: "+nostalgia | nostalgic childhood",
    food_for_thought: "+food for thought | thoughtful philosophical deep profound",
    push_luck: "pushing your luck | risk risky greedy",
    aha: "+sudden insight | clever eureka aha smart",
    satisfying: "+small satisfactions | satisfying",
    encouraged: "+kindness to you | gentle forgiving encouraging",
    on_stage: "stardom | star stage show",
    maddening: "-rage | maddening frustrating infuriating",
    cool: "+style | cool stylish slick",
    bad_conscience: "bad conscience | guilty guilt",
  },
  humor: {
    amount: "+humor | funny humour laugh jokes hilarious comedy",
    wit: "wit | witty clever jokes",
    slapstick: "slapstick",
    absurd: "+nonsense | absurd weird surreal bizarre",
    satire: "+satire | satirical",
    parody: "parody",
    dark: "+dark humor | black humor",
    self_aware: "jokes about games | meta",
    crude: "xcrude humor | vulgar toilet",
  },
  fight: {
    amount: "+-fighting | combat fight action battle battles",
    guns: "+xguns | shooting shooter gun",
    blades: "+swordplay | swords sword blades melee",
    fists: "+fistfights | martial arts kung fu boxing fists brawl",
    bows_and_throws: "archery | bow bows arrows",
    powers: "+spells | magic powers",
    dodge_and_block: "+dodging and parrying | parry dodge souls",
    bullet_weaving: "+weaving through bullets | bullet hell",
    combos: "+combos | combo",
    quick_death: "sudden death | one hit",
    crowds: "+hordes | crowds horde",
    bosses: "+boss fights | boss bosses",
    duels: "+duels | duel",
    positioning: "cover and position",
    squad: "+a squad to lead | squad",
    armies: "+armies to command | army armies",
    holding_ground: "+holding the fort | tower defense defend",
    vehicle_combat: "+vehicle fights | tanks tank",
    giant_foes: "+giants to hunt | giant monsters",
    destruction: "+wrecking things | destruction destroy smash",
    stealth: "+sneaking | stealth sneak hide",
    supporting: "healing others | healer support",
  },
  move: {
    jumping: "+jumping | platformer jump platforms",
    climbing: "+climbing | climb",
    acrobatics: "+flowing movement | parkour acrobatics movement",
    speed: "+speed | fast quick",
    driving: "+driving | drive cars car",
    racing: "+racing | race",
    flying: "+flying | fly planes flight",
    sailing: "+sailing | sail boat boats",
    diving: "+diving | swim swimming underwater",
    riding: "riding | horse horses",
    trekking: "+long walks | walking hiking wander travel",
    exploring: "+exploring | explore exploration discovery",
    wayfinding: "finding your own way | navigation lost",
    secrets: "+secrets | hidden secret",
  },
  think: {
    spatial: "+puzzles in space | spatial",
    logic: "+puzzles | puzzle logic riddles brain",
    deduction: "+detective work | detective investigate mystery solving deduction",
    deciphering: "+codes to crack | cipher decipher code language",
    items_and_riddles: "+objects to combine | point and click adventure",
    words: "+wordplay | words spelling",
    numbers: "numbers | math maths",
    matching: "matching | match three",
    physics: "+physics tricks | physics",
    programming: "+programming | coding code automation",
    observation: "+looking closely | observation details",
    rule_discovery: "+rules to work out | experiment",
    tactics: "+tactics | tactical",
    strategy: "+strategy | strategic planning",
    optimizing: "+optimizing | efficiency optimize",
    mind_games: "mind games | bluff",
    chains: "chain reactions",
    remembering: "remembering | memory",
    catching_lies: "+lies to catch | lying liar",
  },
  make: {
    gathering: "-gathering | collect resources",
    crafting: "+-crafting | craft",
    building: "+building | build construct",
    digging: "+digging | dig mine mining",
    settlement: "+a town to run | city builder town base colony",
    farming: "+farming | farm crops harvest",
    production: "+factories | factory automation production",
    leading_people: "people to manage | management",
    business: "+a business to run | tycoon shop business",
    trading: "+trading | trade merchant",
    diplomacy: "+diplomacy | rule ruler",
    decorating: "+decorating | decorate furniture design",
    dressing_up: "+dressing up | fashion clothes outfits",
    cooking: "+cooking | cook food",
    creatures: "+creatures to raise | monsters pets pokemon collect",
    tinkering: "+machines to tinker with | tinkering vehicles contraption",
    honest_work: "+honest work | job work simulator",
    creating: "+making your own | creative create",
    caring: "+looking after someone | caring nurture",
  },
  people: {
    talking: "+-talk | conversations dialogue talking",
    persuading: "+persuading | persuade charm",
    befriending: "+friends to win | friendship friends",
    dating: "+dating | date flirt",
    companions: "+companions | party companion",
    scheming: "+intrigue | plots scheming politics",
  },
  play: {
    rhythm: "+rhythm | beat music dance",
    sport: "+sport | sports football soccer",
    tricks: "+tricks | skateboard skate stunts",
    cards: "+cards | card",
    deckbuilding: "+deck building | deckbuilder deck",
    board_game: "+board game feel | boardgame tabletop dice",
    gambling: "xgambling | casino poker",
    minigames: "+minigames | mini games",
    scripted_moments: "-button prompts | qte quick time",
    watching_it_run: "+letting it run | idle idler",
    simulating: "+the real thing | simulation simulator realistic",
    poking: "+things to poke | toy interactive",
    waiting: "+patience | fishing patient",
    pretend: "make-believe",
  },
  survive: {
    needs: "-hunger and thirst | survival food water",
    scarcity: "+scarcity | scarce resources",
    hiding: "+hiding | hide flee",
    harsh_nature: "+harsh nature | cold wilderness elements",
    pursuer: "+a hunter after you | chased stalked pursuer",
    extraction: "get in, get out | extraction loot",
  },
  controls: {
    reactions: "+-fast reactions | reflexes twitch",
    precision: "+precision | precise",
    aiming: "aiming | aim",
    multitasking: "-multitasking | juggling",
    heft: "+weight | heavy hefty",
    impact: "+punch | impact crunchy",
    physical: "+physics | ragdoll",
    clumsy: "+clumsiness | clumsy awkward",
    turn_based: "+turns | turn based",
    momentum: "+momentum",
  },
  challenge: {
    difficulty: "+-difficulty | hard difficult challenging challenge",
    harshness: "-harsh failure | punishing permadeath",
    brain: "+hard thinking | brainy smart",
    retries: "+learning by failing | dying retry",
    luck: "-luck | random chance",
    opacity: "-guesswork | cryptic obscure",
  },
  growth: {
    levels: "-levels and numbers | leveling rpg stats",
    builds: "+builds | build character",
    loot: "+-loot | looter treasure",
    new_abilities: "+new abilities | metroidvania unlock",
    across_runs: "progress between runs | meta progression",
    knowing: "+knowledge as the key | knowledge",
    collecting: "+things to collect | collect collectibles collection",
    ever_bigger: "+from small to huge | grow growing",
    technology: "technology trees | tech tree research",
    synergies: "+synergies | combo synergy",
  },
  shape: {
    open_world: "+-open world | sandbox open",
    linear: "+a straight path | linear",
    interconnected: "+places that fold back | interconnected metroidvania",
    runs: "+runs | roguelike roguelite run",
    generated: "surprise levels | procedural random",
    sandbox: "+sandbox",
    matches: "matches | match competitive",
    quests: "-errands | quests quest fetch",
    set_pieces: "+big moments | cinematic blockbuster",
    quiet_stretches: "+quiet stretches | downtime",
    daily_rhythm: "+one day at a time | daily life",
    home_base: "+a home to return to | home base",
    deadline: "-running clock | time limit deadline timer",
    endless: "endlessness | endless infinite",
    one_idea: "+one idea, taken far | minimal focused",
    dense: "+small packed world | dense compact",
  },
  freedom: {
    approach: "+ways to solve it | freedom immersive sim",
    story_choices: "+choices that matter | choices consequences decisions",
    moral_choices: "+hard choices | moral dilemma",
    role: "+playing a role | roleplay rpg",
    own_goals: "goals of your own",
    experiments: "+experiments | experiment",
    lasting_marks: "traces you leave",
    living_world: "+a living world | alive world",
    stories_happen: "+stories nobody wrote | emergent",
  },
  together: {
    against: "x+rivals | pvp versus competitive multiplayer",
    with: "+playing together | coop co-op cooperative multiplayer friends",
    teamwork: "+teamwork | team",
    deception: "+lying to friends | betrayal impostor",
    party: "+party spirit | party couch",
    shared_world: "a crowd of strangers | mmo online",
  },
  asks: {
    reading: "+-reading | text read visual novel",
    learning: "-rules to learn | complex complicated",
    grind: "x-grind | grinding grindy",
  },
  warnings: { gore: "xgore | blood bloody gory" },
  story: {
    importance: "+-story | narrative plot",
    characters: "+unforgettable people | characters",
    mystery: "+mystery | mysterious enigma",
    villain: "+a great villain | villain antagonist",
    twists: "+twists | twist surprising",
    turns_into_something_else: "+secret second game | surprise",
    lore: "+deep lore | lore background",
    told_by_places: "+stories told by places | environmental storytelling",
    cutscenes: "-cutscenes | cinematics",
    open_to_interpretation: "+open questions | ambiguous interpretation",
    unreliable: "+things you can’t trust | unreliable twist",
    knows_it_is_a_game: "+breaking the fourth wall | meta fourth wall",
    everyday: "+everyday life | slice of life ordinary",
    slow_burn: "+slow burn | slow",
    personal: "+personal stakes | intimate",
    poetic: "+poetry | poetic lyrical",
    symbolic: "symbols | allegory metaphor",
  },
  lead: { dark_lead: "+villainy | evil villain bad guy", ordinary_lead: "+ordinary people | everyman normal" },
  theme: {
    war: "+-war | military",
    crime: "+crime | criminal mafia gangster",
    politics: "+politics | power political",
    oppression: "resistance | oppression rebel",
    technology: "technology and AI | ai artificial",
    nature: "+nature | environment",
    faith: "+faith | religion gods",
    death: "+thoughts on death | death mortality",
    grief: "+grief | loss mourning",
    mind: "+the mind | psychology psychological mental",
    memory: "+memories | memory amnesia",
    identity: "identity | self",
    humanity: "+what makes us human | humanity",
    family: "+family | parents siblings",
    friendship: "+friendship | friends",
    growing_up: "+growing up | coming of age teenagers youth",
    revenge: "+revenge | vengeance",
    history: "+real history | history historical",
    art: "+art | creativity artist",
    science: "+science | scientific",
    kindness: "+kindness | kind wholesome",
    machines: "+love of machines | machines engines",
  },
  world: {
    magic: "+magic | magical fantasy wizard",
    myth: "+myths | mythology legends",
    high_tech: "future technology | scifi sci-fi futuristic",
    space: "+space | stars galaxy cosmos",
    robots: "+robots | robot mechs androids",
    after_the_end: "+the world after the end | postapocalyptic apocalypse wasteland",
    undead: "+undead | zombies zombie",
    beyond_understanding: "+cosmic horror | lovecraft eldritch",
    dreamlike: "+dream logic | dreamlike surreal dream",
    time_bends: "+bending of time | time travel loop",
    other_realities: "+other realities | parallel dimension",
    medieval: "+castles and swords | medieval knights",
    wilderness: "+wilderness | wild outdoors",
    city: "+city life | city urban",
    cartoon: "+cartoon world | cartoon",
    machines_and_steam: "+gears and steam | steampunk",
    neon_future: "+neon | cyberpunk",
  },
  look: {
    lifelike: "+lifelike pictures | realistic photorealistic graphics",
    cute: "+cuteness | cute adorable",
    colorful: "+color | colorful colourful vibrant",
    gloomy: "+gloom | gloomy dark",
    retro: "+-retro look | retro pixel old school",
    minimal: "+minimalism | minimal minimalist simple",
    gothic: "+gothic | goth",
    grotesque: "xgrotesque things | disgusting gross",
    beautiful_places: "+beautiful places | beautiful scenery pretty",
    darkness: "+light and darkness | shadow shadows",
    anime: "+anime | manga japanese",
    comic: "+comic look | comics comic book",
    handmade: "+handmade look | handcrafted paper clay",
    psychedelic: "+trippiness | trippy psychedelic",
  },
  sound: {
    driving_music: "+driving music | energetic soundtrack",
    quiet_music: "+quiet music | ambient calm soundtrack",
    silence: "+silence | silent",
    listening: "+playing by ear | listening audio",
  },
};

/** Answers that a game has or doesn't have. Here the whole phrase is the word. */
const PLACES: Record<string, string> = {
  big_city: "in a big city", small_town: "in a small town", village: "in a village", farm: "on a farm", forest: "in a forest",
  jungle: "in the jungle", desert: "in the desert", mountains: "in the mountains", snow_ice: "in snow and ice", island: "on an island",
  coast_beach: "by the sea", open_sea: "on the open sea", underwater: "under water", caves: "in caves", dungeon: "in a dungeon",
  castle: "in a castle", ruins: "among ruins", swamp: "in a swamp", space_station: "on a space station", spaceship: "on a spaceship",
  alien_planet: "on an alien planet", hell: "in the afterlife", heaven_sky: "above the clouds", school: "at school", university: "at university",
  hospital: "in a hospital", asylum: "in an asylum", prison: "in prison", laboratory: "in a laboratory", factory: "in a factory",
  office: "in an office", home: "inside one home", mansion: "in an old mansion", hotel: "in a hotel", restaurant: "in a bar",
  shop: "in a shop", mall: "in a mall", amusement_park: "in an amusement park", museum: "in a museum", library: "in a library",
  temple: "in a temple", graveyard: "in a graveyard", train: "on a train", ship: "on a ship", airport: "at an airport",
  subway: "in the subway", bunker: "in a bunker", sewer: "in the sewers", battlefield: "on a battlefield", stadium: "in a stadium",
  race_track: "on a race track", casino: "in a casino", theater: "in a theater", wasteland: "in a wasteland", suburb: "in the suburbs",
  garden: "in a garden", inside_a_body: "inside a body", inside_a_computer: "inside a computer", dream: "in a dream", tabletop: "on a tabletop",
  military_base: "in a military base", liminal: "in endless empty rooms", junkyard: "in a junkyard", harbor: "in a harbor", mine: "down a mine",
  night_street: "in streets at night", tower: "up a tower", highway: "on the road", train_station: "at a train station", stage_club: "in a club",
  courtroom: "in court", river_lake: "by a lake", volcano: "near a volcano", fields: "in green fields", open_space: "among the stars",
  moon_mars: "on the Moon or Mars", maze: "in a maze", zoo: "in a zoo", construction_site: "on a building site", food_land: "in a land of food",
};
const SITTINGS: Record<string, string> = {
  under_5: "in five minutes", m5_15: "for ten minutes", m15_30: "for half an hour", m30_60: "for an hour", h1_2: "for a whole evening", over_2h: "for a whole night",
};
const LENGTHS: Record<string, string> = {
  under_2h: "done in one evening", h2_5: "done in a weekend", h5_10: "done in ten hours", h40_80: "for weeks", over_80h: "for months", no_finish: "without an end",
};
const LEADS: Record<string, string> = {
  woman: "as a woman", child: "as a child", teenager: "as a teenager", old_person: "as an old person", animal: "as an animal", robot: "as a robot",
  monster: "as a monster", vampire: "as a vampire", ghost_or_dead: "as a ghost", god: "as a god", alien: "as an alien", object: "as a thing",
  tiny: "as someone tiny", cat: "as a cat", dog: "as a dog", insect: "as an insect", dinosaur: "as a dinosaur", dragon: "as a dragon",
};
const MOTIFS: Record<string, string> = {
  time_loop: "in a time loop", amnesia: "without a memory", cult: "with a cult", haunted_house: "in a haunted house", small_town_secret: "with a town’s secret",
  last_human: "as the last of your kind", road_trip: "with a journey together", found_family: "with a family by choice", missing_person: "with someone missing",
  serial_killer: "with a serial killer", monster_friend: "with a monster as a friend", evil_company: "with an evil company", first_contact: "with first contact",
  murder_mystery: "with a murder to solve", death_game: "with a deadly game", stranded: "stranded", lost_civilization: "with a lost civilization", curse: "with a curse",
};
const TIMES: Record<string, string> = {
  prehistory: "in prehistory", antiquity: "in antiquity", middle_ages: "in the Middle Ages", c19: "in the 19th century", wild_west: "in the Wild West",
  interwar: "in the 1920s and 30s", world_war_2: "in the Second World War", cold_war: "in the Cold War", y1980s: "in the 1980s", y1990s: "in the 1990s", far_future: "in the far future",
};
const WEATHER: Record<string, string> = { winter: "in winter", autumn: "in autumn", summer: "in summer", rain: "in the rain", storm: "in a storm", fog: "in the fog", night: "at night", christmas: "at Christmas", halloween: "at Halloween" };
const POWERS: Record<string, string> = {
  portals: "with holes in space", rewind_time: "with time you turn back", slow_or_stop_time: "with time you slow down", gravity: "with gravity you turn", telekinesis: "with telekinesis",
  possession: "with bodies to take over", shape_shifting: "with shapeshifting", changing_size: "with changing size", invisibility: "with invisibility", cloning: "with copies of yourself",
  photo_camera: "with a camera", radio: "with a radio", drones: "with drones", hacking: "with hacking", paint_ink: "with paint", magnetism: "with magnets",
  switch_worlds: "with two worlds to switch", changing_rules: "with rules you change", absorbing: "with things to swallow", talking_to_dead: "with the dead to talk to", growing_plants: "with plants to grow",
};
const STYLES: Record<string, string> = {
  synthwave: "with synthwave", chiptune: "with chiptune", metal: "with metal", jazz: "with jazz", piano: "with piano music", folk: "with folk music", hip_hop: "with hip-hop",
  choir: "with a choir", classical: "with classical music", lofi: "with lo-fi", rock: "with rock", guitar: "with acoustic guitar",
};
const MAKES: Record<string, string> = {
  pixel_art: "in pixel art", clay: "made of clay", paper: "made of paper", watercolor: "in watercolor", ink: "in ink", live_action: "filmed with real people", black_white: "in black and white",
  text_only: "all in text", silhouettes: "in silhouettes", toy_bricks: "made of toy bricks", low_poly: "in simple shapes", vhs_crt: "like an old video tape", drawn_2d: "drawn by hand",
};
const SETS: Record<string, { words: Record<string, string>; dealt: boolean }> = {
  "world.places": { words: PLACES, dealt: true },
  "shape.sitting": { words: SITTINGS, dealt: true },
  "shape.length": { words: LENGTHS, dealt: true },
  "lead.who": { words: LEADS, dealt: true },
  "story.motifs": { words: MOTIFS, dealt: true },
  "world.periods": { words: TIMES, dealt: true },
  "world.season": { words: WEATHER, dealt: true },
  "play.power": { words: POWERS, dealt: true },
  "sound.styles": { words: STYLES, dealt: true },
  "look.technique": { words: MAKES, dealt: true },
};
const BEINGS = ["dogs", "cats", "horses", "birds", "sharks", "insects", "spiders", "dinosaurs", "dragons", "vampires", "werewolves", "ghosts", "demons", "gods", "witches", "fairies", "mermaids", "skeletons", "giants", "slimes", "aliens", "mutants", "robots", "zombies", "monkeys", "cyborgs"];
const NEVER_BEINGS = new Set(["spiders", "insects"]);

export interface Word {
  /** The address of the aspect: `feel.tension`, or `world.places.ship` for a choice. */
  key: string;
  group: string;
  text: string;
  /** There can be more or less of it. Otherwise a game has it or not. */
  byDegree: boolean;
  dealt: { more: boolean; less: boolean; never: boolean };
  also: string;
}

function readAmounts(): Word[] {
  return Object.entries(AMOUNTS).flatMap(([group, traits]) =>
    Object.entries(traits).map(([name, line]) => {
      const [, signs, text, also = ""] = /^([+\-x]*)([^|]+?)(?: \| (.*))?$/.exec(line)!;
      return { key: `${group}.${name}`, group, text: text!, byDegree: true, dealt: { more: signs!.includes("+"), less: signs!.includes("-"), never: signs!.includes("x") }, also };
    }),
  );
}

function readSets(): Word[] {
  const words = Object.entries(SETS).flatMap(([address, { words, dealt }]) =>
    Object.entries(words).map(([choice, text]) => ({ key: `${address}.${choice}`, group: address, text, byDegree: false, dealt: { more: dealt, less: false, never: false }, also: choice.replaceAll("_", " ") })),
  );
  const beings = BEINGS.map((being) => ({
    key: `world.beings.${being}`, group: "world.beings", text: `with ${being}`, byDegree: false, dealt: { more: !NEVER_BEINGS.has(being), less: false, never: NEVER_BEINGS.has(being) }, also: being,
  }));
  return [...words, ...beings];
}

export const WORDS: ReadonlyMap<string, Word> = new Map([...readAmounts(), ...readSets()].map((word) => [word.key, word]));

/** The first cards for somebody who has not said anything yet: feelings that lie far apart, so that every one leads to another wall. */
export const FIRST_CARDS = ["feel.calm", "feel.tension", "feel.aha", "feel.mayhem", "feel.melancholy", "humor.amount", "story.mystery", "feel.adrenaline", "feel.coziness", "feel.fear", "feel.wonder", "feel.triumph"];
