/**
 * Invented players with believable tastes, to see whether a taste finds the
 * games that somebody loves. There are no real ratings to measure with. Those
 * in `BLIND` were written down by somebody who didn't know how a taste is
 * worked out, and nobody looks at them while the numbers are tuned, so only
 * they say how good it really is. Whoever tunes with them moves them to
 * `KNOWN` and has new ones written.
 *
 * By their slugs at IGDB. Used only to measure, see `npm run taste`.
 */
export interface Player {
  key: string;
  who: string;
  /** How many clearly different kinds of games they love. */
  tastes: number;
  loved: string;
  fine: string;
  notForMe: string;
}

export const KNOWN: Player[] = [
  {
    key: "farmer-in-the-dark",
    who: "Plays cozy farms on weekdays and horror with the lights off at the weekend.",
    tastes: 2,
    loved: "stardew-valley animal-crossing-new-horizons slime-rancher unpacking spiritfarer my-time-at-portia graveyard-keeper fields-of-mistria resident-evil-2--1 alien-isolation outlast amnesia-the-dark-descent soma silent-hill-2 little-nightmares resident-evil-7-biohazard",
    fine: "the-sims-4 dredge cult-of-the-lamb until-dawn palia",
    notForMe: "counter-strike-2 fifa-23 dota-2 elden-ring sid-meiers-civilization-vi call-of-duty-black-ops rocket-league",
  },
  {
    key: "die-and-try-again",
    who: "Wants games that hit back, and learns every boss by heart.",
    tastes: 1,
    loved: "dark-souls bloodborne sekiro-shadows-die-twice elden-ring hollow-knight dark-souls-iii cuphead celeste super-meat-boy nine-sols lies-of-p nioh demons-souls furi blasphemous hollow-knight-silksong",
    fine: "god-of-war--1 hades--1 devil-may-cry-5 the-witcher-3-wild-hunt star-wars-jedi-fallen-order",
    notForMe: "the-sims-4 firewatch euro-truck-simulator-2 gone-home animal-crossing-new-horizons life-is-strange heavy-rain",
  },
  {
    key: "reads-every-note",
    who: "Has little time, plays alone, and wants a story that stays for weeks.",
    tastes: 1,
    loved: "disco-elysium what-remains-of-edith-finch firewatch life-is-strange the-wolf-among-us night-in-the-woods oxenfree to-the-moon gone-home kentucky-route-zero her-story return-of-the-obra-dinn citizen-sleeper the-walking-dead planescape-torment tetris",
    fine: "detroit-become-human--1 red-dead-redemption-2 the-last-of-us mass-effect-2 heavy-rain",
    notForMe: "rust doom-eternal overwatch vampire-survivors path-of-exile dark-souls call-of-duty-modern-warfare-2",
  },
  {
    key: "one-more-turn",
    who: "Plans empires until two in the morning, and builds factories when no war is on.",
    tastes: 1,
    loved: "sid-meiers-civilization-vi crusader-kings-iii stellaris europa-universalis-iv hearts-of-iron-iv factorio total-war-warhammer-iii cities-skylines anno-1800 xcom-2 rimworld age-of-empires-ii-the-age-of-kings heroes-of-might-and-magic-iii-the-restoration-of-erathia into-the-breach victoria-3 against-the-storm",
    fine: "frostpunk starcraft-ii-wings-of-liberty dyson-sphere-program slay-the-spire mount-and-blade-ii-bannerlord",
    notForMe: "uncharted-4-a-thief-s-end super-mario-odyssey the-last-of-us-part-ii fortnite cuphead assassins-creed-valhalla mortal-kombat-11",
  },
  {
    key: "friday-night-squad",
    who: "Meets the same three friends online every Friday. The game matters less than the laughing.",
    tastes: 2,
    loved: "left-4-dead-2 deep-rock-galactic lethal-company phasmophobia helldivers-2 sea-of-thieves peak--1 among-us overcooked-2 it-takes-two valheim payday-2 repo rocket-league stick-fight-the-game human-fall-flat",
    fine: "counter-strike-2 apex-legends fall-guys raft monster-hunter-world",
    notForMe: "disco-elysium the-witness persona-5 journey crusader-kings-iii death-stranding planescape-torment",
  },
  {
    key: "nintendo-parent",
    who: "Grew up with a Super Nintendo and now plays with two children on a Switch.",
    tastes: 1,
    loved: "super-mario-odyssey the-legend-of-zelda-breath-of-the-wild mario-kart-8 super-mario-world the-legend-of-zelda-a-link-to-the-past luigis-mansion-3 donkey-kong-country super-mario-3d-world rayman-legends super-mario-bros-wonder a-hat-in-time ori-and-the-blind-forest untitled-goose-game kirby-s-adventure yoshi-s-crafted-world a-short-hike",
    fine: "super-smash-bros-ultimate splatoon-2 pokemon-sword minecraft-java-edition animal-crossing-new-horizons",
    notForMe: "the-last-of-us-part-ii dark-souls grand-theft-auto-v doom-eternal resident-evil-4 dayz league-of-legends",
  },
  {
    key: "puzzles-and-runs",
    who: "An engineer who loves the moment when it clicks, and short runs in between on a handheld.",
    tastes: 2,
    loved: "portal-2 the-witness outer-wilds return-of-the-obra-dinn baba-is-you the-talos-principle tunic antichamber chants-of-sennaar slay-the-spire balatro hades--1 dead-cells into-the-breach the-binding-of-isaac-rebirth vampire-survivors",
    fine: "inscryption fez braid portal ftl-faster-than-light",
    notForMe: "assassins-creed-odyssey fifa-23 the-elder-scrolls-online call-of-duty-black-ops-iii hogwarts-legacy far-cry-5 heavy-rain",
  },
  {
    key: "big-worlds",
    who: "Lives in one huge world for months, with every side quest.",
    tastes: 1,
    loved: "the-witcher-3-wild-hunt the-elder-scrolls-v-skyrim red-dead-redemption-2 baldurs-gate-iii cyberpunk-2077 fallout-new-vegas mass-effect-2 dragon-age-origins horizon-zero-dawn ghost-of-tsushima kingdom-come-deliverance-ii assassins-creed-odyssey the-elder-scrolls-iii-morrowind divinity-original-sin-ii star-wars-knights-of-the-old-republic beat-saber",
    fine: "starfield hogwarts-legacy grand-theft-auto-v elden-ring dragon-age-inquisition",
    notForMe: "tetris counter-strike-2 super-meat-boy league-of-legends geometry-dash limbo fall-guys",
  },
  {
    key: "pixels-and-petrol",
    who: "Drives after work to come down, and otherwise plays what looks like 1995.",
    tastes: 2,
    loved: "forza-horizon-5 euro-truck-simulator-2 need-for-speed-most-wanted need-for-speed-underground-2 assetto-corsa burnout-paradise snowrunner dirt-rally-2-dot-0 chrono-trigger final-fantasy-vi--1 castlevania-symphony-of-the-night super-metroid sonic-mania shovel-knight streets-of-rage-4 hotline-miami",
    fine: "gran-turismo mario-kart-8 the-crew-2 wreckfest rogue-legacy",
    notForMe: "the-sims-4 stellaris dead-by-daylight gone-home destiny-2 genshin-impact",
  },
  // From here on somebody else wrote them down, like those in `BLIND`. They were the first to be measured blindly, and since then the numbers were tuned with them.
  {
    key: "retired-adventurer",
    who: "Played point-and-click adventures and slow building games on the family PC from 1990 to 2006, and hardly anything since.",
    tastes: 1,
    loved: "the-secret-of-monkey-island monkey-island-2-lechuck-s-revenge the-curse-of-monkey-island indiana-jones-and-the-fate-of-atlantis--1 day-of-the-tentacle grim-fandango full-throttle circle-of-blood the-longest-journey syberia myst theme-hospital rollercoaster-tycoon simcity-2000 the-sims tetris unreal-tournament",
    fine: "syberia-ii dreamfall-the-longest-journey age-of-empires sid-meiers-civilization-ii prince-of-persia--2 worms-armageddon indigo-prophecy",
    notForMe: "half-life diablo-ii baldur-s-gate starcraft tomb-raider grand-theft-auto-iii final-fantasy-vii resident-evil",
  },
  {
    key: "ninth-grader",
    who: "Fourteen, plays every afternoon with four school friends on voice chat, and gets bored as soon as a game talks for more than a minute.",
    tastes: 1,
    loved: "fortnite roblox gorilla-tag minecraft-java-edition repo lethal-company peak--1 schedule-i rocket-league brawlhalla geometry-dash totally-accurate-battle-simulator stick-fight-the-game marvel-rivals marvels-spider-man-miles-morales undertale deltarune five-nights-at-freddys",
    fine: "fall-guys among-us valorant stumble-guys chained-together poppy-playtime terraria ea-sports-fc-25",
    notForMe: "red-dead-redemption-2 the-witcher-3-wild-hunt sid-meiers-civilization-vi the-last-of-us half-life-2 hollow-knight stardew-valley the-legend-of-zelda-ocarina-of-time-3d",
  },
  {
    key: "train-phone",
    who: "Plays almost only on the phone, forty minutes on the train each way, and wants to be able to stop at any station.",
    tastes: 1,
    loved: "monument-valley the-room--1 balatro slay-the-spire plants-vs-zombies bloons-td-6 clash-royale pokemon-go uno--1 gorogoa vampire-survivors machinarium limbo papers-please donut-county tetris the-sims-2 grand-theft-auto-vice-city",
    fine: "angry-birds hearthstone fallout-shelter among-us clash-of-clans stardew-valley my-singing-monsters",
    notForMe: "genshin-impact honkai-star-rail dead-cells terraria adventure-capitalist world-of-tanks-blitz pubg-battlegrounds league-of-legends minecraft-java-edition",
  },
  {
    key: "mum-of-two",
    who: "Plays with two children on the sofa at weekends and, once they sleep, alone with short sad or mysterious stories.",
    tastes: 2,
    loved: "it-takes-two super-mario-3d-world super-mario-bros-wonder lego-marvel-super-heroes lego-harry-potter-years-1-4 mario-kart-8 overcooked-2 astro-bot luigis-mansion-3 what-remains-of-edith-finch firewatch life-is-strange her-story the-wolf-among-us oxenfree to-the-moon brothers-a-tale-of-two-sons burnout-3-takedown",
    fine: "unravel-two rayman-legends gone-home heavy-rain untitled-goose-game minecraft-dungeons split-fiction",
    notForMe: "the-last-of-us-part-ii cuphead death-stranding outer-wilds fortnite disco-elysium the-legend-of-zelda-tears-of-the-kingdom dont-starve-together animal-crossing-new-horizons",
  },
  {
    key: "map-painter",
    who: "Sinks whole winters into maps, borders and supply lines, and meets a brother on Fridays for the arcade brawlers they grew up with.",
    tastes: 2,
    loved: "europa-universalis-iv crusader-kings-ii crusader-kings-iii hearts-of-iron-iv heroes-of-might-and-magic-iii-the-restoration-of-erathia age-of-empires-ii-the-age-of-kings rome-total-war medieval-ii-total-war sid-meier-s-civilization-iv football-manager-26 street-fighter-ii streets-of-rage-2 streets-of-rage-4 golden-axe metal-slug tekken-3 street-fighter-6 teenage-mutant-ninja-turtles-shredders-revenge a-short-hike",
    fine: "victoria-3 stellaris total-war-warhammer-ii sid-meier-s-civilization-v tekken-7 mortal-kombat-ii manor-lords age-of-empires-iv",
    notForMe: "xcom-2 starcraft-ii-wings-of-liberty sid-meiers-civilization-vii elden-ring the-elder-scrolls-v-skyrim super-smash-bros-ultimate factorio mass-effect-2 red-dead-redemption-2",
  },
  {
    key: "stubborn-phd",
    who: "Wants to be left alone by a game: hard fights learned by dying, or puzzles that fill a notebook, and a truck with the radio on when the head is full.",
    tastes: 2,
    loved: "bloodborne dark-souls sekiro-shadows-die-twice hollow-knight nine-sols lies-of-p blasphemous rain-world castlevania-symphony-of-the-night armored-core-vi-fires-of-rubicon outer-wilds the-witness baba-is-you tunic return-of-the-obra-dinn chants-of-sennaar fez antichamber euro-truck-simulator-2",
    fine: "elden-ring black-myth-wukong nioh the-talos-principle hollow-knight-silksong code-vein superliminal",
    notForMe: "god-of-war-ragnarok horizon-zero-dawn assassins-creed-valhalla hades--1 baldurs-gate-iii the-legend-of-zelda-breath-of-the-wild persona-5 stardew-valley uncharted-4-a-thief-s-end",
  },
  {
    key: "lorry-mechanic",
    who: "Plays on an old PC: mud, gearboxes and engines, rough worlds where nobody holds your hand, and, secretly, visual novels and anime murder mysteries.",
    tastes: 3,
    loved: "snowrunner mudrunner beamng-dot-drive my-summer-car car-mechanic-simulator-2021 dirt-rally-2-dot-0 gothic gothic-ii s-t-a-l-k-e-r-shadow-of-chernobyl s-dot-t-a-dot-l-k-dot-e-r-dot-call-of-pripyat kingdom-come-deliverance metro-2033 steins-gate danganronpa-trigger-happy-havoc danganronpa-2-goodbye-despair nine-hours-nine-persons-nine-doors va-11-hall-a-cyberpunk-bartender-action phoenix-wright-ace-attorney-trials-and-tribulations persona-4-golden pizza-tower",
    fine: "farming-simulator-22 stalker-2-heart-of-chornobyl risen need-for-speed-underground-2 doki-doki-literature-club cyberpunk-2077 everlasting-summer",
    notForMe: "forza-horizon-5 the-elder-scrolls-v-skyrim uncharted-4-a-thief-s-end overwatch god-of-war--1 genshin-impact need-for-speed-payback fallout-4 the-legend-of-zelda-breath-of-the-wild rocket-league",
  },
  {
    key: "night-shift-nurse",
    who: "Winds down after night shifts with something soft and tidy, and on days off draws the curtains for horror, the slow miserable kind.",
    tastes: 2,
    loved: "stardew-valley animal-crossing-new-leaf animal-crossing-new-horizons spiritfarer unpacking powerwash-simulator fields-of-mistria dave-the-diver silent-hill-2--1 silent-hill-3 signalis soma alien-isolation resident-evil-2--1 mouthwashing little-nightmares resident-evil-7-biohazard tony-hawk-s-pro-skater-2",
    fine: "dredge my-time-at-portia graveyard-keeper cult-of-the-lamb the-evil-within the-quarry palia layers-of-fear",
    notForMe: "outlast five-nights-at-freddys-security-breach resident-evil-6 the-witcher-3-wild-hunt hades--1 the-legend-of-zelda-tears-of-the-kingdom celeste dead-by-daylight monster-hunter-rise",
  },
  {
    key: "after-work-electrician",
    who: "Buys three or four big games a year and plays online with the same friends since school: shooters, football and the large cinematic adventures.",
    tastes: 1,
    loved: "call-of-duty-4-modern-warfare call-of-duty-modern-warfare-2 call-of-duty-black-ops-ii battlefield-3 battlefield-bad-company-2 grand-theft-auto-v grand-theft-auto-san-andreas red-dead-redemption-2 halo-3 gears-of-war-2 fifa-17 the-last-of-us ghost-of-tsushima days-gone helldivers-2 forza-horizon-4 batman-arkham-city need-for-speed-most-wanted portal-2",
    fine: "call-of-duty-warzone assassins-creed-odyssey far-cry-5 ea-sports-fc-24 battlefield-6 god-of-war--1 mafia-the-old-country",
    notForMe: "elden-ring baldurs-gate-iii the-legend-of-zelda-breath-of-the-wild hades--1 disco-elysium persona-5 undertale minecraft-java-edition control escape-from-tarkov",
  },
  {
    key: "jrpg-translator",
    who: "Has cried over long Japanese role-playing games since the first PlayStation, and plays very fast, loud, old-fashioned shooters between two deadlines.",
    tastes: 2,
    loved: "final-fantasy-ix final-fantasy-iii--7 final-fantasy-x final-fantasy-tactics chrono-trigger persona-3-reload nier-replicant-ver-dot-1-22474487139-dot-dot-dot kingdom-hearts-ii yakuza-like-a-dragon xenoblade-chronicles-2 clair-obscur-expedition-33 doom-ii-hell-on-earth doom-eternal quake ultrakill serious-sam-the-second-encounter quake-iii-arena titanfall-2 the-sims-2",
    fine: "final-fantasy-vii-remake final-fantasy-xiii tales-of-arise octopath-traveler metaphor-refantazio doom-3 fire-emblem-three-houses",
    notForMe: "final-fantasy-xvi dark-souls divinity-original-sin-ii half-life-2 bioshock-infinite counter-strike-2 the-witcher-3-wild-hunt pokemon-sword borderlands-2",
  },
];

