import { WORDS } from "../feel/words.ts";
import { GROUPS, type Place, slugOf } from "./groups.ts";

/**
 * All words of the planet in their round, by the name of their group.
 * `groups.ts` has the order of those. Neighbours are related, across the groups
 * as well, so the order is worked out and not alphabetical. Behind an address:
 *
 * - `!`: one of the few that speak for their area, and stand larger
 * - `*6`: how much it says by itself, from 0 to 10. 10 where nothing stands
 * - `=trains`: what it is called. Where nothing stands, the sentence has a word for it (`feel/words.ts`)
 */
const IN_GROUP: Record<string, string> = {
  "Feelings": `
    feel.attachment; feel.hope; feel.romance; feel.sorrow; feel.melancholy!; feel.food_for_thought; feel.bad_conscience; feel.bleakness; feel.loneliness; feel.tension; feel.stress; feel.adrenaline!;
    feel.triumph; feel.maddening; feel.push_luck; feel.one_more; feel.flow; feel.satisfying; feel.order; feel.calm!; feel.coziness!; feel.encouraged; feel.cheerful; feel.playfulness; feel.mischief;
    feel.mayhem!; feel.over_the_top; feel.cool; feel.power; feel.grandeur; feel.wonder; feel.curiosity; shape.quiet_stretches*0; play.waiting; play.pretend; feel.on_stage; feel.nostalgia`,
  "Horror": `
    feel.unease; feel.vulnerability; feel.fear!; any.horror; kind.names.psychological_horror*6=psychological horror; kind.names.survival_horror*6=survival horror;
    kind.names.hide_horror*6=horror without weapons; kind.names.horror_co_op*6=co-op horror; kind.names.asymmetric_horror*6=one hunts, all run; feel.scares.hunted*6=something that hunts you;
    feel.scares.defenseless*6=nothing to defend yourself with; feel.scares.darkness*6=fear of the dark; feel.scares.slow_dread*6=slow dread; feel.scares.false_safety*6=false safety;
    feel.scares.madness*6=losing your mind; feel.scares.unknowable*6=things beyond understanding; world.beyond_understanding; story.kind_of_story.folk_horror*6=folk horror;
    story.kind_of_story.gothic_horror*6=gothic horror; story.kind_of_story.body_horror*6=body horror; story.kind_of_story.slasher*6=slashers; feel.scares.evil_children_toys*6=evil children or toys;
    feel.scares.ghosts_curses*6=ghosts and curses; feel.scares.friendly_spooky*6=friendly spooks`,
  "Humor": `
    humor.parody; humor.self_aware; humor.deadpan; humor.wit; humor.satire; humor.dark; humor.crude; humor.amount!; humor.absurd; humor.slapstick`,
  "Party": `
    humor.players; together.party; kind.names.party_game*6=party games; kind.names.co_op_chaos*6=co-op chaos; together.hanging_out; kind.names.social_world*6=hangouts;
    together.how.pass_around*6=passing the controller around; together.how.one_copy*6=one copy for everybody; kind.names.social_deduction*6=social deduction; together.how.voting*6=voting players out;
    together.how.sabotage*6=secret sabotage`,
  "How it sounds": `
    sound.voices*0; sound.effects; sound.soundscape; sound.listening; sound.silence; sound.styles.no_music*6=with almost no music; sound.quiet_music; sound.moods.relaxed*6=relaxed music;
    sound.moods.dreamy*6=dreamy music; sound.moods.hopeful*6=hopeful music; sound.moods.sad*6=sad music; sound.moods.lonely*6=lonely music; sound.moods.mysterious*6=mysterious music;
    sound.moods.menacing*6=menacing music; sound.moods.tense*6=tense music; sound.moods.aggressive*6=aggressive music; sound.driving_music; sound.moods.heroic*6=heroic music;
    sound.moods.epic*6=epic music; sound.moods.solemn*6=solemn music; sound.moods.romantic*6=romantic music; sound.moods.nostalgic*6=nostalgic music; sound.moods.hypnotic*6=hypnotic music;
    sound.moods.cool*6=cool music; sound.music*0; sound.reactive; sound.moods.catchy*6=catchy music; sound.moods.cheerful*6=cheerful music; sound.moods.funny*6=funny music;
    sound.moods.festive*6=festive music`,
  "Music styles": `
    sound.styles.latin*6=with Latin music; sound.styles.reggae*6=with reggae; sound.styles.world_music*6=with music of the region; sound.styles.celtic*6=with Celtic music; sound.styles.folk;
    sound.styles.medieval*6=with tavern music; sound.styles.country*6=with country music; sound.styles.guitar; sound.styles.blues*6=with blues; sound.styles.jazz;
    sound.styles.funk_soul*6=with funk and soul; sound.styles.r_and_b*6=with R&B; sound.styles.radio*6=with radio stations; sound.styles.opera*6=with opera; sound.styles.classical; sound.styles.choir;
    sound.styles.orchestral*6=with an orchestra; sound.styles.marches*6=with marches; sound.styles.piano; sound.styles.ambient*6=with ambient music; sound.styles.lofi; sound.styles.chiptune;
    sound.styles.synthwave; sound.styles.electronic*6=with electronic music; sound.styles.techno*6=with techno; sound.styles.trance*6=with trance; sound.styles.eurobeat*6=with Eurobeat;
    sound.styles.house_disco*6=with house and disco; sound.styles.dubstep*6=with dubstep; sound.styles.industrial*6=with industrial music; sound.styles.metal; sound.styles.punk*6=with punk;
    sound.styles.rock; sound.styles.indie*6=with indie rock; sound.styles.licensed_songs*6=with songs you know; sound.styles.songs_with_vocals*6=with lyrics; sound.styles.hip_hop;
    sound.styles.pop*6=with pop; sound.styles.k_pop*6=with K-pop; sound.styles.j_pop*6=with J-pop; sound.styles.vocaloid*6=with Vocaloid`,
  "Rhythm": `
    any.singing; kind.names.singing_game*6=karaoke; any.music; kind.names.music_maker*6=music makers; sound.you_play_it; play.rhythm; kind.names.rhythm_game*6=rhythm games; any.dancing;
    kind.names.dance_game*6=dance games; play.body_and_voice; kind.names.fitness_game*6=workouts; asks.exertion`,
  "Sports": `
    play.sports.strength_training*6=strength training; play.sports.gymnastics*6=gymnastics; play.sports.swimming*6=swimming; play.sports.athletics*6=track and field; play.sports.cycling*6=cycling;
    play.sports.bmx*6=BMX; play.sports.skateboarding*6=skateboarding; play.sports.surfing*6=surfing; play.sports.snowboarding_skiing*6=skiing and snowboarding;
    play.sports.ice_skating_sleds*6=ice skating and sleds; kind.names.extreme_sports*6=extreme sports; play.tricks; play.sports.sailing_rowing*6=sailing and rowing; play.sports.fishing*6=sport fishing;
    play.sports.hunting*6=hunting; play.sports.shooting*6=sport shooting; play.sports.billiards*6=billiards; play.sports.darts*6=darts; play.sports.bowling*6=bowling; play.sports.golf*6=golf;
    play.sports.cricket*6=cricket; play.sports.baseball*6=baseball; play.sports.tennis*6=tennis; play.sports.volleyball*6=volleyball; play.ball; play.sport; kind.names.arcade_sports*6=arcade sports;
    kind.names.sports_sim*6=realistic sports; play.sports.basketball*6=basketball; play.sports.football*6=football; play.sports.american_football*6=American football; play.sports.rugby*6=rugby;
    play.sports.ice_hockey*6=ice hockey; play.sports.invented*6=an invented sport; play.sports.pro_wrestling*6=pro wrestling; play.sports.mixed_martial_arts*6=mixed martial arts;
    play.sports.martial_arts*6=judo and karate; play.sports.boxing*6=boxing; kind.names.combat_sports*6=boxing and wrestling`,
  "Racing": `
    play.sports.horse_racing*6=horse racing; play.sports.motorcycling*6=motorcycle racing; kind.names.futuristic_racer*6=future racing; kind.names.kart_racer*6=kart racing;
    play.sports.karting*6=karting; kind.names.arcade_racer*6=arcade racing; move.racing!; together.how.ghosts*6=racing against ghosts; move.ways.boosting*6=boosts and nitro;
    move.ways.drifting*6=drifting; kind.names.street_racer*6=street racing; play.sports.drag_racing*6=drag racing; kind.names.open_world_racer*6=open-world racing; move.driving;
    kind.names.sim_racer*6=realistic racing; play.sports.motorsport*6=motorsport; play.sports.rally*6=rally and off-road`,
  "Vehicles": `
    move.vehicles.karts*6=karts to race; move.vehicles.race_cars*6=race cars to drive; move.vehicles.cars*6=cars to drive; move.vehicles.motorcycles*6=motorcycles to ride;
    move.vehicles.bicycles*6=bicycles to ride; move.vehicles.skateboards*6=skateboards to ride; move.vehicles.horses*6=horses to ride; move.vehicles.quads_buggies*6=quads and buggies;
    move.vehicles.trucks*6=trucks to drive; move.vehicles.farm_machines*6=tractors to drive; move.vehicles.buses*6=buses to drive; move.vehicles.trains*6=trains to drive;
    kind.names.vehicle_sim*6=vehicle sims; move.vehicles.skis_snowboards*6=skis and snowboards to ride; move.vehicles.jet_skis_snowmobiles*6=jet skis and snowmobiles;
    move.vehicles.boats*6=ships to steer; move.vehicles.submarines*6=submarines to steer; move.vehicles.airships*6=airships and balloons; move.vehicles.helicopters*6=helicopters to fly;
    move.vehicles.planes*6=planes to fly; kind.names.flight_sim*6=flight sims; kind.names.space_sim*6=space sims; move.vehicles.spaceships*6=spaceships to fly; kind.names.space_combat*6=space battles;
    kind.names.naval_combat*6=ship battles; move.vehicles.tanks*6=tanks to drive; kind.names.tank_battle*6=tank battles; fight.vehicle_combat; kind.names.vehicular_combat*6=cars with guns;
    kind.names.mech_game*6=mechs; move.vehicles.mechs*6=mechs to pilot; move.vehicles.hoverboards_gliders*6=gliders and hovercraft; move.vehicles.flying_creatures*6=dragons to fly`,
  "Moving": `
    move.flying; move.ways.free_flight*6=free flight; move.ways.orbits*6=flying in orbits; move.ways.zero_gravity*6=floating without weight; move.ways.jetpack*6=a jetpack;
    move.ways.teleport*6=teleport; move.ways.gliding*6=gliding; move.ways.falling*6=falling and skydiving; move.ways.fast_travel*0=fast travel; move.riding; move.sailing; move.diving;
    move.ways.grid_steps*6=moving square by square; move.ways.crawling*6=crawling through vents; move.ways.rolling*6=rolling; move.ways.sliding*6=sliding;
    move.ways.skating_grinding*6=skating and grinding; move.ways.ziplines*6=ziplines; move.speed; kind.names.endless_runner*6=endless runners; kind.names.obstacle_race*6=obstacle races; move.dodging;
    move.jumping!; move.ways.double_jump*6=double jumps; move.ways.dash*6=dash; move.ways.wall_jump*6=jumping off walls; move.ways.wall_running*6=running on walls; move.acrobatics; move.climbing;
    move.ways.climb_anything*6=climbing almost anything; move.ways.grappling_hook*6=a grappling hook; move.ways.swinging*6=swinging; kind.names.platformer_3d*6=3D platformers;
    kind.names.collectathon*6=collectathons; kind.names.cinematic_platformer*6=cinematic platformers; kind.names.puzzle_platformer*6=puzzle platformers;
    kind.names.precision_platformer*6=hard platformers`,
  "Controls": `
    controls.precision; controls.tight; controls.reactions; controls.pace*0; controls.aiming; controls.impact; controls.heft; play.scripted_moments*0; controls.mashing; controls.many_inputs;
    controls.unusual_controls; controls.hands; controls.clumsy; controls.balance; controls.momentum; controls.physical`,
  "Arcade": `
    play.minigames; kind.names.game_collection*6=collections; kind.names.pinball*6=pinball; kind.names.maze_chase*6=maze chases; kind.names.brick_breaker*6=brick breakers;
    kind.names.arcade_classic*6=arcade classics; play.multiplier; together.how.compare_scores*6=comparing scores; growth.rank; growth.grades; shape.matches*0; shape.deadline; challenge.rising;
    shape.endless*0; shape.stages*0; shape.replay*0`,
  "Challenge": `
    challenge.mastery*0; challenge.retries; shape.runs; challenge.endurance; fight.quick_death; challenge.difficulty; challenge.harshness; kind.names.boss_rush*6=boss rushes;
    kind.names.rage_game*6=rage games`,
  "Role-playing": `
    growth.pickups; growth.within_round; kind.names.survivors_like*6=survivors-likes; kind.names.action_roguelike*6=action roguelikes; kind.names.roguelike*6=roguelikes; growth.across_runs;
    kind.names.soulslike*6=soulslikes; kind.names.dungeon_crawler*6=dungeon crawlers; kind.names.loot_rpg*6=loot RPGs; growth.loot; growth.earning*0; kind.names.action_rpg*6=action RPGs;
    growth.levels*0; growth.builds; growth.new_abilities; growth.beyond_fighting; kind.names.crpg*6=classic RPGs; kind.names.jrpg*6=JRPGs; kind.names.tactical_rpg*6=tactical RPGs;
    kind.names.mmorpg*6=MMORPGs; kind.names.monster_collector*6=monster collectors; growth.roster`,
  "Powers": `
    play.power.absorbing; play.power.changing_size; play.power.changing_rules; play.power.switch_worlds; play.power.gravity; play.power.rewind_time; play.power.slow_or_stop_time;
    play.power.telekinesis; play.power.possession; play.power.talking_to_dead*0; play.power.photo_camera; play.power.radio; play.power.drones; play.power.hacking; play.power.invisibility;
    play.power.cloning; play.power.portals; play.power.paint_ink; play.power.growing_plants; play.power.magnetism; play.power.shape_shifting`,
  "Fighting": `
    fight.powers; fight.supporting; fight.squad; fight.territory; fight.holding_ground; fight.positioning; fight.bullet_weaving; fight.destruction; fight.bosses!; fight.giant_foes; fight.crowds;
    kind.names.musou*6=one against thousands; kind.names.hack_and_slash*6=hack and slash; kind.names.character_action*6=stylish action; fight.combos; fight.attack_first; fight.amount*0;
    fight.dodge_and_block; fight.duels; any.fighting_game; kind.names.fighting_2d*6=2D fighting games; kind.names.fighting_3d*6=3D fighting games; kind.names.platform_fighter*6=platform fighters;
    kind.names.beat_em_up*6=beat ’em ups; fight.fists; fight.blades!; fight.bows_and_throws`,
  "Weapons": `
    fight.weapons.bare_hands*6=bare hands; fight.weapons.thrown*6=thrown weapons; fight.weapons.odd_weapons*6=absurd weapons; fight.weapons.improvised*6=anything as a weapon;
    fight.weapons.clubs*6=clubs and bats; fight.weapons.daggers*6=daggers and knives; fight.weapons.axes*6=axes; fight.weapons.shields*6=shields; fight.weapons.bows*6=bows and crossbows;
    fight.weapons.magic*6=magic to fight with; fight.weapons.swords*6=swords; fight.weapons.greatswords*6=huge swords and hammers; fight.weapons.spears*6=spears and polearms;
    fight.weapons.whips_chains*6=whips and chains; fight.weapons.chainsaws*6=chainsaws; fight.weapons.flamethrowers*6=flamethrowers; fight.weapons.heavy_weapons*6=rocket launchers;
    fight.weapons.explosives*6=bombs and grenades; fight.weapons.stomping*6=jumping on heads; fight.weapons.ram*6=ramming; fight.weapons.stun*6=knocking people out; fight.weapons.traps*6=traps;
    fight.weapons.turrets*6=turrets; fight.weapons.energy_weapons*6=lasers; fight.weapons.artillery*6=artillery and missiles; fight.weapons.vehicle_weapons*6=guns on a vehicle or ship;
    fight.weapons.machine_guns*6=machine guns; fight.guns!; fight.weapons.shotguns*6=shotguns; fight.weapons.pistols*6=pistols; fight.weapons.rifles*6=rifles;
    fight.weapons.sniper_rifles*6=sniper rifles; fight.weapons.firearms_old*6=muskets`,
  "Shooters": `
    kind.names.fixed_shooter*6=fixed shooters; kind.names.shoot_em_up*6=shoot ’em ups; kind.names.bullet_hell*6=bullet hell; kind.names.twin_stick*6=twin-stick shooters;
    kind.names.run_and_gun*6=run and gun; kind.names.rail_shooter*6=rail shooters; kind.names.cover_shooter*6=cover shooters; kind.names.retro_shooter*6=retro shooters;
    kind.names.arena_shooter*6=arena shooters; kind.names.hero_shooter*6=hero shooters; kind.names.looter_shooter*6=looter shooters; kind.names.horde_shooter*6=horde shooters;
    kind.names.military_shooter*6=military shooters; kind.names.military_sim*6=military sims; kind.names.tactical_shooter*6=tactical shooters; kind.names.extraction_shooter*6=extraction shooters;
    kind.names.battle_royale*6=battle royale`,
  "Survival": `
    survive.extraction; kind.names.survival_crafting*6=survival and crafting; survive.carrying*0; survive.needs; survive.scarcity; survive.illness; survive.pursuer; survive.hiding; fight.stealth!`,
  "With others": `
    together.how.bots*6=bots for empty seats; together.how.private_servers*6=your own server; together.player_economy; together.shared_world; together.how.clans*6=guilds and clans;
    together.how.raids*6=large raids; together.how.strangers_appear*6=strangers who slip in; together.how.friendly_strangers*6=strangers who help; together.how.signals_only*6=signals without words;
    together.how.helper*6=a second person who helps; together.how.uneven_skill*6=strong and weak players together; together.how.drop_in*6=friends who drop in;
    together.how.crossplay*6=friends on other platforms; together.how.separate_coop*6=missions together; together.how.whole_story_coop*6=the whole story together; together.with; any.multiplayer*0;
    together.different_roles; together.teamwork; together.how.teams*6=teams against each other; together.against*0; together.how.ranked*6=a ranked ladder; together.how.tournaments*6=tournaments;
    together.how.last_standing*6=the last one standing; together.how.free_for_all*6=everyone for themselves; together.how.send_junk*6=sending trouble to rivals; together.meanness; together.deception;
    together.friend_or_foe`,
  "Strategy": `
    make.diplomacy; kind.names.political_sim*6=politics sims; kind.names.four_x*6=4X; kind.names.grand_strategy*6=grand strategy; kind.names.wargame*6=wargames; fight.armies;
    kind.names.real_time_strategy*6=real-time strategy; kind.names.real_time_tactics*6=real-time tactics; controls.multitasking*0; controls.indirect*0; play.guiding;
    kind.names.tower_defense*6=tower defense; kind.names.moba*6=MOBAs; kind.names.auto_battler*6=auto battlers; growth.lineup*0; think.scouting; think.plan_then_act*0; think.tactics!; think.strategy!;
    kind.names.turn_based_tactics*6=turn-based tactics; controls.turn_based; controls.menus*0`,
  "Cards and boards": `
    any.chess; play.table_games.chess*6=a game of chess; play.table_games.shogi*6=shogi; play.table_games.checkers*6=checkers; play.table_games.reversi*6=reversi;
    play.table_games.four_in_a_row*6=four in a row; play.table_games.battleships*6=battleships; play.board_game; kind.names.board_game*6=digital board games;
    play.table_games.property_game*6=buying streets; play.table_games.dice_sets*6=dice; play.table_games.dominoes*6=dominoes; play.table_games.mahjong_pairs*6=mahjong solitaire;
    play.table_games.hanafuda*6=hanafuda; play.table_games.bingo*6=bingo; play.table_games.pachinko*6=pachinko; play.table_games.slots*6=slot machines; play.table_games.roulette*6=roulette;
    play.gambling; kind.names.casino_game*6=casino games; play.table_games.blackjack*6=blackjack; play.table_games.poker*6=poker; kind.names.poker_game*6=poker games;
    kind.names.solitaire_cards*6=solitaire; play.table_games.uno_like*6=cards as in Uno; play.cards; play.completing_sets; play.drafting; play.deckbuilding!; kind.names.deckbuilder*6=deckbuilders;
    kind.names.card_battler*6=card battlers; kind.names.trading_card_game*6=trading card games; play.table_games.invented*6=a card game of its own`,
  "Thinking": `
    challenge.luck; think.mind_games; think.narrowing; challenge.opacity*0; kind.names.trivia*6=quizzes; think.knowledge; kind.names.educational*6=games to learn from;
    think.puzzle_kinds.riddles*6=riddles; kind.names.word_game*6=word games; think.words; think.puzzle_kinds.crossword*6=crosswords; kind.names.typing_game*6=typing games; think.remembering;
    asks.attention*0; asks.learning*0; feel.aha!; challenge.brain; think.rule_discovery; growth.knowing; shape.one_idea*0; shape.new_ideas; growth.synergies; freedom.experiments; freedom.foreseen;
    freedom.approach; freedom.ways_to_win; think.placement; think.optimizing; think.numbers; think.programming; kind.names.programming_game*6=programming games`,
  "Puzzles": `
    think.puzzle_kinds.code_blocks*6=arranging commands; think.puzzle_kinds.build_contraption*6=building a contraption; think.puzzle_kinds.machines*6=strange machines;
    think.puzzle_kinds.pipes_wires*6=pipes and wires; think.puzzle_kinds.balance*6=weight and balance; think.physics; kind.names.physics_puzzle*6=physics puzzles; think.chains;
    think.puzzle_kinds.gravity_direction*6=changing up and down; think.puzzle_kinds.copies_of_you*6=copies of yourself to work with; think.puzzle_kinds.time*6=time as a tool;
    think.puzzle_kinds.perspective*6=the right angle; think.puzzle_kinds.mirrors_light*6=light beams and mirrors; kind.names.first_person_puzzle*6=first-person puzzles;
    think.puzzle_kinds.world_itself*6=a world that is one puzzle; think.puzzle_kinds.two_people*6=puzzles for two; think.puzzle_kinds.sound*6=puzzles by ear; think.puzzle_kinds.maze*6=mazes;
    think.puzzle_kinds.route*6=the best route; think.puzzle_kinds.line_drawing*6=lines to draw; think.puzzle_kinds.sliding_pushing*6=blocks to push; kind.names.block_pushing*6=block pushing;
    any.puzzles!; think.logic; kind.names.logic_puzzle*6=logic puzzle games; think.puzzle_kinds.grid_logic*6=number grids; play.table_games.sudoku*6=sudoku; play.table_games.minesweeper*6=minesweeper;
    think.puzzle_kinds.picture_logic*6=pictures from numbers; kind.names.picture_logic*6=picture logic; think.spatial; kind.names.jigsaw*6=jigsaws;
    think.puzzle_kinds.rotate_and_fit*6=pieces to turn and fit; think.room; kind.names.falling_blocks*6=falling blocks; think.matching; kind.names.match_three*6=match three;
    think.puzzle_kinds.swap_match*6=swapping and matching colors; kind.names.merge_game*6=merge games; play.merging; think.puzzle_kinds.sorting*6=sorting;
    think.puzzle_kinds.memory*6=remembering pairs or orders; think.puzzle_kinds.spot_difference*6=spotting differences; think.puzzle_kinds.inventory*6=objects to use; think.items_and_riddles`,
  "Detective work": `
    kind.names.escape_room*6=escape rooms; think.puzzle_kinds.codes*6=codes and ciphers; think.deciphering; kind.names.hidden_object*6=hidden objects;
    think.puzzle_kinds.find_objects*6=hidden things to find; think.observation; kind.names.detective_game*6=detective games; any.detective!; think.deduction;
    think.puzzle_kinds.who_did_it*6=finding out who did it; think.catching_lies; think.puzzle_kinds.archive_search*6=searching an archive; think.puzzle_kinds.look_up_facts*6=looking up real facts`,
  "Exploring": `
    shape.linear*0; freedom.own_goals; shape.sandbox; play.poking; freedom.simulated; play.simulating; kind.names.immersive_sim*6=immersive sims; freedom.stories_happen; freedom.living_world;
    freedom.lasting_marks; shape.daily_rhythm*0; play.outdoors; move.trekking; shape.vast; shape.open_world; kind.names.open_world_action*6=open-world action; freedom.order;
    kind.names.action_adventure*6=action adventures; move.exploring; move.wayfinding; move.secrets; shape.interconnected; kind.names.metroidvania!*6=metroidvanias; shape.dense; shape.generated`,
  "Pastimes": `
    play.pastimes.lockpicking*6=locks to pick; play.pastimes.treasure_maps*6=treasure maps; play.pastimes.archaeology*6=digging for the past; play.pastimes.museum*6=a museum to fill;
    play.pastimes.collecting_figures*6=cards or figures to collect; growth.collecting; growth.looks; play.pastimes.shopping*6=shopping on the side; play.pastimes.car_tuning*6=cars to tune;
    play.pastimes.wrestling_boxing*6=fight clubs; play.pastimes.arcade_machines*6=arcade machines to play; play.pastimes.card_games*6=a card game inside;
    play.pastimes.board_games*6=a board game inside; play.pastimes.pub_games*6=bowling, darts or pool; play.pastimes.karaoke*6=karaoke on the side; play.pastimes.dancing*6=dancing on the side;
    play.pastimes.music_making*6=an instrument to play; play.pastimes.watching_tv*6=TV to watch; play.pastimes.bartending*6=drinks to mix; play.pastimes.brewing_alchemy*6=potions to brew;
    play.pastimes.painting*6=painting on the side; play.pastimes.photography*6=photos on the side; play.pastimes.pets*6=animals to pet; play.pastimes.gardening*6=gardening on the side;
    play.pastimes.fishing*6=fishing on the side; play.pastimes.hunting*6=hunting on the side; play.pastimes.camping*6=camping on the side; play.pastimes.stargazing*6=stars to watch`,
  "In town": `
    world.places.garden; world.places.zoo; world.places.amusement_park; world.places.museum; world.places.theater; world.places.stage_club; world.places.night_street; world.places.big_city;
    world.places.subway; world.places.train_station; world.places.train; world.places.airport; world.places.harbor; world.places.highway; world.places.race_track; world.places.stadium;
    world.places.arena*6=in an arena; world.places.gym_dojo*6=in a gym or dojo; world.places.casino; world.places.hotel; world.places.restaurant; world.places.shop; world.places.mall;
    world.places.office; world.places.construction_site; world.places.factory; world.places.laboratory; world.places.junkyard; world.places.sewer; world.places.prison;
    world.places.police_station*6=in a police station; world.places.courtroom; world.places.military_base; world.places.hospital; world.places.asylum; world.places.university; world.places.school;
    world.places.library; world.places.home; world.places.suburb; world.places.small_town; world.places.village; world.places.mansion`,
  "Countries": `
    world.regions.canada*6=in Canada; world.regions.north_america*6=in North America; world.regions.mexico*6=in Mexico; world.regions.caribbean*6=in the Caribbean;
    world.regions.latin_america*6=in Latin America; world.regions.brazil*6=in Brazil; world.regions.spain_portugal*6=in Spain and Portugal; world.regions.italy*6=in Italy;
    world.regions.greece*6=in Greece; world.regions.france*6=in France; world.regions.germany*6=in Germany; world.regions.western_europe*6=in Western Europe;
    world.regions.britain_ireland*6=in Britain and Ireland; world.regions.nordic*6=in the Nordic countries; world.regions.arctic*6=in the Arctic; world.regions.czechia*6=in Czechia;
    world.regions.poland*6=in Poland; world.regions.ukraine*6=in Ukraine; world.regions.eastern_europe*6=in Eastern Europe; world.regions.russia*6=in Russia; world.regions.central_asia*6=in Mongolia;
    world.regions.turkey*6=in Turkey; world.regions.middle_east*6=in the Middle East; world.regions.egypt*6=in Egypt; world.regions.north_africa*6=in North Africa; world.regions.africa*6=in Africa;
    world.regions.india*6=in India; world.regions.southeast_asia*6=in Southeast Asia; world.regions.australia_oceania*6=in Australia; world.regions.china*6=in China; world.regions.korea*6=in Korea;
    world.regions.japan*6=in Japan; world.regions.whole_earth*6=all over the Earth`,
  "Past and future": `
    world.periods.prehistory; world.periods.antiquity; world.periods.middle_ages; world.periods.renaissance*6=in the 15th to 17th century; world.periods.c18*6=in the 18th century; world.periods.c19;
    world.periods.wild_west; world.periods.world_war_1*6=in the First World War; world.periods.interwar; world.periods.world_war_2; world.periods.y1950s*6=in the 1950s;
    world.periods.y1960s*6=in the 1960s; world.periods.y1970s*6=in the 1970s; world.periods.cold_war; world.periods.y1980s!; world.periods.y1990s; world.periods.y2000s*6=in the 2000s;
    world.periods.today*6=today; world.periods.near_future*6=in the near future; world.periods.far_future; world.periods.alternate_history*6=in a history that never was;
    world.periods.through_ages*6=through the ages; world.periods.made_up_time*6=in a time of its own`,
  "Nature": `
    world.season.christmas; world.season.winter!; world.places.snow_ice; world.places.mountains; world.places.caves; world.places.volcano; world.places.desert; world.season.heat*6=in the heat;
    world.places.wasteland; survive.harsh_nature; world.wilderness; world.places.savanna_steppe*6=in a savanna or steppe; world.places.jungle; world.places.swamp; world.places.river_lake;
    world.places.island; world.places.coast_beach; world.places.open_sea; world.places.underwater; world.season.summer; world.season.sunny*6=in the sunshine; world.season.spring*6=in spring;
    world.places.fields; world.places.farm; world.places.forest!; world.season.autumn; world.season.halloween; world.season.night; world.season.fog; world.season.rain; world.season.storm;
    world.season.changing_weather*6=in weather that changes`,
  "Creatures": `
    world.beings.sharks; world.beings.mermaids; world.beings.fairies; world.beings.witches; world.beings.werewolves; world.beings.vampires; world.beings.zombies; world.beings.mutants;
    world.beings.cyborgs; world.beings.robots; world.beings.aliens; world.beings.slimes; world.beings.insects; world.beings.spiders; world.beings.skeletons; world.beings.ghosts; world.beings.demons;
    world.beings.gods; world.beings.giants; world.beings.dragons; world.beings.dinosaurs; world.beings.birds; world.beings.monkeys; world.beings.cats; world.beings.dogs; world.beings.horses`,
  "All about": `
    any.horses; any.dogs; any.cats; any.animals; any.insects; any.spiders; any.dinosaurs; any.dragons!; any.magic; any.ghosts; any.vampires; any.zombies; any.robots; any.aliens; any.space!;
    any.time_travel; any.aircraft; any.trains; any.cars; any.motorcycles; any.heists!; any.hacking; any.prison; any.hospital; any.school; any.toys; any.japan; any.ninjas_samurai; any.knights;
    any.vikings; any.wild_west; any.pirates; any.ships; any.underwater; any.snow`,
  "Strange places": `
    world.places.heaven_sky; world.places.galaxy_map*6=on a map of a galaxy; world.places.open_space; world.places.space_station; world.places.spaceship; world.places.moon_mars;
    world.places.alien_planet; world.places.inside_a_computer; world.places.inside_a_body; world.places.food_land; world.places.tabletop; world.places.abstract*6=in no place at all; world.places.dream;
    world.places.liminal; world.places.maze; world.places.hell; world.places.graveyard; world.places.mine; world.places.dungeon; world.places.tower; world.places.castle; world.places.temple;
    world.places.ruins; world.places.bunker; world.places.battlefield; world.places.ship; world.places.world_map*6=on a map of countries`,
  "Myths": `
    world.myths.christian*6=the Bible; world.myths.occult*6=tarot and the occult; world.myths.lovecraft*6=Lovecraft; world.myths.urban_legends*6=urban legends; world.myths.arabian*6=Arabian Nights;
    world.myths.arthurian*6=King Arthur; world.myths.voodoo*6=voodoo; world.myths.african*6=African myths; world.myths.slavic*6=Slavic myths; world.myths.mesoamerican*6=Aztec and Maya myths;
    world.myths.mesopotamian*6=Mesopotamian myths; world.myths.indian*6=Indian myths; world.myths.celtic*6=Celtic myths; world.myths.norse*6=Norse myths;
    world.myths.greek_roman*6=Greek and Roman myths; world.myths.egyptian*6=Egyptian myths; world.myths.japanese*6=Japanese myths; world.myths.chinese*6=Chinese myths;
    world.myths.korean*6=Korean myths; world.myths.native_american*6=Native American myths`,
  "Kinds of world": `
    world.myth; world.magic=a world of magic; world.medieval; world.undead; world.past; world.military; world.machines_and_steam; world.robots=a world of robots; world.high_tech;
    world.space=out in space; world.neon_future!; world.oppressive_state; world.after_the_end!; world.city; world.modern*0; world.realistic*0; world.time_bends; world.other_realities; world.dreamlike;
    world.cartoon*0`,
  "Based on": `
    kind.drawn_from.legend*6=from a legend or classic tale; kind.drawn_from.internet_story*6=from an internet legend; kind.drawn_from.music_act*6=from a band or musician;
    kind.drawn_from.own_life*6=from the maker’s own life; kind.drawn_from.tabletop_rpg*6=from a tabletop RPG; kind.drawn_from.board_game*6=from a board or card game;
    kind.drawn_from.game_show*6=from a game show; kind.drawn_from.another_game*6=close to another game; kind.drawn_from.mod*6=once a mod; kind.drawn_from.guest_stars*6=with heroes from many worlds;
    kind.drawn_from.toys*6=from toys; kind.drawn_from.manga_anime*6=from manga or anime; kind.drawn_from.tv_series*6=from a TV series; kind.drawn_from.comic*6=from a comic;
    kind.drawn_from.film*6=from a film; kind.drawn_from.novel*6=from a book; kind.drawn_from.real_events*6=from real events; kind.drawn_from.real_person*6=about a real person;
    kind.drawn_from.real_league*6=from a real league or sport; kind.drawn_from.real_makes*6=with real cars`,
  "Look": `
    look.technique.live_action; look.technique.vhs_crt; look.lifelike*0; look.rich_detail*0; look.beautiful_places; look.spectacle; look.flashy; look.animated; look.sexy; asks.aged*0; look.grotesque;
    look.gloomy; look.gothic; look.psychedelic; look.stylized*0; look.anime; look.cute; look.comic; look.technique.drawn_2d*0; look.technique.watercolor; look.technique.ink; look.technique.silhouettes;
    look.technique.paper; look.technique.clay; look.technique.toy_bricks; look.handmade; look.minimal; look.technique.low_poly*0; look.retro; look.technique.pixel_art; look.technique.text_only`,
  "Colors": `
    look.technique.black_white; look.colors.one_accent*6=one color that stands out; look.darkness; look.colors.dark*6=mostly dark; look.colors.gray*6=washed-out colors; look.colors.cold*6=cold colors;
    look.colors.earthy*6=earthy colors; look.colors.sepia*6=like old photos; look.colors.warm*6=warm colors; look.colors.pastel*6=pastel colors; look.colors.candy*6=colors like candy;
    look.colors.bright*6=bright colors; look.colorful*0; look.colors.changing*6=colors that change; look.colors.neon*6=neon colors`,
  "Seen from": `
    view.inside*0; view.camera.cockpit*6=seen from a cockpit; view.camera.your_surroundings*6=in your own room; view.camera.over_shoulder*6=seen over the shoulder;
    view.camera.behind_vehicle*6=seen from behind the car; view.camera.far_behind*6=seen from well behind; view.camera.fixed_angles*6=seen from fixed angles;
    view.camera.split_screen*6=on a split screen; view.camera.isometric*6=seen slanted from above; view.above*0; view.camera.free_map*0=seen as a map;
    view.camera.straight_down*6=seen straight from above; view.camera.over_table*6=seen over a table; view.camera.side_scrolling*6=seen from the side; view.camera.auto_scrolling*6=scrolling by itself;
    view.flat*0; view.camera.single_screen*6=all on one screen; view.camera.still_pictures*0=in still pictures; view.camera.tv_broadcast*6=like a TV broadcast;
    view.camera.through_a_device*6=seen through a screen, phone or camera; view.camera.fake_computer*6=on a make-believe computer; view.busy_screen*0`,
  "Good for": `
    good_for.watching; good_for.letting_off_steam; good_for.couch_friends!; good_for.with_partner; good_for.with_children!; good_for.first_game!; good_for.winding_down!; good_for.background;
    good_for.listening!; good_for.on_the_go`,
  "How long": `
    any.short_sessions*0; shape.sitting.under_5; shape.sitting.m5_15; shape.sitting.m15_30; shape.sitting.m30_60; shape.sitting.h1_2; shape.sitting.over_2h; any.short_game; shape.length.under_2h!;
    shape.length.h2_5; any.weekend_game*0; shape.length.h5_10; any.long_game; shape.length.h40_80; shape.length.over_80h!; shape.length.no_finish`,
  "Time and money": `
    any.paid_luck*0; asks.money_pressure*0; asks.limited_time*0; asks.daily*0; asks.grind*0; asks.padding*0; asks.slow_start*0; asks.series_knowledge*0`,
  "Be warned": `
    warnings.phobias.heights*0=heights; warnings.phobias.motion_sickness*0=motion sickness; warnings.phobias.deep_water*0=deep water; warnings.phobias.sea_creatures*0=sea creatures;
    warnings.phobias.giant_things*0=giant things; warnings.phobias.snakes*0=snakes; warnings.phobias.rats*0=rats and mice; warnings.phobias.insects*0=crawling insects;
    warnings.phobias.spiders*0=crawling spiders; warnings.phobias.many_holes*0=clusters of holes; warnings.phobias.tight_spaces*0=tight spaces; warnings.phobias.darkness*0=deep darkness;
    warnings.phobias.being_chased*0=being chased; warnings.phobias.jump_scares*0=jump scares; warnings.phobias.loud_noises*0=sudden loud noises; warnings.phobias.dolls_clowns*0=dolls or clowns;
    warnings.phobias.needles_surgery*0=needles and surgery; warnings.phobias.vomit*0=vomiting; any.animals_hurt*0; warnings.gore*0; warnings.violence*0; warnings.language*0; warnings.sexual*0`,
  "Secrets and lies": `
    story.motifs.serial_killer; story.motifs.murder_mystery; story.motifs.missing_person; story.motifs.haunted_house; story.motifs.small_town_secret; story.motifs.cult;
    story.motifs.secret_society*6=with a secret society; story.motifs.conspiracy*6=with a conspiracy; story.motifs.evil_company; story.motifs.experiment*6=with experiments on people;
    story.motifs.inner_voices*6=with voices in your head; story.motifs.other_self*6=with your other self; story.motifs.double*6=with twins and doubles; story.motifs.double_life*6=with a double life;
    story.motifs.amnesia; story.motifs.haunted_by_past*6=with a past that haunts; story.motifs.ordinary_turns_strange*6=where the ordinary turns strange;
    story.motifs.dream_or_simulation*6=with a dream or simulation; story.motifs.whom_to_trust*6=where nobody can be trusted; story.motifs.you_are_the_villain*6=where you turn out to be the villain;
    story.motifs.hidden_mastermind*6=with a hidden mastermind; story.motifs.betrayal*6=with a friend who betrays you; story.motifs.switching_sides*6=with people who change sides; people.scheming;
    story.motifs.court_intrigue*6=with intrigue at court`,
  "Adventures": `
    story.kind_of_story.swashbuckler*6=pirates and swordsmen; story.kind_of_story.adventure*6=treasure hunts; story.motifs.lost_civilization; story.motifs.road_trip;
    story.kind_of_story.road_story*6=road trips; story.motifs.stranded; story.kind_of_story.survival_story*6=survival stories; story.motifs.imprisoned*6=where you are locked up;
    story.motifs.death_game; story.motifs.trapped_in_a_game*6=trapped in a game; story.motifs.tournament*6=with a tournament; story.motifs.underdog*6=where the underdog wins; story.world_at_stake;
    story.motifs.heroic_sacrifice*6=with a sacrifice; story.motifs.dying_hero*6=with a hero who is dying; story.motifs.fallen_hero*6=with a hero who falls;
    story.motifs.redemption*6=with something to make up for; story.kind_of_story.disaster*6=disasters; story.motifs.pandemic*6=with a plague; story.motifs.last_human`,
  "Magic and sci-fi": `
    story.kind_of_story.after_the_end*6=after the end of the world; story.kind_of_story.dystopia*6=dystopia; story.kind_of_story.cyberpunk*6=cyberpunk; story.kind_of_story.giant_robots*6=giant robots;
    story.motifs.machine_revolt*6=with machines that turn on us; story.motifs.clones*6=with clones; story.kind_of_story.hard_science*6=science fiction close to science;
    story.kind_of_story.space_opera*6=space opera; story.kind_of_story.alien_story*6=alien stories; story.motifs.first_contact; story.motifs.alien_invasion*6=with an alien invasion;
    story.kind_of_story.superhero*6=superhero stories; story.kind_of_story.magical_girl*6=magical girls; story.motifs.transported*6=where you land in another world;
    story.motifs.worlds_in_books*6=with worlds inside books; story.motifs.parallel_worlds*6=with parallel worlds; story.motifs.time_loop!; story.kind_of_story.time_travel*6=time travel stories;
    story.motifs.time_travel*6=with time travel; story.motifs.changing_past*6=where you change the past; story.motifs.body_swap*6=with bodies that are swapped;
    story.motifs.reborn*6=where you are born again; story.motifs.resurrection*6=with a way back from death; story.motifs.possession*6=with possession;
    story.motifs.deal_with_devil*6=with a deal with the devil; story.motifs.curse; story.kind_of_story.ghost_story*6=ghost stories; story.kind_of_story.zombie_story*6=zombie stories;
    story.kind_of_story.monster_story*6=monster stories; story.kind_of_story.urban_fantasy*6=fantasy in our world; story.kind_of_story.dark_fantasy*6=dark fantasy;
    story.motifs.ancient_evil*6=with an ancient evil; story.motifs.powerful_object*6=with a powerful object; story.motifs.prophecy*6=with a prophecy; story.motifs.chosen_one*6=with the chosen one;
    story.kind_of_story.sword_sorcery*6=swords and sorcery; story.kind_of_story.high_fantasy*6=epic fantasy; story.kind_of_story.fairy_tale*6=fairy tales`,
  "Kinds of story": `
    story.kind_of_story.childrens_story*6=stories for children; story.kind_of_story.comedy*6=comedy; story.kind_of_story.romantic_comedy*6=romantic comedies;
    story.kind_of_story.love_story*6=love stories; story.kind_of_story.slice_of_life*6=stories of everyday life; story.kind_of_story.family_story*6=family stories;
    story.kind_of_story.coming_of_age*6=stories of growing up; story.kind_of_story.school_story*6=school stories; story.motifs.school_life*6=with school life;
    story.kind_of_story.sports_story*6=sports stories; story.kind_of_story.autobiographical*6=the maker’s own life; story.motifs.making_a_game*6=about making games;
    story.kind_of_story.philosophical*6=philosophical stories; story.kind_of_story.tragedy*6=tragedies; story.kind_of_story.royal_drama*6=royal drama;
    story.kind_of_story.history_story*6=historical drama; story.kind_of_story.war_story*6=war stories; story.kind_of_story.political*6=political stories;
    story.kind_of_story.courtroom*6=courtroom drama; story.kind_of_story.police*6=police stories; story.kind_of_story.detective*6=detective stories; story.kind_of_story.whodunit*6=whodunits;
    story.kind_of_story.noir*6=film noir; story.kind_of_story.gangster*6=gangster stories; story.kind_of_story.heist*6=a heist story; story.kind_of_story.spy*6=spy stories;
    story.kind_of_story.thriller*6=thrillers; story.kind_of_story.western*6=westerns; story.kind_of_story.martial_arts*6=kung fu stories; story.kind_of_story.b_movie*6=trashy on purpose`,
  "Plot and cast": `
    story.everyday; story.characters; story.dialogue*0; story.own_hero*0; story.personal*0; story.importance*0; shape.set_pieces; story.villain; story.twists; story.mystery!; story.slow_burn;
    story.complexity; story.lore; shape.quests*0; shape.side_content`,
  "How it is told": `
    asks.reading; kind.names.text_adventure*6=text adventures; kind.names.visual_novel*6=visual novels; kind.names.otome*6=otome; kind.names.dating_sim*6=dating sims;
    kind.names.interactive_drama*6=interactive films; kind.names.fmv_game*6=filmed games; story.told_through.live_action*6=told by filmed actors; story.cutscenes*0;
    kind.names.point_and_click*6=point and click; kind.names.narrative_adventure*6=story adventures; kind.names.walking_sim*6=walking simulators; story.told_by_places;
    story.told_through.item_texts*6=told through its items; story.told_through.notes*6=told in found notes; story.told_through.chat*6=told in messages and screens;
    story.told_through.news*6=told in news and headlines; story.told_through.radio*6=told over the radio; story.told_through.songs*6=told in songs; story.told_through.no_words*6=told without words;
    story.told_through.comics*6=told in comic panels; story.told_through.narrator*6=told by a narrator; story.told_through.commentary*6=with commentators; story.told_through.host*6=with a host;
    story.told_through.comments_on_you*6=where the game talks about you; story.knows_it_is_a_game; story.turns_into_something_else; story.out_of_order; story.in_pieces; story.unreliable;
    story.open_to_interpretation; story.symbolic; story.poetic`,
  "Choices and endings": `
    freedom.story_choices!; freedom.moral_choices; story.told_through.events*0=little events to decide; people.judging; people.companion_kinds.recruits*6=people you can lose; people.reputation;
    people.persuading; freedom.role; story.ending.happy*6=a happy ending; story.ending.bittersweet*6=a bittersweet ending; story.ending.sad*6=a sad ending; story.ending.shock*6=an ending that shocks;
    story.ending.cliffhanger*6=a cliffhanger; story.ending.open*6=an open ending; story.ending.several*6=several endings; story.ending.secret_ending*6=a hidden true ending`,
  "Big themes": `
    any.queer; theme.sexuality_and_gender; any.love!; theme.machines; theme.technology; theme.science; theme.history; theme.politics; theme.oppression; theme.prejudice; theme.money; theme.crime;
    theme.justice; theme.right_and_wrong; theme.guilt; theme.revenge; any.war; theme.war=what war does; theme.heroism; theme.survival; theme.fate; theme.faith; theme.meaning; theme.death; theme.grief;
    theme.loneliness; any.mental_health; theme.mind; theme.obsession; theme.memory; theme.identity; theme.humanity; theme.nature; theme.art; theme.growing_old; theme.growing_up; theme.friendship;
    theme.kindness; theme.community; theme.family!`,
  "People": `
    story.motifs.found_family; story.bonds.whole_family*6=a whole family; story.bonds.grandparents*6=grandparent and grandchild; story.bonds.mother_child*6=mother and child;
    story.bonds.father_child*6=father and child; story.bonds.siblings*6=brothers and sisters; people.companion_kinds.child*6=a child at your side;
    people.companion_kinds.family*6=family members at your side; people.talking; people.befriending; people.dating; story.bonds.new_love*6=new love; story.bonds.couple*6=a couple;
    story.bonds.lost_love*6=lost love; story.motifs.love_triangle*6=with a love triangle; story.bonds.queer_love*6=queer love; story.bonds.nonhuman_love*6=love with someone who isn’t human;
    story.bonds.human_machine*6=a human and a machine; people.companion_kinds.robot*6=a robot at your side; people.companion_kinds.voice*6=a voice on the radio;
    story.bonds.work_partners*6=two partners at work; people.companion_kinds.partner*6=a partner at your side; people.companions!; people.companion_kinds.crew*6=a crew at your side;
    story.bonds.team*6=a team; people.companion_kinds.party*6=a party of heroes; people.companion_kinds.friends*6=friends at your side; story.bonds.friends*6=old friends;
    story.bonds.mentor*6=a mentor and a student; story.bonds.rivals*6=old rivals; story.bonds.enemies_allied*6=enemies who must cooperate; story.bonds.comrades*6=comrades in war;
    people.companion_kinds.soldiers*6=fellow soldiers at your side; people.companion_kinds.horse*6=a horse at your side; people.companion_kinds.dog*6=a dog at your side;
    people.companion_kinds.cat*6=a cat at your side; people.companion_kinds.other_animal*6=another animal at your side; story.bonds.human_animal*6=a human and an animal;
    people.companion_kinds.caught_creatures*6=creatures you caught at your side; people.companion_kinds.monster*6=a creature at your side; story.motifs.monster_friend;
    people.companion_kinds.spirit*6=a ghost at your side; story.bonds.human_spirit*6=a human and a spirit`,
  "Who you are": `
    lead.who.ghost_or_dead; lead.who.zombie*6=as a zombie; lead.who.vampire; lead.who.demon*6=as a demon; lead.who.monster; lead.who.alien; lead.who.robot; lead.who.vehicle_only*6=as a vehicle;
    lead.who.object; lead.who.force_of_nature*6=as a force of nature; lead.who.god; lead.who.dragon; lead.who.dinosaur; lead.who.insect; lead.who.tiny; lead.who.animal; lead.who.cat!; lead.who.dog;
    lead.who.mascot*6=as a cartoon mascot; lead.who.fantasy_people*6=as an elf or a dwarf; lead.who.anything*6=as anything you like; lead.ordinary_lead; lead.role.parent*6=as a parent; lead.who.child;
    lead.who.teenager*0; lead.who.old_person; lead.who.woman*0; lead.who.man*0=as a man; lead.who.trans*6=as a trans character; lead.who.queer*6=as a queer character;
    lead.who.person_of_color*6=as a person of color; lead.who.disabled*6=as somebody with a disability; lead.who.silent*6=as somebody who never speaks; lead.who.real_person*6=as a real person;
    lead.who.group*6=as a group; lead.who.several_leads*6=as several people in turn; lead.who.heirs*6=as your own heirs`,
  "Hero or villain": `
    lead.role.prince_princess*6=as a prince or princess; lead.role.ruler*6=as a ruler; lead.role.commander*6=as a general; lead.role.soldier*6=as a soldier; lead.role.mercenary*6=as a mercenary;
    lead.role.rebel*6=as a rebel; lead.role.survivor*6=as a survivor; lead.role.adventurer*6=as an adventurer; lead.role.knight*6=as a knight; lead.role.wizard*6=as a witch or wizard;
    lead.role.priest*6=as a priest or cultist; lead.role.ghost_hunter*6=as a ghost hunter; lead.role.monster_hunter*6=as a monster hunter; lead.role.viking*6=as a Viking;
    lead.role.pirate*6=as a pirate; lead.role.samurai_ninja*6=as a samurai or ninja; lead.role.martial_artist*6=as a martial artist; lead.role.superhero*6=as a superhero; any.superheroes;
    lead.who.licensed_hero*6=as a hero you know; any.spies; lead.role.spy*6=as a spy; lead.role.hacker*6=as a hacker; lead.role.assassin*6=as an assassin; lead.dark_lead;
    lead.role.prisoner*6=as a prisoner; lead.role.thief*6=as a thief; lead.role.gangster*6=as a gangster; lead.role.smuggler*6=as a smuggler; lead.role.card_player*6=as a gambler;
    lead.role.cowboy*6=as a cowboy`,
  "Your job": `
    lead.role.idol*6=as an idol or dancer; lead.role.musician*6=as a musician; lead.role.artist*6=as an artist; lead.role.athlete*6=as an athlete; lead.role.manager*6=as a coach;
    lead.role.racer*6=as a racing driver; lead.role.driver*6=as a courier; lead.role.captain*6=as a captain; lead.role.astronaut*6=as an astronaut; lead.role.scientist*6=as a scientist;
    lead.role.doctor*6=as a doctor; lead.role.rescuer*6=as a firefighter; lead.role.police*6=as police; lead.role.detective*6=as a detective; lead.role.journalist*6=as a journalist;
    lead.role.lawyer*6=as a lawyer; lead.role.official*6=as a border guard; lead.role.teacher*6=as a teacher; lead.role.student*6=as a student; lead.role.office_worker*6=as an office worker;
    lead.role.cleaner*6=as a cleaner; lead.role.cook*6=as a cook; lead.role.shopkeeper*6=as a shopkeeper; lead.role.trader*6=as a trader; lead.role.craftsman*6=as a craftsperson;
    lead.role.builder*6=as a builder; lead.role.mayor*6=as a mayor; lead.role.settler*6=as a settler; lead.role.farmer*6=as a farmer; lead.role.trainer*6=as a creature trainer;
    lead.role.hunter_fisher*6=as a hunter`,
  "Business": `
    make.honest_work; kind.names.job_sim*6=job simulators; kind.names.time_management*6=time management; make.in_charge_of.restaurant*6=a restaurant to run; make.in_charge_of.hotel*6=a hotel to run;
    make.in_charge_of.shop*6=a shop to run; make.trading; kind.names.trading_game*6=trading games; make.business; make.in_charge_of.company*6=a company to run; kind.names.tycoon*6=tycoons;
    kind.names.management_sim*6=management sims; make.leading_people; make.in_charge_of.hospital*6=a hospital to run; make.in_charge_of.school*6=a school to run;
    make.in_charge_of.museum*6=a museum to run; make.in_charge_of.park_zoo*6=a park or zoo to run; make.in_charge_of.film_tv*6=a film studio to run;
    make.in_charge_of.game_studio*6=a game studio to run; make.in_charge_of.band_studio*6=a band to manage; make.in_charge_of.sports_club*6=a sports club to run;
    kind.names.sports_manager*6=sports managers; make.in_charge_of.racing_team*6=a racing team to run; make.in_charge_of.transport*6=transport lines to run;
    make.in_charge_of.factory*6=a factory to run; play.watching_it_run; kind.names.idle_game*6=idle games; growth.ever_bigger`,
  "City and empire": `
    make.in_charge_of.gang*6=a gang to run; make.in_charge_of.cult*6=a cult to run; make.in_charge_of.dungeon*6=a dungeon to run; make.in_charge_of.caravan*6=an expedition to lead;
    make.in_charge_of.crew_ship*6=a ship and its crew; make.in_charge_of.space_program*6=a space program to run; make.in_charge_of.space_empire*6=a space empire to run;
    make.in_charge_of.planet*6=a planet to run; make.in_charge_of.species_or_life*6=a species to guide; kind.names.god_game*6=god games; growth.generations; growth.technology;
    make.in_charge_of.army_base*6=an army base to run; make.in_charge_of.country*6=a country to run; make.in_charge_of.city*6=a city to run; kind.names.city_builder*6=city builders;
    make.building_kinds.roads_zones*6=roads and zones; make.settlement!; make.in_charge_of.village*6=a village to run; make.in_charge_of.colony*6=a colony to run; kind.names.colony_sim*6=colony sims;
    growth.team`,
  "Building": `
    make.building_kinds.plans*6=workers who build for you; make.building_kinds.defenses*6=walls and defenses; make.building_kinds.bridges*6=bridges to build;
    make.building_kinds.tracks_routes*6=tracks to lay; make.building_kinds.vehicles*6=vehicles to build; make.building_kinds.machines*6=pipes and conveyor belts;
    kind.names.factory_game*6=factory games; make.production!; make.tinkering; make.creating; kind.names.user_made_platform*6=games by players; make.building;
    make.building_kinds.on_a_grid*6=building on a grid; make.building_kinds.free_placing*6=building without a grid; make.building_kinds.single_blocks*6=building with blocks;
    make.building_kinds.terrain*6=ground to shape; make.digging; make.gathering; make.crafting; make.building_kinds.ready_rooms*6=rooms to place; make.building_kinds.furniture*6=furniture to place`,
  "Home and farm": `
    make.decorating!; make.dressing_up; shape.home_base!; make.in_charge_of.household*6=a household to run; kind.names.life_sim*6=life sims; make.in_charge_of.family_line*6=a family over generations;
    make.caring; kind.names.raising_sim*6=raising sims; make.creatures!; make.in_charge_of.farm*6=a farm to run; make.farming!; kind.names.farming_sim*6=farming sims; any.fishing; any.food;
    make.cooking!; kind.names.cooking_game*6=cooking games`,
};

