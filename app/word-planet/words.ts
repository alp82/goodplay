import { AREA, type Area } from "../feel/areas.ts";
import { WORDS } from "../feel/words.ts";

/** One of the six areas, or "good" for what belongs to none of them and says what a game is good for. */
export type Place = Area | "good";
export const PLACES: Place[] = ["mood", "action", "brains", "building", "story", "world", "good"];
export const LOOK: Record<Place, { name: string; color: string; sign: string }> = {
  ...AREA,
  good: { name: "For when", color: "#ffffff", sign: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 7.500V12l3 2" },
};

/**
 * All words of the planet in their round, in groups, and the groups in their
 * areas. Neighbours are related, across the groups as well, so the order is
 * worked out and not alphabetical. Behind an address:
 *
 * - `!`: one of the few that speak for their area, and stand larger
 * - `*6`: how much it says by itself, from 0 to 10. 10 where nothing stands
 * - `=trains`: what it is called. Where nothing stands, the sentence has a word for it (`feel/words.ts`)
 */
const ROUND: [area: Place, name: string, words: string][] = [
  ["mood", "Feelings", `
    feel.attachment; feel.hope; feel.romance; feel.sorrow; feel.melancholy!; feel.food_for_thought; feel.bad_conscience; feel.bleakness; feel.loneliness; feel.unease; any.horror; feel.fear!;
    feel.vulnerability; feel.tension; feel.stress; feel.adrenaline!; feel.triumph; feel.maddening; feel.push_luck; feel.one_more; feel.flow; feel.satisfying; feel.order; feel.calm!; feel.coziness!;
    feel.encouraged; feel.cheerful; feel.playfulness; feel.mischief; feel.mayhem!; feel.over_the_top; feel.cool; feel.power; feel.grandeur; feel.wonder; feel.curiosity; shape.quiet_stretches*0; play.waiting;
    play.pretend; feel.on_stage; feel.nostalgia`],
  ["mood", "Humor", `
    humor.parody; humor.self_aware; humor.deadpan; humor.wit; humor.satire; humor.dark; humor.crude; humor.amount!; humor.absurd; humor.slapstick; humor.players`],
  ["mood", "Company", `
    together.hanging_out; together.with; any.multiplayer*0; together.party`],
  ["mood", "Party and horror", `
    kind.names.party_game*6=party games; kind.names.co_op_chaos*6=co-op chaos; kind.names.horror_co_op*6=co-op horror; kind.names.survival_horror*6=survival horror;
    kind.names.hide_horror*6=horror without weapons; kind.names.psychological_horror*6=psychological horror; kind.names.asymmetric_horror*6=one hunts, all run; kind.names.social_deduction*6=social deduction;
    kind.names.music_maker*6=music makers; kind.names.fitness_game*6=workouts; kind.names.dance_game*6=dance games; kind.names.rhythm_game*6=rhythm games; kind.names.singing_game*6=karaoke`],
  ["mood", "Music", `
    any.singing; sound.styles.pop*6=with pop; sound.styles.k_pop*6=with K-pop; sound.styles.house_disco*6=with house and disco; any.dancing; sound.styles.eurobeat*6=with Eurobeat;
    sound.styles.trance*6=with trance; sound.styles.techno*6=with techno; sound.moods.hypnotic*6=hypnotic music; sound.styles.electronic*6=with electronic music; sound.moods.cool*6=cool music; sound.music*0;
    any.music; sound.moods.romantic*6=romantic music; sound.moods.nostalgic*6=nostalgic music; sound.styles.country*6=with country music; sound.styles.guitar; sound.styles.blues*6=with blues;
    sound.styles.jazz; sound.styles.funk_soul*6=with funk and soul; sound.styles.r_and_b*6=with R&B; sound.styles.radio*6=with radio stations; sound.styles.reggae*6=with reggae;
    sound.styles.opera*6=with opera; sound.styles.classical; sound.moods.solemn*6=solemn music; sound.styles.choir; sound.styles.orchestral*6=with an orchestra; sound.moods.epic*6=epic music;
    sound.moods.heroic*6=heroic music; sound.styles.world_music*6=with music of the region; sound.styles.celtic*6=with Celtic music; sound.styles.folk; sound.styles.medieval*6=with tavern music;
    sound.styles.no_music*6=with almost no music; sound.styles.latin*6=with Latin music; sound.moods.festive*6=festive music; sound.moods.funny*6=funny music; sound.moods.cheerful*6=cheerful music;
    sound.moods.catchy*6=catchy music; sound.styles.chiptune; sound.styles.marches*6=with marches; sound.styles.lofi; sound.styles.synthwave; sound.styles.dubstep*6=with dubstep;
    sound.styles.vocaloid*6=with Vocaloid; sound.styles.j_pop*6=with J-pop; sound.styles.songs_with_vocals*6=with lyrics; sound.styles.hip_hop; sound.styles.licensed_songs*6=with songs you know;
    sound.styles.punk*6=with punk; sound.styles.indie*6=with indie rock; sound.styles.rock; sound.styles.metal; sound.moods.aggressive*6=aggressive music; sound.styles.industrial*6=with industrial music;
    sound.moods.tense*6=tense music; sound.moods.menacing*6=menacing music; sound.moods.mysterious*6=mysterious music; sound.styles.ambient*6=with ambient music; sound.moods.lonely*6=lonely music;
    sound.moods.sad*6=sad music; sound.styles.piano; sound.moods.hopeful*6=hopeful music; sound.moods.dreamy*6=dreamy music; sound.moods.relaxed*6=relaxed music`],
  ["mood", "Sound", `
    sound.quiet_music; sound.soundscape; sound.silence; sound.listening; sound.effects; sound.driving_music; sound.you_play_it; sound.reactive; sound.voices*0`],
  ["mood", "Fear", `
    feel.scares.friendly_spooky*6=friendly spooks; feel.scares.ghosts_curses*6=ghosts and curses; feel.scares.evil_children_toys*6=evil children or toys; feel.scares.false_safety*6=false safety;
    feel.scares.defenseless*6=nothing to defend yourself with; feel.scares.hunted*6=something that hunts you; feel.scares.darkness*6=fear of the dark; feel.scares.slow_dread*6=slow dread;
    feel.scares.madness*6=losing your mind; feel.scares.unknowable*6=things beyond understanding`],
  ["action", "Powers", `
    play.power.absorbing; play.power.changing_size; play.power.changing_rules; play.power.switch_worlds; play.power.gravity; play.power.rewind_time; play.power.slow_or_stop_time; play.power.telekinesis;
    play.power.possession; play.power.talking_to_dead*0; play.power.photo_camera; play.power.radio; play.power.drones; play.power.hacking; play.power.invisibility; play.power.cloning; play.power.portals;
    play.power.paint_ink; play.power.growing_plants; play.power.magnetism; play.power.shape_shifting`],
  ["action", "Weapons", `
    fight.weapons.stomping*6=jumping on heads; fight.weapons.ram*6=ramming; fight.weapons.stun*6=knocking people out; fight.weapons.traps*6=traps; fight.weapons.turrets*6=turrets;
    fight.weapons.energy_weapons*6=lasers; fight.weapons.artillery*6=artillery and missiles; fight.weapons.vehicle_weapons*6=guns on a vehicle or ship; fight.weapons.machine_guns*6=machine guns;
    fight.weapons.shotguns*6=shotguns; fight.weapons.pistols*6=pistols; fight.weapons.rifles*6=rifles; fight.weapons.sniper_rifles*6=sniper rifles; fight.weapons.explosives*6=bombs and grenades;
    fight.weapons.heavy_weapons*6=rocket launchers; fight.weapons.flamethrowers*6=flamethrowers; fight.weapons.chainsaws*6=chainsaws; fight.weapons.whips_chains*6=whips and chains;
    fight.weapons.firearms_old*6=muskets; fight.weapons.spears*6=spears and polearms; fight.weapons.greatswords*6=huge swords and hammers; fight.weapons.swords*6=swords;
    fight.weapons.magic*6=magic to fight with; fight.weapons.bows*6=bows and crossbows; fight.weapons.shields*6=shields; fight.weapons.axes*6=axes; fight.weapons.daggers*6=daggers and knives;
    fight.weapons.clubs*6=clubs and bats; fight.weapons.improvised*6=anything as a weapon; fight.weapons.odd_weapons*6=absurd weapons; fight.weapons.thrown*6=thrown weapons;
    fight.weapons.bare_hands*6=bare hands`],
  ["action", "Fighting", `
    fight.fists; fight.duels; fight.combos; fight.dodge_and_block; fight.attack_first; fight.crowds; fight.bullet_weaving; fight.giant_foes; fight.bosses!; fight.amount*0; fight.powers; fight.blades!;
    fight.bows_and_throws; any.ninjas_samurai; any.pirates; any.vikings; fight.squad; fight.supporting; fight.territory; fight.holding_ground; fight.destruction; fight.vehicle_combat; fight.guns!;
    fight.positioning; fight.quick_death; fight.stealth!`],
  ["action", "Survival", `
    survive.hiding; survive.pursuer; survive.extraction; survive.scarcity; survive.illness`],
  ["action", "Getting stronger", `
    growth.beyond_fighting; growth.new_abilities; growth.earning*0; growth.levels*0; growth.loot; growth.builds; growth.roster; growth.across_runs; growth.within_round; growth.pickups; growth.rank;
    growth.grades`],
  ["action", "Controls", `
    play.minigames; play.scripted_moments*0; controls.mashing; controls.many_inputs; controls.heft; controls.physical; controls.momentum; controls.balance; controls.clumsy; controls.hands;
    controls.unusual_controls; play.body_and_voice; asks.exertion; play.rhythm; play.multiplier; play.tricks; play.sport; play.ball; controls.aiming; controls.impact; controls.tight; controls.pace*0;
    controls.reactions; controls.precision`],
  ["action", "Moving", `
    move.dodging; move.jumping!; move.ways.wall_jump*6=jumping off walls; move.ways.wall_running*6=running on walls; move.acrobatics; move.ways.grappling_hook*6=a grappling hook;
    move.ways.swinging*6=swinging; move.climbing; move.ways.climb_anything*6=climbing almost anything; move.ways.falling*6=falling and skydiving; move.ways.skating_grinding*6=skating and grinding;
    move.ways.sliding*6=sliding; move.ways.ziplines*6=ziplines; move.ways.crawling*6=crawling through vents; move.ways.rolling*6=rolling; move.ways.dash*6=dash; move.ways.double_jump*6=double jumps;
    move.ways.gliding*6=gliding; move.ways.fast_travel*0=fast travel; move.riding; move.diving; move.sailing; move.ways.grid_steps*6=moving square by square; move.ways.teleport*6=teleport;
    move.ways.jetpack*6=a jetpack; move.ways.zero_gravity*6=floating without weight; move.ways.orbits*6=flying in orbits; move.flying; move.ways.free_flight*6=free flight;
    move.ways.boosting*6=boosts and nitro; move.speed; move.ways.drifting*6=drifting; move.driving; move.racing!`],
  ["action", "Action games", `
    kind.names.sim_racer*6=realistic racing; kind.names.sports_sim*6=realistic sports; kind.names.extreme_sports*6=extreme sports; kind.names.arcade_sports*6=arcade sports;
    kind.names.combat_sports*6=boxing and wrestling; kind.names.fighting_3d*6=3D fighting games; kind.names.rage_game*6=rage games; kind.names.fighting_2d*6=2D fighting games;
    kind.names.platform_fighter*6=platform fighters; kind.names.cinematic_platformer*6=cinematic platformers; kind.names.puzzle_platformer*6=puzzle platformers;
    kind.names.precision_platformer*6=hard platformers; kind.names.platformer_3d*6=3D platformers; kind.names.collectathon*6=collectathons; kind.names.obstacle_race*6=obstacle races;
    kind.names.pinball*6=pinball; kind.names.endless_runner*6=endless runners; kind.names.maze_chase*6=maze chases; kind.names.arcade_classic*6=arcade classics; kind.names.brick_breaker*6=brick breakers;
    kind.names.beat_em_up*6=beat ’em ups; kind.names.musou*6=one against thousands; kind.names.hack_and_slash*6=hack and slash; kind.names.character_action*6=stylish action;
    kind.names.action_adventure*6=action adventures; kind.names.metroidvania!*6=metroidvanias; kind.names.soulslike*6=soulslikes; kind.names.action_rpg*6=action RPGs; kind.names.loot_rpg*6=loot RPGs;
    kind.names.dungeon_crawler*6=dungeon crawlers; kind.names.roguelike*6=roguelikes; kind.names.action_roguelike*6=action roguelikes; kind.names.survivors_like*6=survivors-likes;
    kind.names.bullet_hell*6=bullet hell; kind.names.shoot_em_up*6=shoot ’em ups; kind.names.fixed_shooter*6=fixed shooters; kind.names.twin_stick*6=twin-stick shooters;
    kind.names.horde_shooter*6=horde shooters; kind.names.retro_shooter*6=retro shooters; kind.names.arena_shooter*6=arena shooters; kind.names.hero_shooter*6=hero shooters;
    kind.names.rail_shooter*6=rail shooters; kind.names.cover_shooter*6=cover shooters; kind.names.looter_shooter*6=looter shooters; kind.names.extraction_shooter*6=extraction shooters;
    kind.names.tactical_shooter*6=tactical shooters; kind.names.military_shooter*6=military shooters; kind.names.military_sim*6=military sims; kind.names.flight_sim*6=flight sims;
    kind.names.vehicle_sim*6=vehicle sims; kind.names.immersive_sim*6=immersive sims; kind.names.mech_game*6=mechs; kind.names.run_and_gun*6=run and gun; kind.names.boss_rush*6=boss rushes;
    kind.names.kart_racer*6=kart racing; kind.names.arcade_racer*6=arcade racing; kind.names.street_racer*6=street racing; kind.names.futuristic_racer*6=future racing;
    kind.names.vehicular_combat*6=cars with guns; kind.names.tank_battle*6=tank battles; kind.names.space_combat*6=space battles; kind.names.naval_combat*6=ship battles;
    kind.names.battle_royale*6=battle royale`],
  ["action", "With others", `
    together.how.last_standing*6=the last one standing; together.meanness; together.friend_or_foe; together.how.sabotage*6=secret sabotage; together.how.voting*6=voting players out;
    together.how.send_junk*6=sending trouble to rivals; together.against*0; together.how.tournaments*6=tournaments; together.how.ranked*6=a ranked ladder; together.how.crossplay*6=friends on other platforms;
    together.how.drop_in*6=friends who drop in; together.how.whole_story_coop*6=the whole story together; together.how.uneven_skill*6=strong and weak players together;
    together.how.separate_coop*6=missions together; together.how.helper*6=a second person who helps; together.how.signals_only*6=signals without words; together.how.strangers_appear*6=strangers who slip in;
    together.how.friendly_strangers*6=strangers who help; together.how.raids*6=large raids; together.how.clans*6=guilds and clans; together.how.private_servers*6=your own server; together.different_roles;
    together.teamwork; together.how.teams*6=teams against each other; together.how.bots*6=bots for empty seats; together.how.free_for_all*6=everyone for themselves;
    together.how.one_copy*6=one copy for everybody; together.how.pass_around*6=passing the controller around; together.how.compare_scores*6=comparing scores; together.how.ghosts*6=racing against ghosts`],
  ["action", "Vehicles", `
    move.vehicles.karts*6=karts to race; move.vehicles.race_cars*6=race cars to drive; move.vehicles.cars*6=cars to drive; move.vehicles.trucks*6=trucks to drive;
    move.vehicles.farm_machines*6=tractors to drive; move.vehicles.buses*6=buses to drive; move.vehicles.trains*6=trains to drive; move.vehicles.tanks*6=tanks to drive; move.vehicles.planes*6=planes to fly;
    move.vehicles.helicopters*6=helicopters to fly; move.vehicles.boats*6=ships to steer; move.vehicles.submarines*6=submarines to steer; move.vehicles.airships*6=airships and balloons;
    move.vehicles.mechs*6=mechs to pilot; move.vehicles.spaceships*6=spaceships to fly; move.vehicles.hoverboards_gliders*6=gliders and hovercraft; move.vehicles.flying_creatures*6=dragons to fly;
    move.vehicles.horses*6=horses to ride; move.vehicles.skateboards*6=skateboards to ride; move.vehicles.bicycles*6=bicycles to ride; move.vehicles.motorcycles*6=motorcycles to ride;
    move.vehicles.quads_buggies*6=quads and buggies; move.vehicles.jet_skis_snowmobiles*6=jet skis and snowmobiles; move.vehicles.skis_snowboards*6=skis and snowboards to ride`],
  ["action", "Sports", `
    play.sports.snowboarding_skiing*6=skiing and snowboarding; play.sports.ice_skating_sleds*6=ice skating and sleds; play.sports.surfing*6=surfing; play.sports.skateboarding*6=skateboarding;
    play.sports.bmx*6=BMX; play.sports.rugby*6=rugby; play.sports.athletics*6=track and field; play.sports.swimming*6=swimming; play.sports.gymnastics*6=gymnastics; play.sports.shooting*6=sport shooting;
    play.sports.invented*6=an invented sport; play.sports.fishing*6=sport fishing; play.sports.hunting*6=hunting; play.sports.horse_racing*6=horse racing; play.sports.drag_racing*6=drag racing;
    play.sports.motorcycling*6=motorcycle racing; play.sports.motorsport*6=motorsport; play.sports.rally*6=rally and off-road; play.sports.karting*6=karting; play.sports.golf*6=golf;
    play.sports.bowling*6=bowling; play.sports.billiards*6=billiards; play.sports.darts*6=darts; play.sports.baseball*6=baseball; play.sports.tennis*6=tennis; play.sports.sailing_rowing*6=sailing and rowing;
    play.sports.cycling*6=cycling; play.sports.strength_training*6=strength training; play.sports.boxing*6=boxing; play.sports.martial_arts*6=judo and karate;
    play.sports.mixed_martial_arts*6=mixed martial arts; play.sports.pro_wrestling*6=pro wrestling; play.sports.cricket*6=cricket; play.sports.ice_hockey*6=ice hockey; play.sports.basketball*6=basketball;
    play.sports.volleyball*6=volleyball; play.sports.football*6=football; play.sports.american_football*6=American football`],
  ["action", "Rounds", `
    shape.matches*0; shape.endless*0; shape.replay*0; shape.runs; shape.deadline; shape.stages*0`],
  ["action", "Challenge", `
    challenge.retries; challenge.difficulty; challenge.harshness; challenge.endurance; challenge.mastery*0; challenge.rising`],
  ["brains", "Your own way", `
    shape.one_idea*0; shape.new_ideas; freedom.foreseen; freedom.experiments; freedom.approach; freedom.ways_to_win`],
  ["brains", "Commanding", `
    make.diplomacy; fight.armies; controls.multitasking*0; controls.indirect*0; controls.menus*0; controls.turn_based; together.deception; any.heists!; any.hacking`],
  ["brains", "Know-how", `
    growth.knowing; growth.lineup*0; growth.synergies`],
  ["brains", "Cards and boards", `
    play.drafting; play.merging; play.table_games.property_game*6=buying streets; play.completing_sets; play.gambling; play.table_games.slots*6=slot machines; play.table_games.roulette*6=roulette;
    play.table_games.blackjack*6=blackjack; play.table_games.poker*6=poker; play.table_games.shogi*6=shogi; play.table_games.hanafuda*6=hanafuda; play.table_games.dice_sets*6=dice;
    play.table_games.pachinko*6=pachinko; play.table_games.sudoku*6=sudoku; play.table_games.minesweeper*6=minesweeper; play.guiding; play.table_games.bingo*6=bingo;
    play.table_games.four_in_a_row*6=four in a row; play.table_games.battleships*6=battleships; play.table_games.reversi*6=reversi; play.table_games.dominoes*6=dominoes; play.table_games.checkers*6=checkers;
    play.table_games.mahjong_pairs*6=mahjong solitaire; play.table_games.uno_like*6=cards as in Uno; play.cards; play.deckbuilding!; play.table_games.invented*6=a card game of its own; play.board_game;
    play.table_games.chess*6=a game of chess`],
  ["brains", "Thinking", `
    any.chess; think.knowledge; think.words; think.narrowing; think.catching_lies; think.deduction; any.detective!; think.deciphering; think.items_and_riddles; think.observation; feel.aha!; think.logic;
    any.puzzles!; think.spatial; think.physics; think.chains; think.matching; think.room; think.placement; challenge.brain; think.plan_then_act*0; think.scouting; think.tactics!; challenge.luck;
    think.numbers; think.strategy!; think.optimizing; asks.learning*0; think.mind_games; asks.attention*0; think.remembering; challenge.opacity*0; think.rule_discovery; think.programming`],
  ["brains", "Thinking games", `
    kind.names.programming_game*6=programming games; kind.names.typing_game*6=typing games; kind.names.word_game*6=word games; kind.names.trivia*6=quizzes; kind.names.jigsaw*6=jigsaws;
    kind.names.political_sim*6=politics sims; kind.names.auto_battler*6=auto battlers; kind.names.tower_defense*6=tower defense; kind.names.moba*6=MOBAs; kind.names.solitaire_cards*6=solitaire;
    kind.names.four_x*6=4X; kind.names.wargame*6=wargames; kind.names.grand_strategy*6=grand strategy; kind.names.real_time_strategy*6=real-time strategy; kind.names.real_time_tactics*6=real-time tactics;
    kind.names.tactical_rpg*6=tactical RPGs; kind.names.turn_based_tactics*6=turn-based tactics; kind.names.deckbuilder*6=deckbuilders; kind.names.card_battler*6=card battlers;
    kind.names.trading_card_game*6=trading card games; kind.names.board_game*6=digital board games; kind.names.casino_game*6=casino games; kind.names.poker_game*6=poker games;
    kind.names.detective_game*6=detective games; kind.names.hidden_object*6=hidden objects; kind.names.escape_room*6=escape rooms; kind.names.first_person_puzzle*6=first-person puzzles;
    kind.names.physics_puzzle*6=physics puzzles; kind.names.picture_logic*6=picture logic; kind.names.logic_puzzle*6=logic puzzle games; kind.names.block_pushing*6=block pushing;
    kind.names.falling_blocks*6=falling blocks; kind.names.match_three*6=match three`],
  ["brains", "Puzzles", `
    think.puzzle_kinds.swap_match*6=swapping and matching colors; think.puzzle_kinds.sorting*6=sorting; think.puzzle_kinds.spot_difference*6=spotting differences;
    think.puzzle_kinds.memory*6=remembering pairs or orders; think.puzzle_kinds.sound*6=puzzles by ear; think.puzzle_kinds.two_people*6=puzzles for two;
    think.puzzle_kinds.world_itself*6=a world that is one puzzle; think.puzzle_kinds.machines*6=strange machines; think.puzzle_kinds.sliding_pushing*6=blocks to push;
    think.puzzle_kinds.mirrors_light*6=light beams and mirrors; think.puzzle_kinds.perspective*6=the right angle; think.puzzle_kinds.time*6=time as a tool;
    think.puzzle_kinds.copies_of_you*6=copies of yourself to work with; think.puzzle_kinds.gravity_direction*6=changing up and down; think.puzzle_kinds.balance*6=weight and balance;
    think.puzzle_kinds.build_contraption*6=building a contraption; think.puzzle_kinds.code_blocks*6=arranging commands; think.puzzle_kinds.pipes_wires*6=pipes and wires;
    think.puzzle_kinds.rotate_and_fit*6=pieces to turn and fit; think.puzzle_kinds.find_objects*6=hidden things to find; think.puzzle_kinds.inventory*6=objects to use;
    think.puzzle_kinds.codes*6=codes and ciphers; think.puzzle_kinds.riddles*6=riddles; think.puzzle_kinds.who_did_it*6=finding out who did it; think.puzzle_kinds.archive_search*6=searching an archive;
    think.puzzle_kinds.look_up_facts*6=looking up real facts; think.puzzle_kinds.crossword*6=crosswords; think.puzzle_kinds.picture_logic*6=pictures from numbers;
    think.puzzle_kinds.grid_logic*6=number grids; think.puzzle_kinds.line_drawing*6=lines to draw; think.puzzle_kinds.route*6=the best route; think.puzzle_kinds.maze*6=mazes`],
  ["world", "Places", `
    world.places.maze; world.places.liminal; world.places.dream; world.places.abstract*6=in no place at all; world.places.tabletop; world.places.food_land; world.places.heaven_sky; world.places.underwater;
    world.places.volcano; world.places.swamp; world.places.graveyard; world.places.temple; world.places.ruins; world.places.caves; world.places.dungeon; world.places.castle; world.places.village;
    world.places.forest!; world.places.mountains; world.places.snow_ice; world.places.desert; world.places.wasteland; world.places.junkyard; world.places.factory; world.places.laboratory;
    world.places.bunker; world.places.military_base; world.places.battlefield; world.places.world_map*6=on a map of countries; world.places.moon_mars; world.places.alien_planet; world.places.spaceship;
    world.places.space_station; world.places.open_space; world.places.galaxy_map*6=on a map of a galaxy; world.places.gym_dojo*6=in a gym or dojo; world.places.arena*6=in an arena; world.places.stadium;
    world.places.race_track; world.places.highway; world.places.harbor; world.places.ship; world.places.open_sea; world.places.island; world.places.coast_beach; world.places.jungle;
    world.places.savanna_steppe*6=in a savanna or steppe; world.places.river_lake; world.places.fields; world.places.farm; world.places.small_town; world.places.mine; world.places.tower; world.places.hell;
    world.places.inside_a_body; world.places.inside_a_computer; world.places.home; world.places.suburb; world.places.school; world.places.mall; world.places.shop; world.places.restaurant; world.places.hotel;
    world.places.museum; world.places.zoo; world.places.amusement_park; world.places.theater; world.places.stage_club; world.places.night_street; world.places.big_city; world.places.subway;
    world.places.sewer; world.places.prison; world.places.courtroom; world.places.office; world.places.construction_site; world.places.airport; world.places.casino; world.places.university;
    world.places.library; world.places.garden; world.places.mansion; world.places.asylum; world.places.hospital; world.places.police_station*6=in a police station; world.places.train_station;
    world.places.train`],
  ["world", "Things", `
    any.trains; any.wild_west; any.horses; any.dragons!; any.knights; any.magic; any.ghosts; any.vampires; any.zombies; any.spiders; any.insects; any.aliens; any.space!; any.robots; any.time_travel;
    any.dinosaurs; any.underwater; any.ships; any.aircraft; any.motorcycles; any.cars; any.toys; growth.collecting; growth.looks; any.fighting_game; any.japan; any.school; any.hospital; any.prison; any.dogs;
    any.cats; any.animals; any.snow`],
  ["world", "Weather", `
    world.season.winter!; world.season.autumn; world.season.spring*6=in spring; world.season.summer; world.season.sunny*6=in the sunshine; world.season.heat*6=in the heat; survive.needs;
    survive.harsh_nature; world.season.storm; world.season.changing_weather*6=in weather that changes; world.season.rain; world.season.fog; world.season.night; world.season.halloween; world.season.christmas`],
  ["world", "Open worlds", `
    kind.names.mmorpg*6=MMORPGs; kind.names.social_world*6=hangouts; kind.names.user_made_platform*6=games by players; kind.names.educational*6=games to learn from; kind.names.game_collection*6=collections;
    kind.names.space_sim*6=space sims; kind.names.open_world_action*6=open-world action; kind.names.open_world_racer*6=open-world racing`],
  ["world", "Pastimes", `
    play.pastimes.car_tuning*6=cars to tune; play.pastimes.bartending*6=drinks to mix; play.pastimes.stargazing*6=stars to watch; play.pastimes.watching_tv*6=TV to watch;
    play.pastimes.pub_games*6=bowling, darts or pool; play.pastimes.arcade_machines*6=arcade machines to play; play.pastimes.music_making*6=an instrument to play; play.pastimes.pets*6=animals to pet;
    play.pastimes.gardening*6=gardening on the side; play.pastimes.fishing*6=fishing on the side; play.pastimes.hunting*6=hunting on the side; play.pastimes.camping*6=camping on the side;
    play.pastimes.painting*6=painting on the side; play.pastimes.photography*6=photos on the side; play.pastimes.shopping*6=shopping on the side; play.pastimes.dancing*6=dancing on the side;
    play.pastimes.karaoke*6=karaoke on the side; play.pastimes.wrestling_boxing*6=fight clubs; play.pastimes.board_games*6=a board game inside; play.pastimes.card_games*6=a card game inside;
    play.pastimes.collecting_figures*6=cards or figures to collect; play.pastimes.museum*6=a museum to fill; play.pastimes.archaeology*6=digging for the past; play.pastimes.treasure_maps*6=treasure maps;
    play.pastimes.lockpicking*6=locks to pick; play.pastimes.brewing_alchemy*6=potions to brew`],
  ["world", "Times", `
    world.periods.made_up_time*6=in a time of its own; world.periods.middle_ages; world.periods.through_ages*6=through the ages; world.periods.prehistory; world.periods.antiquity;
    world.periods.renaissance*6=in the 15th to 17th century; world.periods.c18*6=in the 18th century; world.periods.c19; world.periods.wild_west; world.periods.today*6=today;
    world.periods.y2000s*6=in the 2000s; world.periods.y1990s; world.periods.y1980s!; world.periods.cold_war; world.periods.y1960s*6=in the 1960s; world.periods.y1970s*6=in the 1970s;
    world.periods.y1950s*6=in the 1950s; world.periods.interwar; world.periods.world_war_1*6=in the First World War; world.periods.world_war_2; world.periods.alternate_history*6=in a history that never was;
    world.periods.near_future*6=in the near future; world.periods.far_future`],
  ["world", "Creatures", `
    world.beings.aliens; world.beings.robots; world.beings.cyborgs; world.beings.mutants; world.beings.zombies; world.beings.vampires; world.beings.werewolves; world.beings.witches; world.beings.fairies;
    world.beings.mermaids; world.beings.sharks; world.beings.horses; world.beings.dogs; world.beings.cats; world.beings.birds; world.beings.monkeys; world.beings.dinosaurs; world.beings.insects;
    world.beings.spiders; world.beings.skeletons; world.beings.ghosts; world.beings.slimes; world.beings.dragons; world.beings.giants; world.beings.gods; world.beings.demons`],
  ["world", "Myths", `
    world.myths.christian*6=the Bible; world.myths.occult*6=tarot and the occult; world.myths.lovecraft*6=Lovecraft; world.myths.urban_legends*6=urban legends; world.myths.arabian*6=Arabian Nights;
    world.myths.arthurian*6=King Arthur; world.myths.voodoo*6=voodoo; world.myths.african*6=African myths; world.myths.slavic*6=Slavic myths; world.myths.mesoamerican*6=Aztec and Maya myths;
    world.myths.mesopotamian*6=Mesopotamian myths; world.myths.indian*6=Indian myths; world.myths.celtic*6=Celtic myths; world.myths.norse*6=Norse myths; world.myths.greek_roman*6=Greek and Roman myths;
    world.myths.egyptian*6=Egyptian myths; world.myths.japanese*6=Japanese myths; world.myths.chinese*6=Chinese myths; world.myths.korean*6=Korean myths; world.myths.native_american*6=Native American myths`],
  ["world", "Countries", `
    world.regions.north_america*6=in North America; world.regions.latin_america*6=in Latin America; world.regions.caribbean*6=in the Caribbean; world.regions.arctic*6=in the Arctic;
    world.regions.southeast_asia*6=in Southeast Asia; world.regions.korea*6=in Korea; world.regions.china*6=in China; world.regions.japan*6=in Japan; world.regions.australia_oceania*6=in Australia;
    world.regions.nordic*6=in the Nordic countries; world.regions.greece*6=in Greece; world.regions.egypt*6=in Egypt; world.regions.india*6=in India; world.regions.middle_east*6=in the Middle East;
    world.regions.central_asia*6=in Mongolia; world.regions.africa*6=in Africa; world.regions.north_africa*6=in North Africa; world.regions.turkey*6=in Turkey; world.regions.ukraine*6=in Ukraine;
    world.regions.poland*6=in Poland; world.regions.russia*6=in Russia; world.regions.eastern_europe*6=in Eastern Europe; world.regions.western_europe*6=in Western Europe; world.regions.germany*6=in Germany;
    world.regions.france*6=in France; world.regions.italy*6=in Italy; world.regions.spain_portugal*6=in Spain and Portugal; world.regions.britain_ireland*6=in Britain and Ireland;
    world.regions.whole_earth*6=all over the Earth; world.regions.brazil*6=in Brazil; world.regions.mexico*6=in Mexico; world.regions.canada*6=in Canada; world.regions.czechia*6=in Czechia`],
  ["world", "Made of", `
    look.technique.text_only; look.technique.vhs_crt; look.technique.low_poly*0; look.technique.toy_bricks; look.technique.paper; look.technique.clay; look.technique.live_action; look.technique.silhouettes;
    look.technique.black_white; look.technique.ink; look.technique.watercolor; look.technique.drawn_2d*0; look.technique.pixel_art`],
  ["world", "Seen from", `
    view.camera.side_scrolling*6=seen from the side; view.camera.auto_scrolling*6=scrolling by itself; view.camera.straight_down*6=seen straight from above; view.camera.over_table*6=seen over a table;
    view.camera.over_shoulder*6=seen over the shoulder; view.camera.cockpit*6=seen from a cockpit; view.camera.behind_vehicle*6=seen from behind the car; view.camera.split_screen*6=on a split screen;
    view.camera.single_screen*6=all on one screen; view.camera.still_pictures*0=in still pictures; view.camera.fake_computer*6=on a make-believe computer;
    view.camera.through_a_device*6=seen through a screen, phone or camera; view.camera.your_surroundings*6=in your own room; view.camera.tv_broadcast*6=like a TV broadcast;
    view.camera.far_behind*6=seen from well behind; view.camera.fixed_angles*6=seen from fixed angles; view.camera.isometric*6=seen slanted from above; view.camera.free_map*0=seen as a map`],
  ["world", "Look", `
    view.above*0; view.busy_screen*0; look.spectacle; look.flashy; look.anime; look.sexy; asks.aged*0; look.colors.earthy*6=earthy colors; look.colors.gray*6=washed-out colors;
    look.colors.cold*6=cold colors; look.colors.one_accent*6=one color that stands out; look.minimal; view.flat*0; look.retro; look.psychedelic; look.colors.neon*6=neon colors;
    look.colors.changing*6=colors that change; look.colors.warm*6=warm colors; look.colors.pastel*6=pastel colors; look.colors.candy*6=colors like candy; look.colors.sepia*6=like old photos; look.gothic;
    look.grotesque; look.gloomy; look.colors.dark*6=mostly dark; look.darkness; view.inside*0; look.lifelike*0; look.rich_detail*0; look.beautiful_places; look.animated; look.stylized*0; look.handmade;
    look.comic; look.colors.bright*6=bright colors; look.colorful*0; look.cute`],
  ["world", "Worlds", `
    world.cartoon*0; world.after_the_end!; world.oppressive_state; world.neon_future!; world.city; world.modern*0; world.realistic*0; world.past; world.military; world.space; world.high_tech; world.robots;
    world.machines_and_steam; world.time_bends; world.other_realities; world.dreamlike; world.beyond_understanding; world.undead; world.magic; world.medieval; world.wilderness; world.myth`],
  ["world", "Based on", `
    kind.drawn_from.legend*6=from a legend or classic tale; kind.drawn_from.internet_story*6=from an internet legend; kind.drawn_from.music_act*6=from a band or musician;
    kind.drawn_from.own_life*6=from the maker’s own life; kind.drawn_from.tabletop_rpg*6=from a tabletop RPG; kind.drawn_from.board_game*6=from a board or card game;
    kind.drawn_from.game_show*6=from a game show; kind.drawn_from.another_game*6=close to another game; kind.drawn_from.mod*6=once a mod; kind.drawn_from.guest_stars*6=with heroes from many worlds;
    kind.drawn_from.toys*6=from toys; kind.drawn_from.manga_anime*6=from manga or anime; kind.drawn_from.tv_series*6=from a TV series; kind.drawn_from.comic*6=from a comic;
    kind.drawn_from.film*6=from a film; kind.drawn_from.novel*6=from a book; kind.drawn_from.real_events*6=from real events; kind.drawn_from.real_person*6=about a real person;
    kind.drawn_from.real_league*6=from a real league or sport; kind.drawn_from.real_makes*6=with real cars`],
  ["world", "Exploring", `
    play.simulating; freedom.simulated; freedom.stories_happen; shape.generated; shape.daily_rhythm*0; freedom.order; freedom.own_goals; shape.sandbox; freedom.lasting_marks; freedom.living_world;
    shape.open_world; shape.vast; move.trekking; move.wayfinding; move.exploring; move.secrets; shape.interconnected; shape.dense; play.poking; shape.linear*0; play.outdoors; together.shared_world;
    together.player_economy`],
  ["good", "Be warned", `
    any.paid_luck*0; asks.money_pressure*0; asks.limited_time*0; asks.daily*0; asks.grind*0; asks.padding*0; asks.slow_start*0; asks.series_knowledge*0; warnings.sexual*0; warnings.language*0;
    warnings.violence*0; warnings.gore*0; any.animals_hurt*0`],
  ["good", "Fears", `
    warnings.phobias.rats*0=rats and mice; warnings.phobias.snakes*0=snakes; warnings.phobias.spiders*0=crawling spiders; warnings.phobias.insects*0=crawling insects;
    warnings.phobias.giant_things*0=giant things; warnings.phobias.sea_creatures*0=sea creatures; warnings.phobias.deep_water*0=deep water; warnings.phobias.heights*0=heights;
    warnings.phobias.motion_sickness*0=motion sickness; warnings.phobias.loud_noises*0=sudden loud noises; warnings.phobias.jump_scares*0=jump scares; warnings.phobias.being_chased*0=being chased;
    warnings.phobias.darkness*0=deep darkness; warnings.phobias.tight_spaces*0=tight spaces; warnings.phobias.needles_surgery*0=needles and surgery; warnings.phobias.vomit*0=vomiting;
    warnings.phobias.many_holes*0=clusters of holes; warnings.phobias.dolls_clowns*0=dolls or clowns`],
  ["good", "Good for", `
    good_for.watching; good_for.letting_off_steam; good_for.couch_friends!; good_for.with_partner; good_for.with_children!; good_for.first_game!; good_for.winding_down!; good_for.background;
    good_for.listening!; good_for.on_the_go`],
  ["good", "How long", `
    shape.length.h5_10; any.weekend_game*0; shape.length.h2_5; any.short_game; shape.length.under_2h!; shape.length.h40_80; any.long_game; shape.length.over_80h!; shape.length.no_finish;
    any.short_sessions*0`],
  ["good", "Tonight", `
    shape.sitting.m5_15; shape.sitting.under_5; shape.sitting.m15_30; shape.sitting.m30_60; shape.sitting.h1_2; shape.sitting.over_2h`],
  ["story", "Choices", `
    freedom.role; freedom.story_choices!; freedom.moral_choices`],
  ["story", "People", `
    people.judging; people.companion_kinds.recruits*6=people you can lose; people.reputation; people.scheming; people.persuading; people.talking; people.befriending; people.dating;
    story.bonds.new_love*6=new love; story.bonds.nonhuman_love*6=love with someone who isn’t human; story.bonds.human_machine*6=a human and a machine; people.companion_kinds.robot*6=a robot at your side;
    people.companion_kinds.crew*6=a crew at your side; story.bonds.team*6=a team; people.companion_kinds.party*6=a party of heroes; people.companions!; people.companion_kinds.friends*6=friends at your side;
    story.bonds.friends*6=old friends; story.bonds.mentor*6=a mentor and a student; story.bonds.rivals*6=old rivals; story.bonds.enemies_allied*6=enemies who must cooperate;
    story.bonds.comrades*6=comrades in war; people.companion_kinds.soldiers*6=fellow soldiers at your side; people.companion_kinds.horse*6=a horse at your side;
    people.companion_kinds.dog*6=a dog at your side; people.companion_kinds.cat*6=a cat at your side; people.companion_kinds.other_animal*6=another animal at your side;
    story.bonds.human_animal*6=a human and an animal; story.bonds.human_spirit*6=a human and a spirit; people.companion_kinds.spirit*6=a ghost at your side;
    people.companion_kinds.monster*6=a creature at your side; people.companion_kinds.caught_creatures*6=creatures you caught at your side; people.companion_kinds.child*6=a child at your side;
    story.bonds.mother_child*6=mother and child; story.bonds.father_child*6=father and child; story.bonds.siblings*6=brothers and sisters; people.companion_kinds.family*6=family members at your side;
    story.bonds.whole_family*6=a whole family; story.bonds.grandparents*6=grandparent and grandchild; people.companion_kinds.voice*6=a voice on the radio; story.bonds.work_partners*6=two partners at work;
    people.companion_kinds.partner*6=a partner at your side; story.bonds.couple*6=a couple; story.bonds.lost_love*6=lost love; story.bonds.queer_love*6=queer love`],
  ["story", "About", `
    any.queer; theme.sexuality_and_gender; any.love!; theme.machines; theme.history; theme.war; any.war; theme.heroism; theme.fate; theme.faith; theme.death; theme.grief; theme.family!; theme.revenge;
    theme.justice; theme.crime; theme.money; theme.politics; theme.oppression; theme.prejudice; theme.right_and_wrong; theme.guilt; theme.obsession; any.mental_health; theme.mind; theme.loneliness;
    theme.memory; theme.identity; theme.meaning; theme.humanity; theme.technology; theme.science; theme.survival; theme.nature; theme.community; theme.kindness; theme.friendship; theme.growing_up;
    theme.growing_old; theme.art; any.spies`],
  ["story", "You are", `
    lead.role.spy*6=as a spy; lead.role.hacker*6=as a hacker; lead.role.rebel*6=as a rebel; lead.role.prisoner*6=as a prisoner; lead.role.survivor*6=as a survivor; lead.ordinary_lead;
    lead.who.several_leads*6=as several people in turn; lead.who.woman*0; lead.who.man*0=as a man; lead.who.group*6=as a group; lead.role.commander*6=as a general; lead.role.ruler*6=as a ruler;
    lead.role.mayor*6=as a mayor; lead.role.builder*6=as a builder; lead.role.settler*6=as a settler; lead.role.farmer*6=as a farmer; lead.role.craftsman*6=as a craftsperson;
    lead.role.cleaner*6=as a cleaner; lead.role.cook*6=as a cook; lead.role.shopkeeper*6=as a shopkeeper; lead.role.trader*6=as a trader; lead.role.smuggler*6=as a smuggler; lead.role.pirate*6=as a pirate;
    lead.role.captain*6=as a captain; lead.role.astronaut*6=as an astronaut; lead.who.vehicle_only*6=as a vehicle; lead.role.racer*6=as a racing driver; lead.role.driver*6=as a courier;
    lead.who.anything*6=as anything you like; lead.role.card_player*6=as a gambler; lead.role.trainer*6=as a creature trainer; lead.who.child; lead.role.student*6=as a student; lead.who.teenager*0;
    lead.who.licensed_hero*6=as a hero you know; lead.role.superhero*6=as a superhero; any.superheroes; lead.who.alien; lead.who.robot; lead.role.soldier*6=as a soldier; lead.role.mercenary*6=as a mercenary;
    lead.role.cowboy*6=as a cowboy; lead.role.teacher*6=as a teacher; lead.role.detective*6=as a detective; lead.role.police*6=as police; lead.role.rescuer*6=as a firefighter; lead.who.dog; lead.who.cat!;
    lead.who.animal; lead.who.mascot*6=as a cartoon mascot; lead.who.dinosaur; lead.who.dragon; lead.role.viking*6=as a Viking; lead.role.idol*6=as an idol or dancer; lead.role.musician*6=as a musician;
    lead.who.trans*6=as a trans character; lead.who.queer*6=as a queer character; lead.role.artist*6=as an artist; lead.role.martial_artist*6=as a martial artist;
    lead.role.samurai_ninja*6=as a samurai or ninja; lead.role.assassin*6=as an assassin; lead.dark_lead; lead.role.gangster*6=as a gangster; lead.role.thief*6=as a thief;
    lead.role.priest*6=as a priest or cultist; lead.role.knight*6=as a knight; lead.role.wizard*6=as a witch or wizard; lead.who.fantasy_people*6=as an elf or a dwarf;
    lead.role.adventurer*6=as an adventurer; lead.role.prince_princess*6=as a prince or princess; lead.who.god; lead.who.force_of_nature*6=as a force of nature; lead.who.zombie*6=as a zombie;
    lead.who.ghost_or_dead; lead.role.ghost_hunter*6=as a ghost hunter; lead.role.hunter_fisher*6=as a hunter; lead.role.monster_hunter*6=as a monster hunter; lead.who.monster; lead.who.demon*6=as a demon;
    lead.who.vampire; lead.role.doctor*6=as a doctor; lead.role.scientist*6=as a scientist; lead.role.journalist*6=as a journalist; lead.role.lawyer*6=as a lawyer; lead.role.official*6=as a border guard;
    lead.who.heirs*6=as your own heirs; lead.role.parent*6=as a parent; lead.role.office_worker*6=as an office worker; lead.who.insect; lead.who.tiny; lead.who.object;
    lead.who.silent*6=as somebody who never speaks; lead.who.disabled*6=as somebody with a disability; lead.who.old_person; lead.who.person_of_color*6=as a person of color;
    lead.who.real_person*6=as a real person; lead.role.athlete*6=as an athlete; lead.role.manager*6=as a coach`],
  ["story", "Telling", `
    story.told_through.commentary*6=with commentators; story.told_through.host*6=with a host; story.told_through.comments_on_you*6=where the game talks about you; story.knows_it_is_a_game;
    story.turns_into_something_else; story.out_of_order; story.unreliable; story.open_to_interpretation; story.symbolic; story.poetic; story.in_pieces; story.told_by_places;
    story.told_through.notes*6=told in found notes; story.told_through.radio*6=told over the radio; story.told_through.news*6=told in news and headlines;
    story.told_through.chat*6=told in messages and screens; story.told_through.live_action*6=told by filmed actors; story.told_through.narrator*6=told by a narrator;
    story.told_through.comics*6=told in comic panels; story.told_through.no_words*6=told without words; story.told_through.songs*6=told in songs; story.told_through.item_texts*6=told through its items;
    shape.quests*0; shape.side_content; story.world_at_stake; story.lore; story.complexity; story.twists; story.villain; shape.set_pieces; story.cutscenes*0; story.own_hero*0; story.personal*0;
    story.characters; story.dialogue*0; story.importance*0; story.mystery!; story.slow_burn; asks.reading; story.told_through.events*0=little events to decide; story.everyday`],
  ["story", "Kinds of story", `
    story.kind_of_story.slice_of_life*6=stories of everyday life; story.kind_of_story.love_story*6=love stories; story.kind_of_story.romantic_comedy*6=romantic comedies; story.kind_of_story.comedy*6=comedy;
    story.kind_of_story.childrens_story*6=stories for children; story.kind_of_story.fairy_tale*6=fairy tales; story.kind_of_story.adventure*6=treasure hunts; story.kind_of_story.high_fantasy*6=epic fantasy;
    story.kind_of_story.sword_sorcery*6=swords and sorcery; story.kind_of_story.swashbuckler*6=pirates and swordsmen; story.kind_of_story.history_story*6=historical drama;
    story.kind_of_story.courtroom*6=courtroom drama; story.kind_of_story.royal_drama*6=royal drama; story.kind_of_story.political*6=political stories; story.kind_of_story.war_story*6=war stories;
    story.kind_of_story.giant_robots*6=giant robots; story.kind_of_story.space_opera*6=space opera; story.kind_of_story.hard_science*6=science fiction close to science;
    story.kind_of_story.disaster*6=disasters; story.kind_of_story.body_horror*6=body horror; story.kind_of_story.folk_horror*6=folk horror; story.kind_of_story.gothic_horror*6=gothic horror;
    story.kind_of_story.dark_fantasy*6=dark fantasy; story.kind_of_story.urban_fantasy*6=fantasy in our world; story.kind_of_story.after_the_end*6=after the end of the world;
    story.kind_of_story.dystopia*6=dystopia; story.kind_of_story.cyberpunk*6=cyberpunk; story.kind_of_story.noir*6=film noir; story.kind_of_story.thriller*6=thrillers; story.kind_of_story.spy*6=spy stories;
    story.kind_of_story.sports_story*6=sports stories; story.kind_of_story.school_story*6=school stories; story.kind_of_story.coming_of_age*6=stories of growing up;
    story.kind_of_story.family_story*6=family stories; story.kind_of_story.ghost_story*6=ghost stories; story.kind_of_story.monster_story*6=monster stories;
    story.kind_of_story.survival_story*6=survival stories; story.kind_of_story.zombie_story*6=zombie stories; story.kind_of_story.b_movie*6=trashy on purpose; story.kind_of_story.slasher*6=slashers;
    story.kind_of_story.magical_girl*6=magical girls; story.kind_of_story.autobiographical*6=the maker’s own life; story.kind_of_story.heist*6=a heist story; story.kind_of_story.western*6=westerns;
    story.kind_of_story.road_story*6=road trips; story.kind_of_story.tragedy*6=tragedies; story.kind_of_story.philosophical*6=philosophical stories; story.kind_of_story.time_travel*6=time travel stories;
    story.kind_of_story.alien_story*6=alien stories; story.kind_of_story.superhero*6=superhero stories; story.kind_of_story.martial_arts*6=kung fu stories; story.kind_of_story.gangster*6=gangster stories;
    story.kind_of_story.police*6=police stories; story.kind_of_story.detective*6=detective stories; story.kind_of_story.whodunit*6=whodunits`],
  ["story", "Events", `
    story.motifs.murder_mystery; story.motifs.serial_killer; story.motifs.cult; story.motifs.prophecy*6=with a prophecy; story.motifs.chosen_one*6=with the chosen one;
    story.motifs.ancient_evil*6=with an ancient evil; story.motifs.powerful_object*6=with a powerful object; story.motifs.lost_civilization; story.motifs.last_human;
    story.motifs.machine_revolt*6=with machines that turn on us; story.motifs.you_are_the_villain*6=where you turn out to be the villain; story.motifs.reborn*6=where you are born again;
    story.motifs.transported*6=where you land in another world; story.motifs.parallel_worlds*6=with parallel worlds; story.motifs.worlds_in_books*6=with worlds inside books;
    story.motifs.body_swap*6=with bodies that are swapped; story.motifs.possession*6=with possession; story.motifs.curse; story.motifs.deal_with_devil*6=with a deal with the devil;
    story.motifs.resurrection*6=with a way back from death; story.motifs.heroic_sacrifice*6=with a sacrifice; story.motifs.found_family; story.motifs.road_trip;
    story.motifs.alien_invasion*6=with an alien invasion; story.motifs.first_contact; story.motifs.stranded; story.motifs.ordinary_turns_strange*6=where the ordinary turns strange;
    story.motifs.whom_to_trust*6=where nobody can be trusted; story.motifs.imprisoned*6=where you are locked up; story.motifs.underdog*6=where the underdog wins; story.motifs.tournament*6=with a tournament;
    story.motifs.death_game; story.motifs.trapped_in_a_game*6=trapped in a game; story.motifs.making_a_game*6=about making games; story.motifs.dream_or_simulation*6=with a dream or simulation;
    story.motifs.inner_voices*6=with voices in your head; story.motifs.other_self*6=with your other self; story.motifs.clones*6=with clones; story.motifs.double*6=with twins and doubles;
    story.motifs.double_life*6=with a double life; story.motifs.school_life*6=with school life; story.motifs.love_triangle*6=with a love triangle; story.motifs.monster_friend;
    story.motifs.betrayal*6=with a friend who betrays you; story.motifs.hidden_mastermind*6=with a hidden mastermind; story.motifs.amnesia; story.motifs.time_loop!;
    story.motifs.time_travel*6=with time travel; story.motifs.changing_past*6=where you change the past; story.motifs.switching_sides*6=with people who change sides;
    story.motifs.experiment*6=with experiments on people; story.motifs.evil_company; story.motifs.conspiracy*6=with a conspiracy; story.motifs.secret_society*6=with a secret society;
    story.motifs.small_town_secret; story.motifs.missing_person; story.motifs.haunted_house; story.motifs.haunted_by_past*6=with a past that haunts; story.motifs.redemption*6=with something to make up for;
    story.motifs.fallen_hero*6=with a hero who falls; story.motifs.dying_hero*6=with a hero who is dying; story.motifs.pandemic*6=with a plague; story.motifs.court_intrigue*6=with intrigue at court`],
  ["story", "Ending", `
    story.ending.cliffhanger*6=a cliffhanger; story.ending.open*6=an open ending; story.ending.shock*6=an ending that shocks; story.ending.sad*6=a sad ending; story.ending.bittersweet*6=a bittersweet ending;
    story.ending.several*6=several endings; story.ending.secret_ending*6=a hidden true ending; story.ending.happy*6=a happy ending`],
  ["story", "Story games", `
    kind.names.otome*6=otome; kind.names.dating_sim*6=dating sims; kind.names.visual_novel*6=visual novels; kind.names.text_adventure*6=text adventures; kind.names.narrative_adventure*6=story adventures;
    kind.names.point_and_click*6=point and click; kind.names.fmv_game*6=filmed games; kind.names.interactive_drama*6=interactive films; kind.names.walking_sim*6=walking simulators;
    kind.names.crpg*6=classic RPGs; kind.names.jrpg*6=JRPGs`],
  ["building", "Growth", `
    growth.team; growth.technology; growth.ever_bigger; play.watching_it_run; growth.generations`],
  ["building", "In charge of", `
    make.in_charge_of.family_line*6=a family over generations; make.in_charge_of.species_or_life*6=a species to guide; make.in_charge_of.planet*6=a planet to run;
    make.in_charge_of.space_empire*6=a space empire to run; make.in_charge_of.space_program*6=a space program to run; make.in_charge_of.school*6=a school to run;
    make.in_charge_of.racing_team*6=a racing team to run; make.in_charge_of.dungeon*6=a dungeon to run; make.in_charge_of.hospital*6=a hospital to run; make.in_charge_of.gang*6=a gang to run;
    make.in_charge_of.cult*6=a cult to run; make.in_charge_of.sports_club*6=a sports club to run; make.in_charge_of.film_tv*6=a film studio to run; make.in_charge_of.game_studio*6=a game studio to run;
    make.in_charge_of.company*6=a company to run; make.in_charge_of.transport*6=transport lines to run; make.in_charge_of.factory*6=a factory to run; make.in_charge_of.colony*6=a colony to run;
    make.in_charge_of.village*6=a village to run; make.in_charge_of.city*6=a city to run; make.in_charge_of.country*6=a country to run; make.in_charge_of.army_base*6=an army base to run;
    make.in_charge_of.crew_ship*6=a ship and its crew; make.in_charge_of.caravan*6=an expedition to lead; make.in_charge_of.museum*6=a museum to run; make.in_charge_of.park_zoo*6=a park or zoo to run;
    make.in_charge_of.band_studio*6=a band to manage; make.in_charge_of.hotel*6=a hotel to run; make.in_charge_of.restaurant*6=a restaurant to run; make.in_charge_of.shop*6=a shop to run;
    make.in_charge_of.household*6=a household to run; make.in_charge_of.farm*6=a farm to run`],
  ["building", "Building games", `
    kind.names.farming_sim*6=farming sims; kind.names.life_sim*6=life sims; kind.names.raising_sim*6=raising sims; kind.names.monster_collector*6=monster collectors; kind.names.job_sim*6=job simulators;
    kind.names.cooking_game*6=cooking games; kind.names.time_management*6=time management; kind.names.sports_manager*6=sports managers; kind.names.management_sim*6=management sims;
    kind.names.tycoon*6=tycoons; kind.names.trading_game*6=trading games; kind.names.god_game*6=god games; kind.names.merge_game*6=merge games; kind.names.idle_game*6=idle games;
    kind.names.factory_game*6=factory games; kind.names.survival_crafting*6=survival and crafting; kind.names.colony_sim*6=colony sims; kind.names.city_builder*6=city builders`],
  ["building", "Building", `
    make.building_kinds.roads_zones*6=roads and zones; make.building_kinds.plans*6=workers who build for you; make.building_kinds.on_a_grid*6=building on a grid;
    make.building_kinds.single_blocks*6=building with blocks; make.building_kinds.terrain*6=ground to shape; make.building_kinds.tracks_routes*6=tracks to lay; make.building_kinds.bridges*6=bridges to build;
    make.building_kinds.free_placing*6=building without a grid; make.building_kinds.defenses*6=walls and defenses; make.building_kinds.ready_rooms*6=rooms to place;
    make.building_kinds.furniture*6=furniture to place; make.building_kinds.machines*6=pipes and conveyor belts; make.building_kinds.vehicles*6=vehicles to build`],
  ["building", "Making", `
    make.tinkering; make.creating; make.decorating!; make.dressing_up; make.creatures!; make.caring; make.farming!; any.fishing; any.food; make.cooking!; make.honest_work; make.business; make.trading;
    make.leading_people; make.settlement!; make.production!; make.building; make.digging; make.gathering; make.crafting; survive.carrying*0; shape.home_base!`],
];

export interface Word {
  /** Its place in the round. */
  at: number;
  address: string;
  text: string;
  area: Place;
  /** How much it says by itself, from 0 to 1. */
  worth: number;
  isFirst: boolean;
}
/** A group of words. */
export interface Land {
  area: Place;
  name: string;
  /** Its first word in the round, and the one after its last. */
  from: number;
  to: number;
}

function read(): { round: Word[]; lands: Land[] } {
  const round: Word[] = [];
  const lands = ROUND.map(([area, name, words]): Land => {
    const from = round.length;
    for (const entry of words.split(";")) {
      const [, address = "", first, worth = "10", own] = /^\s*([a-z0-9_.]+)(!?)(?:\*(\d+))?(?:=(.+))?$/s.exec(entry) ?? [];
      round.push({ at: round.length, address, text: own ?? WORDS.get(address)?.text ?? address, area, worth: Number(worth) / 10, isFirst: first === "!" });
    }
    return { area, name, from, to: round.length };
  });
  return { round, lands };
}

export const { round: ROUND_OF_WORDS, lands: LANDS } = read();
const byAddress = new Map(ROUND_OF_WORDS.map((word) => [word.address, word]));
export const wordAt = (address: string): Word | undefined => byAddress.get(address);