export const BLIND: Player[] = [
  {
    key: "one-old-console",
    who: "Has a Super Nintendo that never left the living room, plays an hour after dinner, and only sees newer games at a sibling's place.",
    tastes: 1,
    loved: "super-metroid super-mario-world the-legend-of-zelda-a-link-to-the-past super-castlevania-iv contra-iii-the-alien-wars donkey-kong-country-2-diddy-s-kong-quest donkey-kong-country super-mario-kart f-zero secret-of-mana mega-man-x teenage-mutant-ninja-turtles-iv-turtles-in-time super-mario-world-2-yoshi-s-island chrono-trigger kirby-super-star super-mario-bros-3 powerwash-simulator",
    fine: "star-fox mega-man-x2 super-mario-rpg-legend-of-the-seven-stars donkey-kong-country-3-dixie-kong-s-double-trouble the-lion-king earthworm-jim shovel-knight",
    notForMe: "final-fantasy-iii--7 earthbound super-mario-64 goldeneye-007 the-witcher-3-wild-hunt fortnite hollow-knight simcity-2000",
  },
  {
    key: "sunday-sofa",
    who: "Plays almost only with children and cousins in the same room, so it has to be explained in a minute and good for shouting.",
    tastes: 1,
    loved: "mario-kart-8 overcooked-2 it-takes-two super-mario-party wii-sports lego-star-wars-the-complete-saga luigis-mansion-3 rayman-legends super-mario-3d-world super-smash-bros-ultimate keep-talking-and-nobody-explodes guitar-hero-iii-legends-of-rock lego-harry-potter-years-1-4 untitled-goose-game crash-team-racing-nitro-fueled teenage-mutant-ninja-turtles-shredders-revenge red-dead-redemption-2",
    fine: "new-super-mario-bros-wii overcooked unravel-two human-fall-flat super-mario-bros-wonder mario-kart-world lego-star-wars-the-skywalker-saga",
    notForMe: "cuphead the-legend-of-zelda-tears-of-the-kingdom bloodborne hades--1 league-of-legends sid-meiers-civilization-vi a-way-out animal-crossing-new-horizons",
  },
  {
    key: "voice-chat-every-evening",
    who: "Studies in another city than four old school friends and plays whatever the group has open. Would never have bought half of it alone.",
    tastes: 1,
    loved: "lethal-company phasmophobia rocket-league peak--1 league-of-legends grand-theft-auto-v minecraft-java-edition golf-with-your-friends sea-of-thieves deep-rock-galactic geoguessr-steam-edition terraria sid-meiers-civilization-vi euro-truck-simulator-2 left-4-dead-2 tabletop-simulator crab-game omori",
    fine: "repo content-warning valheim counter-strike-2 helldivers-2 raft pummel-party",
    notForMe: "rust dota-2 the-last-of-us dark-souls-iii monster-hunter-world destiny-2 dead-by-daylight outer-wilds escape-from-tarkov",
  },
  {
    key: "fourteen-and-bored-by-friday",
    who: "Fourteen, plays what the class plays this month, gets bored fast, and has a soft spot for anything that can be broken or crashed.",
    tastes: 1,
    loved: "fortnite roblox geometry-dash gorilla-tag ea-sports-fc-25 marvels-spider-man-miles-morales five-nights-at-freddys pokemon-violet mario-kart-8 clash-royale minecraft-java-edition skate-3 people-playground beamng-dot-drive lego-marvel-super-heroes undertale grand-theft-auto-v",
    fine: "among-us fall-guys brawlhalla poppy-playtime stumble-guys splatoon-2 sonic-frontiers",
    notForMe: "the-legend-of-zelda-breath-of-the-wild stardew-valley red-dead-redemption-2 league-of-legends portal-2 god-of-war--1 animal-crossing-new-horizons minecraft-story-mode",
  },
  {
    key: "saw-it-on-stream",
    who: "Has a stream running most of the day, buys what the whole internet talks about that month, and loves being in on the joke.",
    tastes: 1,
    loved: "balatro buckshot-roulette getting-over-it-with-bennett-foddy elden-ring doki-doki-literature-club vampire-survivors megabonk inscryption mouthwashing clair-obscur-expedition-33 pizza-tower schedule-i arc-raiders supermarket-simulator--3 baldurs-gate-iii pokemon-platinum-version slay-the-princess mini-motorways",
    fine: "hollow-knight-silksong chained-together liars-bar palworld stray repo blue-prince",
    notForMe: "disco-elysium escape-from-tarkov valorant black-myth-wukong the-witness factorio death-stranding red-dead-redemption-2",
  },
  {
    key: "squad-fridays-long-rpgs",
    who: "Plays slow, serious shooters with the same six people on Fridays, and long role-playing games with too much text for the rest of the week.",
    tastes: 2,
    loved: "squad hell-let-loose arma-3 insurgency-sandstorm rainbow-six-siege ready-or-not battlefield-bad-company-2 call-of-duty-4-modern-warfare dragon-age-origins mass-effect-2 star-wars-knights-of-the-old-republic baldurs-gate-ii-shadows-of-amn fallout-new-vegas kingdom-come-deliverance-ii disco-elysium planescape-torment the-witcher-3-wild-hunt plants-vs-zombies",
    fine: "battlefield-1 dragon-age-inquisition pillars-of-eternity the-outer-worlds rising-storm-2-vietnam the-elder-scrolls-iv-oblivion ground-branch",
    notForMe: "overwatch apex-legends fortnite persona-5 dark-souls hades--1 the-legend-of-zelda-breath-of-the-wild destiny-2 divinity-original-sin-ii",
  },
  {
    key: "after-school-2004",
    who: "Has little time for new games and replays every winter what was in the house, or in a cereal box, between seven and thirteen.",
    tastes: 1,
    loved: "the-simpsons-hit-run need-for-speed-underground-2 spongebob-squarepants-battle-for-bikini-bottom harry-potter-and-the-chamber-of-secrets crash-bandicoot-warped grand-theft-auto-san-andreas the-sims-2 pokemon-emerald-version rollercoaster-tycoon-2 tony-hawk-s-underground spider-man-2 age-of-mythology neighbours-from-hell--1 spore lego-star-wars-ii-the-original-trilogy stronghold-crusader super-mario-64-ds what-remains-of-edith-finch",
    fine: "crash-bandicoot-n-sane-trilogy pokemon-sword the-sims-4 need-for-speed-heat spyro-reignited-trilogy hogwarts-legacy the-movies",
    notForMe: "elden-ring grand-theft-auto-iv rocket-league cyberpunk-2077 the-last-of-us-part-ii world-of-warcraft metal-gear-solid-3-snake-eater dota-2",
  },
  {
    key: "maps-and-punchlines",
    who: "Plays long campaigns over a whole school holiday, and keeps going back to the talky, funny point-and-click adventures of student days.",
    tastes: 2,
    loved: "europa-universalis-iv sid-meier-s-civilization-iv rome-total-war age-of-empires-ii-the-age-of-kings anno-1800 sid-meier-s-pirates heroes-of-might-and-magic-iii-the-restoration-of-erathia medieval-ii-total-war crusader-kings-ii monkey-island-2-lechuck-s-revenge day-of-the-tentacle indiana-jones-and-the-fate-of-atlantis--1 circle-of-blood grim-fandango thimbleweed-park the-longest-journey trackmania-nations-forever",
    fine: "humankind sid-meiers-civilization-vii deponia total-war-rome-ii broken-age escape-from-monkey-island hearts-of-iron-iv",
    notForMe: "starcraft the-elder-scrolls-v-skyrim the-last-of-us total-war-warhammer-iii myst doom-eternal stellaris assassins-creed-odyssey",
  },
  {
    key: "night-ward",
    who: "Wants a small tidy world with no way to lose on tired days, and to be properly scared by something slow and well told on days off.",
    tastes: 2,
    loved: "stardew-valley animal-crossing-new-horizons unpacking a-short-hike spiritfarer slime-rancher dorfromantik house-flipper silent-hill-2 resident-evil-2--1 signalis soma alien-isolation resident-evil-7-biohazard little-nightmares until-dawn burnout-3-takedown beat-saber",
    fine: "disney-dreamlight-valley the-evil-within powerwash-simulator my-time-at-portia resident-evil-village amnesia-rebirth coral-island",
    notForMe: "outlast five-nights-at-freddys dead-by-daylight the-witcher-3-wild-hunt hollow-knight cult-of-the-lamb graveyard-keeper resident-evil-6",
  },
  {
    key: "locals-clues-and-lap-times",
    who: "Goes to a weekly fighting game meet-up, has a steering wheel bolted to the desk, and reads twisty Japanese murder mysteries on the train.",
    tastes: 3,
    loved: "street-fighter-6 tekken-7 guilty-gear-strive ultimate-marvel-vs-capcom-3 soulcalibur-ii street-fighter-iv phoenix-wright-ace-attorney phoenix-wright-ace-attorney-trials-and-tribulations nine-hours-nine-persons-nine-doors zero-escape-virtue-s-last-reward danganronpa-2-goodbye-despair steins-gate ai-the-somnium-files assetto-corsa dirt-rally-2-dot-0 gran-turismo-4 assetto-corsa-competizione raceroom-racing-experience katamari-damacy",
    fine: "tekken-8 street-fighter-v gran-turismo-7 danganronpa-v3-killing-harmony--1 zero-escape-zero-time-dilemma project-cars mortal-kombat-11",
    notForMe: "forza-horizon-5 super-smash-bros-ultimate the-elder-scrolls-v-skyrim doki-doki-literature-club life-is-strange need-for-speed-heat god-of-war--1 stardew-valley",
  },
  {
    key: "trucks-frags-and-football",
    who: "Drives trucks and tractors with the radio on after work, still plays the fast shooters of the nineties, and has managed the same second-division club for years.",
    tastes: 3,
    loved: "euro-truck-simulator-2 american-truck-simulator snowrunner farming-simulator-22 mudrunner car-mechanic-simulator-2018 quake-iii-arena unreal-tournament doom half-life duke-nukem-3d return-to-castle-wolfenstein doom--2 football-manager-2024 football-manager-2020 winning-eleven-pro-evolution-soccer-2007--3 fifa-road-to-world-cup-98 valiant-hearts-the-great-war",
    fine: "microsoft-flight-simulator doom-eternal farming-simulator-19 serious-sam-the-first-encounter ea-sports-fc-24 quake-4 city-car-driving",
    notForMe: "counter-strike-2 bioshock-infinite minecraft-java-edition mass-effect-2 crusader-kings-iii overwatch fortnite the-legend-of-zelda-ocarina-of-time",
  },
  {
    key: "a-few-small-ones",
    who: "Plays four or five short games a year on a tablet, usually on somebody's tip, and likes puzzles, quiet pictures and a proper ending.",
    tastes: 1,
    loved: "monument-valley gorogoa florence chants-of-sennaar return-of-the-obra-dinn mini-metro machinarium botanicula the-room--1 professor-layton-and-the-curious-village donut-county her-story myst peggle pokemon-go",
    fine: "the-room-two baba-is-you dorfromantik unpacking angry-birds syberia",
    notForMe: "the-witness portal stardew-valley outer-wilds the-legend-of-zelda-breath-of-the-wild balatro limbo the-stanley-parable",
  },
  {
    key: "hard-bosses-neat-factories",
    who: "Learns one boss for three evenings, or loses a whole weekend to belts, pipes and colonies that nearly work, and skips most cutscenes.",
    tastes: 2,
    loved: "bloodborne sekiro-shadows-die-twice hollow-knight nine-sols celeste cuphead ultrakill dark-souls lies-of-p factorio satisfactory dwarf-fortress--1 rimworld oxygen-not-included dyson-sphere-program workers-and-resources-soviet-republic mario-kart-wii to-the-moon",
    fine: "dark-souls-ii blasphemous timberborn kerbal-space-program hollow-knight-silksong black-myth-wukong salt-and-sanctuary",
    notForMe: "the-last-of-us-part-ii grand-theft-auto-v uncharted-4-a-thief-s-end genshin-impact ghost-of-tsushima cities-skylines persona-5 starfield assassins-creed-valhalla",
  },
  {
    key: "drummer-in-the-shadows",
    who: "Loves anything that has to be hit on the beat, and just as much sneaking through a big house and reloading until nobody noticed.",
    tastes: 2,
    loved: "osu guitar-hero-ii rock-band-2 crypt-of-the-necrodancer hi-fi-rush sayonara-wild-hearts djmax-respect-v a-dance-of-fire-and-ice rhythm-doctor dishonored dishonored-2 hitman-3 thief-ii-the-metal-age mark-of-the-ninja tom-clancy-s-splinter-cell-chaos-theory metal-gear-solid-v-the-phantom-pain deus-ex the-sims-3 stacklands",
    fine: "beat-saber guitar-hero-world-tour hitman-absolution thief just-shapes-and-beats muse-dash--1 deus-ex-mankind-divided",
    notForMe: "assassin-s-creed-ii call-of-duty-modern-warfare-2 the-last-of-us elden-ring baldurs-gate-iii rocket-league hatsune-miku-project-diva-mega-mix-plus sid-meier-s-civilization-v",
  },
];