export interface Word {
  /** Its place in the round. */
  at: number;
  address: string;
  text: string;
  /** What it is called in an address: `/feel/adrenaline`. */
  slug: string;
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
  const lands = GROUPS.flatMap(([area, names]) => names.map((name): Land => {
    const from = round.length;
    for (const entry of IN_GROUP[name]!.split(";")) {
      const [, address = "", first, worth = "10", own] = /^\s*([a-z0-9_.]+)(!?)(?:\*(\d+))?(?:=(.+))?$/s.exec(entry) ?? [];
      const text = own ?? WORDS.get(address)?.text ?? address;
      round.push({ at: round.length, address, text, slug: slugOf(text), area, worth: Number(worth) / 10, isFirst: first === "!" });
    }
    return { area, name, from, to: round.length };
  }));
  return { round, lands };
}

export const { round: ROUND_OF_WORDS, lands: LANDS } = read();
const [byAddress, bySlug] = [new Map(ROUND_OF_WORDS.map((word) => [word.address, word])), new Map(ROUND_OF_WORDS.map((word) => [word.slug, word]))];
export const wordAt = (address: string): Word | undefined => byAddress.get(address);
export const wordCalled = (slug: string): Word | undefined => bySlug.get(slug);
export const landCalled = (slug: string): Land | undefined => LANDS.find(({ name }) => slugOf(name) === slug);
