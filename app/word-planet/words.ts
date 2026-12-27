import { named, nameIn } from "../../core/language.ts";
import { WORDS } from "../feel/words.ts";
import { GROUPS, type Place, slugOf } from "./groups.ts";

/**
 * All words of the planet in their round, by the name of their group.
 * `groups.ts` has the order of those. Neighbours are related, across the groups
 * as well, so the order is worked out and not alphabetical. Behind an address:
 *
 * - `!`: one of the few that speak for their area, and stand larger
 * - `*6`: how much it says by itself, from 0 to 10. 10 where nothing stands
 * - `=trains / Züge`: what it is called, in English and in German. Where nothing stands, the sentence has a word for it (`feel/words.ts`)
 */
const IN_GROUP: Record<string, string> = named({
  "Feelings": `
    feel.attachment; feel.hope; feel.romance; feel.sorrow; feel.melancholy!; feel.food_for_thought; feel.bad_conscience; feel.bleakness; feel.loneliness; feel.tension; feel.stress; feel.adrenaline!;
    feel.triumph; feel.maddening; feel.push_luck; feel.one_more; feel.flow; feel.satisfying; feel.order; feel.calm!; feel.coziness!; feel.encouraged; feel.cheerful; feel.playfulness; feel.mischief;
    feel.mayhem!; feel.over_the_top; feel.cool; feel.power; feel.grandeur; feel.wonder; feel.curiosity; shape.quiet_stretches*0; play.waiting; play.pretend; feel.on_stage; feel.nostalgia`,
  "Horror": `
    feel.unease; feel.vulnerability; feel.fear!; any.horror; kind.names.psychological_horror*6=psychological horror / Psychohorror; kind.names.survival_horror*6=survival horror / Survival-Horror;
    kind.names.hide_horror*6=horror without weapons / Horror ohne Waffen; kind.names.horror_co_op*6=co-op horror / Koop-Horror; kind.names.asymmetric_horror*6=one hunts, all run / einer jagt alle;
    feel.scares.hunted*6=something that hunts you / etwas jagt dich; feel.scares.defenseless*6=nothing to defend yourself with / wehrlos sein;
    feel.scares.darkness*6=fear of the dark / Angst im Dunkeln; feel.scares.slow_dread*6=slow dread / schleichendes Grauen; feel.scares.false_safety*6=false safety / trügerische Sicherheit;
    feel.scares.madness*6=losing your mind / den Verstand verlieren; feel.scares.unknowable*6=things beyond understanding / Unbegreifliches; world.beyond_understanding;
    story.kind_of_story.folk_horror*6=folk horror / Folk-Horror; story.kind_of_story.gothic_horror*6=gothic horror / Gothic-Horror; story.kind_of_story.body_horror*6=body horror / Body-Horror;
    story.kind_of_story.slasher*6=slashers / Slasher; feel.scares.evil_children_toys*6=evil children or toys / böse Kinder und Puppen;
    feel.scares.ghosts_curses*6=ghosts and curses / Geister und Flüche; feel.scares.friendly_spooky*6=friendly spooks / freundlicher Spuk`,
  "Humor": `
    humor.parody; humor.self_aware; humor.deadpan; humor.wit; humor.satire; humor.dark; humor.crude; humor.amount!; humor.absurd; humor.slapstick`,
  "Party": `
    humor.players; together.party; kind.names.party_game*6=party games / Partyspiele; kind.names.co_op_chaos*6=co-op chaos / Koop-Chaos; together.hanging_out;
    kind.names.social_world*6=hangouts / Treffpunkte; together.how.pass_around*6=passing the controller around / Controller rumgeben;
    together.how.one_copy*6=one copy for everybody / ein Kauf für alle; kind.names.social_deduction*6=social deduction / Verräterspiele;
    together.how.voting*6=voting players out / Mitspieler rauswählen; together.how.sabotage*6=secret sabotage / heimliche Sabotage`,
  "How it sounds": `
    sound.voices*0; sound.effects; sound.soundscape; sound.listening; sound.silence; sound.styles.no_music*6=with almost no music / fast ohne Musik; sound.quiet_music;
    sound.moods.relaxed*6=relaxed music / entspannte Musik; sound.moods.dreamy*6=dreamy music / verträumte Musik; sound.moods.hopeful*6=hopeful music / hoffnungsvolle Musik;
    sound.moods.sad*6=sad music / traurige Musik; sound.moods.lonely*6=lonely music / einsame Musik; sound.moods.mysterious*6=mysterious music / geheimnisvolle Musik;
    sound.moods.menacing*6=menacing music / bedrohliche Musik; sound.moods.tense*6=tense music / spannende Musik; sound.moods.aggressive*6=aggressive music / aggressive Musik; sound.driving_music;
    sound.moods.heroic*6=heroic music / heldenhafte Musik; sound.moods.epic*6=epic music / epische Musik; sound.moods.solemn*6=solemn music / feierliche Musik;
    sound.moods.romantic*6=romantic music / romantische Musik; sound.moods.nostalgic*6=nostalgic music / nostalgische Musik; sound.moods.hypnotic*6=hypnotic music / hypnotische Musik;
    sound.moods.cool*6=cool music / coole Musik; sound.music*0; sound.reactive; sound.moods.catchy*6=catchy music / Ohrwürmer; sound.moods.cheerful*6=cheerful music / fröhliche Musik;
    sound.moods.funny*6=funny music / lustige Musik; sound.moods.festive*6=festive music / Festmusik`,
  "Music styles": `
    sound.styles.latin*6=with Latin music / mit Latin-Musik; sound.styles.reggae*6=with reggae / mit Reggae; sound.styles.world_music*6=with music of the region / mit Musik aus der Region;
    sound.styles.celtic*6=with Celtic music / mit keltischer Musik; sound.styles.folk; sound.styles.medieval*6=with tavern music / mit Tavernenmusik;
    sound.styles.country*6=with country music / mit Country; sound.styles.guitar; sound.styles.blues*6=with blues / mit Blues; sound.styles.jazz;
    sound.styles.funk_soul*6=with funk and soul / mit Funk und Soul; sound.styles.r_and_b*6=with R&B / mit R&B; sound.styles.radio*6=with radio stations / mit Radiosendern;
    sound.styles.opera*6=with opera / mit Oper; sound.styles.classical; sound.styles.choir; sound.styles.orchestral*6=with an orchestra / mit Orchester;
    sound.styles.marches*6=with marches / mit Marschmusik; sound.styles.piano; sound.styles.ambient*6=with ambient music / mit Ambient; sound.styles.lofi; sound.styles.chiptune;
    sound.styles.synthwave; sound.styles.electronic*6=with electronic music / mit elektronischer Musik; sound.styles.techno*6=with techno / mit Techno; sound.styles.trance*6=with trance / mit Trance;
    sound.styles.eurobeat*6=with Eurobeat / mit Eurobeat; sound.styles.house_disco*6=with house and disco / mit House und Disco; sound.styles.dubstep*6=with dubstep / mit Dubstep;
    sound.styles.industrial*6=with industrial music / mit Industrial; sound.styles.metal; sound.styles.punk*6=with punk / mit Punk; sound.styles.rock;
    sound.styles.indie*6=with indie rock / mit Indie-Rock; sound.styles.licensed_songs*6=with songs you know / mit bekannten Songs; sound.styles.songs_with_vocals*6=with lyrics / mit Gesang;
    sound.styles.hip_hop; sound.styles.pop*6=with pop / mit Popmusik; sound.styles.k_pop*6=with K-pop / mit K-Pop; sound.styles.j_pop*6=with J-pop / mit J-Pop;
    sound.styles.vocaloid*6=with Vocaloid / mit Vocaloid`,
  "Rhythm": `
    any.singing; kind.names.singing_game*6=karaoke / Karaoke; any.music; kind.names.music_maker*6=music makers / Musikbaukästen; sound.you_play_it; play.rhythm;
    kind.names.rhythm_game*6=rhythm games / Rhythmusspiele; any.dancing; kind.names.dance_game*6=dance games / Tanzspiele; play.body_and_voice; kind.names.fitness_game*6=workouts / Workouts;
    asks.exertion`,
  "Sports": `
    play.sports.strength_training*6=strength training / Krafttraining; play.sports.gymnastics*6=gymnastics / Turnen; play.sports.swimming*6=swimming / Schwimmen;
    play.sports.athletics*6=track and field / Leichtathletik; play.sports.cycling*6=cycling / Radsport; play.sports.bmx*6=BMX / BMX; play.sports.skateboarding*6=skateboarding / Skaten;
    play.sports.surfing*6=surfing / Surfen; play.sports.snowboarding_skiing*6=skiing and snowboarding / Ski und Snowboard;
    play.sports.ice_skating_sleds*6=ice skating and sleds / Eislaufen und Schlitten; kind.names.extreme_sports*6=extreme sports / Extremsport; play.tricks;
    play.sports.sailing_rowing*6=sailing and rowing / Segeln und Rudern; play.sports.fishing*6=sport fishing / Sportangeln; play.sports.hunting*6=hunting / Jagen;
    play.sports.shooting*6=sport shooting / Sportschießen; play.sports.billiards*6=billiards / Billard; play.sports.darts*6=darts / Darts; play.sports.bowling*6=bowling / Bowling;
    play.sports.golf*6=golf / Golf; play.sports.cricket*6=cricket / Cricket; play.sports.baseball*6=baseball / Baseball; play.sports.tennis*6=tennis / Tennis;
    play.sports.volleyball*6=volleyball / Volleyball; play.ball; play.sport; kind.names.arcade_sports*6=arcade sports / Arcade-Sport; kind.names.sports_sim*6=realistic sports / realistischer Sport;
    play.sports.basketball*6=basketball / Basketball; play.sports.football*6=football / Fußball; play.sports.american_football*6=American football / American Football;
    play.sports.rugby*6=rugby / Rugby; play.sports.ice_hockey*6=ice hockey / Eishockey; play.sports.invented*6=an invented sport / erfundene Sportart;
    play.sports.pro_wrestling*6=pro wrestling / Wrestling; play.sports.mixed_martial_arts*6=mixed martial arts / Mixed Martial Arts; play.sports.martial_arts*6=judo and karate / Judo und Karate;
    play.sports.boxing*6=boxing / Boxen; kind.names.combat_sports*6=boxing and wrestling / Kampfsport`,
  "Racing": `
    play.sports.horse_racing*6=horse racing / Pferderennen; play.sports.motorcycling*6=motorcycle racing / Motorradrennen; kind.names.futuristic_racer*6=future racing / Zukunftsrennen;
    kind.names.kart_racer*6=kart racing / Fun-Racer; play.sports.karting*6=karting / Kartrennen; kind.names.arcade_racer*6=arcade racing / Arcade-Rennspiele; move.racing!;
    together.how.ghosts*6=racing against ghosts / Rennen gegen Geister; move.ways.boosting*6=boosts and nitro / Boost und Nitro; move.ways.drifting*6=drifting / Driften;
    kind.names.street_racer*6=street racing / Straßenrennen; play.sports.drag_racing*6=drag racing / Beschleunigungsrennen; kind.names.open_world_racer*6=open-world racing / Open-World-Rennspiele;
    move.driving; kind.names.sim_racer*6=realistic racing / Rennsimulationen; play.sports.motorsport*6=motorsport / Motorsport; play.sports.rally*6=rally and off-road / Rallye und Offroad`,
  "Vehicles": `
    move.vehicles.karts*6=karts to race / Karts steuern; move.vehicles.race_cars*6=race cars to drive / Rennwagen fahren; move.vehicles.cars*6=cars to drive / Auto fahren;
    move.vehicles.motorcycles*6=motorcycles to ride / Motorrad fahren; move.vehicles.bicycles*6=bicycles to ride / Fahrrad fahren; move.vehicles.skateboards*6=skateboards to ride / Skateboard fahren;
    move.vehicles.horses*6=horses to ride / Pferde reiten; move.vehicles.quads_buggies*6=quads and buggies / Quads und Buggys; move.vehicles.trucks*6=trucks to drive / Lkw fahren;
    move.vehicles.farm_machines*6=tractors to drive / Traktor fahren; move.vehicles.buses*6=buses to drive / Bus fahren; move.vehicles.trains*6=trains to drive / Züge steuern;
    kind.names.vehicle_sim*6=vehicle sims / Fahrzeugsimulatoren; move.vehicles.skis_snowboards*6=skis and snowboards to ride / Skier und Snowboards;
    move.vehicles.jet_skis_snowmobiles*6=jet skis and snowmobiles / Jetskis und Schneemobile; move.vehicles.boats*6=ships to steer / Schiffe steuern;
    move.vehicles.submarines*6=submarines to steer / U-Boote steuern; move.vehicles.airships*6=airships and balloons / Luftschiffe und Ballons;
    move.vehicles.helicopters*6=helicopters to fly / Hubschrauber fliegen; move.vehicles.planes*6=planes to fly / Flugzeuge fliegen; kind.names.flight_sim*6=flight sims / Flugsimulatoren;
    kind.names.space_sim*6=space sims / Weltraumsimulatoren; move.vehicles.spaceships*6=spaceships to fly / Raumschiffe fliegen; kind.names.space_combat*6=space battles / Raumschlachten;
    kind.names.naval_combat*6=ship battles / Seeschlachten; move.vehicles.tanks*6=tanks to drive / Panzer fahren; kind.names.tank_battle*6=tank battles / Panzerschlachten; fight.vehicle_combat;
    kind.names.vehicular_combat*6=cars with guns / Autos mit Waffen; kind.names.mech_game*6=mechs / Mech-Spiele; move.vehicles.mechs*6=mechs to pilot / Mechs steuern;
    move.vehicles.hoverboards_gliders*6=gliders and hovercraft / Gleiter und Luftkissenboote; move.vehicles.flying_creatures*6=dragons to fly / auf Drachen fliegen`,
  "Moving": `
    move.flying; move.ways.free_flight*6=free flight / freier Flug; move.ways.orbits*6=flying in orbits / Fliegen im Orbit; move.ways.zero_gravity*6=floating without weight / Schwerelosigkeit;
    move.ways.jetpack*6=a jetpack / Jetpack; move.ways.teleport*6=teleport / Teleportieren; move.ways.gliding*6=gliding / Gleiten; move.ways.falling*6=falling and skydiving / Fallen und Fallschirm;
    move.ways.fast_travel*0=fast travel / Schnellreise; move.riding; move.sailing; move.diving; move.ways.grid_steps*6=moving square by square / Feld für Feld ziehen;
    move.ways.crawling*6=crawling through vents / durch Schächte kriechen; move.ways.rolling*6=rolling / Rollen; move.ways.sliding*6=sliding / Rutschen;
    move.ways.skating_grinding*6=skating and grinding / Skaten und Grinden; move.ways.ziplines*6=ziplines / Seilrutschen; move.speed; kind.names.endless_runner*6=endless runners / Endless Runner;
    kind.names.obstacle_race*6=obstacle races / Hindernisläufe; move.dodging; move.jumping!; move.ways.double_jump*6=double jumps / Doppelsprünge; move.ways.dash*6=dash / Dash;
    move.ways.wall_jump*6=jumping off walls / Wandsprünge; move.ways.wall_running*6=running on walls / Wandläufe; move.acrobatics; move.climbing;
    move.ways.climb_anything*6=climbing almost anything / fast überall klettern; move.ways.grappling_hook*6=a grappling hook / Enterhaken; move.ways.swinging*6=swinging / Schwingen;
    kind.names.platformer_3d*6=3D platformers / 3D-Plattformer; kind.names.collectathon*6=collectathons / Sammelspiele; kind.names.cinematic_platformer*6=cinematic platformers / filmische Plattformer;
    kind.names.puzzle_platformer*6=puzzle platformers / Rätsel-Plattformer; kind.names.precision_platformer*6=hard platformers / knallharte Plattformer`,
  "Controls": `
    controls.precision; controls.tight; controls.reactions; controls.pace*0; controls.aiming; controls.impact; controls.heft; play.scripted_moments*0; controls.mashing; controls.many_inputs;
    controls.unusual_controls; controls.hands; controls.clumsy; controls.balance; controls.momentum; controls.physical`,
  "Arcade": `
    play.minigames; kind.names.game_collection*6=collections / Spielesammlungen; kind.names.pinball*6=pinball / Flipper; kind.names.maze_chase*6=maze chases / Jagd im Labyrinth;
    kind.names.brick_breaker*6=brick breakers / Brick Breaker; kind.names.arcade_classic*6=arcade classics / Arcade-Klassiker; play.multiplier;
    together.how.compare_scores*6=comparing scores / Punkte vergleichen; growth.rank; growth.grades; shape.matches*0; shape.deadline; challenge.rising; shape.endless*0; shape.stages*0; shape.replay*0`,
  "Challenge": `
    challenge.mastery*0; challenge.retries; shape.runs; challenge.endurance; fight.quick_death; challenge.difficulty; challenge.harshness; kind.names.boss_rush*6=boss rushes / Boss Rush;
    kind.names.rage_game*6=rage games / Spiele zum Ausrasten`,
  "Role-playing": `
    growth.pickups; growth.within_round; kind.names.survivors_like*6=survivors-likes / Survivors-likes; kind.names.action_roguelike*6=action roguelikes / Action-Roguelikes;
    kind.names.roguelike*6=roguelikes / Roguelikes; growth.across_runs; kind.names.soulslike*6=soulslikes / Soulslikes; kind.names.dungeon_crawler*6=dungeon crawlers / Dungeon Crawler;
    kind.names.loot_rpg*6=loot RPGs / Loot-RPGs; growth.loot; growth.earning*0; kind.names.action_rpg*6=action RPGs / Action-RPGs; growth.levels*0; growth.builds; growth.new_abilities;
    growth.beyond_fighting; kind.names.crpg*6=classic RPGs / klassische RPGs; kind.names.jrpg*6=JRPGs / JRPGs; kind.names.tactical_rpg*6=tactical RPGs / Taktik-RPGs;
    kind.names.mmorpg*6=MMORPGs / MMORPGs; kind.names.monster_collector*6=monster collectors / Monstersammelspiele; growth.roster`,
  "Powers": `
    play.power.absorbing; play.power.changing_size; play.power.changing_rules; play.power.switch_worlds; play.power.gravity; play.power.rewind_time; play.power.slow_or_stop_time;
    play.power.telekinesis; play.power.possession; play.power.talking_to_dead*0; play.power.photo_camera; play.power.radio; play.power.drones; play.power.hacking; play.power.invisibility;
    play.power.cloning; play.power.portals; play.power.paint_ink; play.power.growing_plants; play.power.magnetism; play.power.shape_shifting`,
  "Fighting": `
    fight.powers; fight.supporting; fight.squad; fight.territory; fight.holding_ground; fight.positioning; fight.bullet_weaving; fight.destruction; fight.bosses!; fight.giant_foes; fight.crowds;
    kind.names.musou*6=one against thousands / einer gegen Tausende; kind.names.hack_and_slash*6=hack and slash / Hack and Slay; kind.names.character_action*6=stylish action / stylische Action;
    fight.combos; fight.attack_first; fight.amount*0; fight.dodge_and_block; fight.duels; any.fighting_game; kind.names.fighting_2d*6=2D fighting games / 2D-Kampfspiele;
    kind.names.fighting_3d*6=3D fighting games / 3D-Kampfspiele; kind.names.platform_fighter*6=platform fighters / Plattform-Kampfspiele; kind.names.beat_em_up*6=beat ’em ups / Prügelspiele;
    fight.fists; fight.blades!; fight.bows_and_throws`,
  "Weapons": `
    fight.weapons.bare_hands*6=bare hands / bloße Hände; fight.weapons.thrown*6=thrown weapons / Wurfwaffen; fight.weapons.odd_weapons*6=absurd weapons / absurde Waffen;
    fight.weapons.improvised*6=anything as a weapon / alles als Waffe; fight.weapons.clubs*6=clubs and bats / Keulen und Schläger; fight.weapons.daggers*6=daggers and knives / Dolche und Messer;
    fight.weapons.axes*6=axes / Äxte; fight.weapons.shields*6=shields / Schilde; fight.weapons.bows*6=bows and crossbows / Bögen und Armbrüste; fight.weapons.magic*6=magic to fight with / Kampfmagie;
    fight.weapons.swords*6=swords / Schwerter; fight.weapons.greatswords*6=huge swords and hammers / Großschwerter und Hämmer; fight.weapons.spears*6=spears and polearms / Speere und Lanzen;
    fight.weapons.whips_chains*6=whips and chains / Peitschen und Ketten; fight.weapons.chainsaws*6=chainsaws / Kettensägen; fight.weapons.flamethrowers*6=flamethrowers / Flammenwerfer;
    fight.weapons.heavy_weapons*6=rocket launchers / Raketenwerfer; fight.weapons.explosives*6=bombs and grenades / Bomben und Granaten; fight.weapons.stomping*6=jumping on heads / auf Köpfe springen;
    fight.weapons.ram*6=ramming / Rammen; fight.weapons.stun*6=knocking people out / Betäuben; fight.weapons.traps*6=traps / Fallen; fight.weapons.turrets*6=turrets / Geschütztürme;
    fight.weapons.energy_weapons*6=lasers / Laser; fight.weapons.artillery*6=artillery and missiles / Artillerie und Raketen; fight.weapons.vehicle_weapons*6=guns on a vehicle or ship / Bordwaffen;
    fight.weapons.machine_guns*6=machine guns / Maschinengewehre; fight.guns!; fight.weapons.shotguns*6=shotguns / Schrotflinten; fight.weapons.pistols*6=pistols / Pistolen;
    fight.weapons.rifles*6=rifles / Gewehre; fight.weapons.sniper_rifles*6=sniper rifles / Scharfschützengewehre; fight.weapons.firearms_old*6=muskets / Musketen`,
  "Shooters": `
    kind.names.fixed_shooter*6=fixed shooters / Shooter mit festem Bild; kind.names.shoot_em_up*6=shoot ’em ups / Shoot ’em ups; kind.names.bullet_hell*6=bullet hell / Bullet Hell;
    kind.names.twin_stick*6=twin-stick shooters / Twin-Stick-Shooter; kind.names.run_and_gun*6=run and gun / Run and Gun; kind.names.rail_shooter*6=rail shooters / Rail-Shooter;
    kind.names.cover_shooter*6=cover shooters / Deckungs-Shooter; kind.names.retro_shooter*6=retro shooters / Retro-Shooter; kind.names.arena_shooter*6=arena shooters / Arena-Shooter;
    kind.names.hero_shooter*6=hero shooters / Hero-Shooter; kind.names.looter_shooter*6=looter shooters / Loot-Shooter; kind.names.horde_shooter*6=horde shooters / Horden-Shooter;
    kind.names.military_shooter*6=military shooters / Militär-Shooter; kind.names.military_sim*6=military sims / Militärsimulationen; kind.names.tactical_shooter*6=tactical shooters / Taktik-Shooter;
    kind.names.extraction_shooter*6=extraction shooters / Extraction-Shooter; kind.names.battle_royale*6=battle royale / Battle Royale`,
  "Survival": `
    survive.extraction; kind.names.survival_crafting*6=survival and crafting / Survival und Crafting; survive.carrying*0; survive.needs; survive.scarcity; survive.illness; survive.pursuer;
    survive.hiding; fight.stealth!`,
  "With others": `
    together.with; any.multiplayer*0; together.how.bots*6=bots for empty seats / Bots für freie Plätze; together.how.private_servers*6=your own server / eigener Server; together.player_economy;
    together.shared_world; together.how.clans*6=guilds and clans / Gilden und Clans; together.how.raids*6=large raids / große Raids;
    together.how.strangers_appear*6=strangers who slip in / Fremde tauchen auf; together.how.friendly_strangers*6=strangers who help / hilfsbereite Fremde;
    together.how.signals_only*6=signals without words / Zeichen statt Worte; together.how.helper*6=a second person who helps / jemand hilft mit;
    together.how.uneven_skill*6=strong and weak players together / Könner und Anfänger; together.how.drop_in*6=friends who drop in / Freunde steigen einfach ein;
    together.how.crossplay*6=friends on other platforms / Crossplay; together.how.separate_coop*6=missions together / Missionen im Koop;
    together.how.whole_story_coop*6=the whole story together / ganze Story im Koop; together.different_roles; together.teamwork; together.how.teams*6=teams against each other / Team gegen Team;
    together.against*0; together.how.ranked*6=a ranked ladder / Rangliste; together.how.tournaments*6=tournaments / Turniere; together.how.last_standing*6=the last one standing / der Letzte gewinnt;
    together.how.free_for_all*6=everyone for themselves / jeder gegen jeden; together.how.send_junk*6=sending trouble to rivals / Ärger für Rivalen; together.meanness; together.deception;
    together.friend_or_foe`,
  "Strategy": `
    make.diplomacy; kind.names.political_sim*6=politics sims / Politiksimulationen; kind.names.four_x*6=4X / 4X; kind.names.grand_strategy*6=grand strategy / Globalstrategie;
    kind.names.wargame*6=wargames / Kriegsspiele; fight.armies; kind.names.real_time_strategy*6=real-time strategy / Echtzeitstrategie;
    kind.names.real_time_tactics*6=real-time tactics / Echtzeittaktik; controls.multitasking*0; controls.indirect*0; play.guiding; kind.names.tower_defense*6=tower defense / Tower Defense;
    kind.names.moba*6=MOBAs / MOBAs; kind.names.auto_battler*6=auto battlers / Auto-Battler; growth.lineup*0; think.scouting; think.plan_then_act*0; think.tactics!; think.strategy!;
    kind.names.turn_based_tactics*6=turn-based tactics / Rundentaktik; controls.turn_based; controls.menus*0`,
  "Cards and boards": `
    any.chess; play.table_games.chess*6=a game of chess / Schachpartien; play.table_games.shogi*6=shogi / Shogi; play.table_games.checkers*6=checkers / Dame;
    play.table_games.reversi*6=reversi / Reversi; play.table_games.four_in_a_row*6=four in a row / Vier gewinnt; play.table_games.battleships*6=battleships / Schiffe versenken; play.board_game;
    kind.names.board_game*6=digital board games / digitale Brettspiele; play.table_games.property_game*6=buying streets / Straßen kaufen; play.table_games.dice_sets*6=dice / Würfel;
    play.table_games.dominoes*6=dominoes / Domino; play.table_games.mahjong_pairs*6=mahjong solitaire / Mahjong-Solitär; play.table_games.hanafuda*6=hanafuda / Hanafuda;
    play.table_games.bingo*6=bingo / Bingo; play.table_games.pachinko*6=pachinko / Pachinko; play.table_games.slots*6=slot machines / Spielautomaten; play.table_games.roulette*6=roulette / Roulette;
    play.gambling; kind.names.casino_game*6=casino games / Casinospiele; play.table_games.blackjack*6=blackjack / Blackjack; play.table_games.poker*6=poker / Poker;
    kind.names.poker_game*6=poker games / Pokerspiele; kind.names.solitaire_cards*6=solitaire / Solitär; play.table_games.uno_like*6=cards as in Uno / Karten wie bei Uno; play.cards;
    play.completing_sets; play.drafting; play.deckbuilding!; kind.names.deckbuilder*6=deckbuilders / Deckbuilder; kind.names.card_battler*6=card battlers / Kartenkämpfe;
    kind.names.trading_card_game*6=trading card games / Sammelkartenspiele; play.table_games.invented*6=a card game of its own / eigenes Kartenspiel`,
  "Thinking": `
    challenge.luck; think.mind_games; think.narrowing; challenge.opacity*0; kind.names.trivia*6=quizzes / Quizspiele; think.knowledge; kind.names.educational*6=games to learn from / Lernspiele;
    think.puzzle_kinds.riddles*6=riddles / Rätselfragen; kind.names.word_game*6=word games / Buchstabenspiele; think.words; think.puzzle_kinds.crossword*6=crosswords / Kreuzworträtsel;
    kind.names.typing_game*6=typing games / Tastaturspiele; think.remembering; asks.attention*0; asks.learning*0; feel.aha!; challenge.brain; think.rule_discovery; growth.knowing; shape.one_idea*0;
    shape.new_ideas; growth.synergies; freedom.experiments; freedom.foreseen; freedom.approach; freedom.ways_to_win; think.placement; think.optimizing; think.numbers; think.programming;
    kind.names.programming_game*6=programming games / Programmierspiele`,
  "Puzzles": `
    think.puzzle_kinds.code_blocks*6=arranging commands / Befehle anordnen; think.puzzle_kinds.build_contraption*6=building a contraption / Apparate bauen;
    think.puzzle_kinds.machines*6=strange machines / seltsame Maschinen; think.puzzle_kinds.pipes_wires*6=pipes and wires / Rohre und Kabel;
    think.puzzle_kinds.balance*6=weight and balance / Gewicht und Balance; think.physics; kind.names.physics_puzzle*6=physics puzzles / Physikrätsel; think.chains;
    think.puzzle_kinds.gravity_direction*6=changing up and down / oben und unten tauschen; think.puzzle_kinds.copies_of_you*6=copies of yourself to work with / Kopien von dir als Helfer;
    think.puzzle_kinds.time*6=time as a tool / Zeit als Werkzeug; think.puzzle_kinds.perspective*6=the right angle / richtiger Blickwinkel;
    think.puzzle_kinds.mirrors_light*6=light beams and mirrors / Licht und Spiegel; kind.names.first_person_puzzle*6=first-person puzzles / Rätselspiele in Ego-Sicht;
    think.puzzle_kinds.world_itself*6=a world that is one puzzle / Welt als Rätsel; think.puzzle_kinds.two_people*6=puzzles for two / Rätsel zu zweit;
    think.puzzle_kinds.sound*6=puzzles by ear / Rätsel zum Hinhören; think.puzzle_kinds.maze*6=mazes / Labyrinthe; think.puzzle_kinds.route*6=the best route / beste Route;
    think.puzzle_kinds.line_drawing*6=lines to draw / Linien ziehen; think.puzzle_kinds.sliding_pushing*6=blocks to push / Blöcke schieben; kind.names.block_pushing*6=block pushing / Schieberätsel;
    any.puzzles!; think.logic; kind.names.logic_puzzle*6=logic puzzle games / Logikrätsel; think.puzzle_kinds.grid_logic*6=number grids / Zahlengitter; play.table_games.sudoku*6=sudoku / Sudoku;
    play.table_games.minesweeper*6=minesweeper / Minesweeper; think.puzzle_kinds.picture_logic*6=pictures from numbers / Bilder aus Zahlen; kind.names.picture_logic*6=picture logic / Nonogramme;
    think.spatial; kind.names.jigsaw*6=jigsaws / Puzzles; think.puzzle_kinds.rotate_and_fit*6=pieces to turn and fit / Teile drehen und einpassen; think.room;
    kind.names.falling_blocks*6=falling blocks / fallende Blöcke; think.matching; kind.names.match_three*6=match three / 3-Gewinnt;
    think.puzzle_kinds.swap_match*6=swapping and matching colors / Farben tauschen; kind.names.merge_game*6=merge games / Merge-Spiele; play.merging; think.puzzle_kinds.sorting*6=sorting / Sortieren;
    think.puzzle_kinds.memory*6=remembering pairs or orders / Paare oder Folgen merken; think.puzzle_kinds.spot_difference*6=spotting differences / Unterschiede finden;
    think.puzzle_kinds.inventory*6=objects to use / Gegenstände benutzen; think.items_and_riddles`,
  "Detective work": `
    kind.names.escape_room*6=escape rooms / Escape Rooms; think.puzzle_kinds.codes*6=codes and ciphers / Codes und Chiffren; think.deciphering;
    kind.names.hidden_object*6=hidden objects / Wimmelbildspiele; think.puzzle_kinds.find_objects*6=hidden things to find / Verstecktes finden; think.observation;
    kind.names.detective_game*6=detective games / Detektivspiele; any.detective!; think.deduction; think.puzzle_kinds.who_did_it*6=finding out who did it / Täter finden; think.catching_lies;
    think.puzzle_kinds.archive_search*6=searching an archive / Archiv durchsuchen; think.puzzle_kinds.look_up_facts*6=looking up real facts / echte Fakten nachschlagen`,
  "Exploring": `
    shape.linear*0; freedom.own_goals; shape.sandbox; play.poking; freedom.simulated; play.simulating; kind.names.immersive_sim*6=immersive sims / Immersive Sims; freedom.stories_happen;
    freedom.living_world; freedom.lasting_marks; shape.daily_rhythm*0; play.outdoors; move.trekking; shape.vast; shape.open_world; kind.names.open_world_action*6=open-world action / Open-World-Action;
    freedom.order; kind.names.action_adventure*6=action adventures / Action-Adventures; move.exploring; move.wayfinding; move.secrets; shape.interconnected;
    kind.names.metroidvania!*6=metroidvanias / Metroidvanias; shape.dense; shape.generated`,
  "Pastimes": `
    play.pastimes.lockpicking*6=locks to pick / Schlösser knacken; play.pastimes.treasure_maps*6=treasure maps / Schatzkarten; play.pastimes.archaeology*6=digging for the past / Ausgrabungen;
    play.pastimes.museum*6=a museum to fill / Museum füllen; play.pastimes.collecting_figures*6=cards or figures to collect / Karten oder Figuren sammeln; growth.collecting; growth.looks;
    play.pastimes.shopping*6=shopping on the side / Shoppen nebenbei; play.pastimes.car_tuning*6=cars to tune / Autos tunen; play.pastimes.wrestling_boxing*6=fight clubs / Kampfclubs;
    play.pastimes.arcade_machines*6=arcade machines to play / Arcade-Automaten; play.pastimes.card_games*6=a card game inside / Kartenspiel im Spiel;
    play.pastimes.board_games*6=a board game inside / Brettspiel im Spiel; play.pastimes.pub_games*6=bowling, darts or pool / Bowling, Darts oder Billard;
    play.pastimes.karaoke*6=karaoke on the side / Karaoke nebenbei; play.pastimes.dancing*6=dancing on the side / Tanzen nebenbei;
    play.pastimes.music_making*6=an instrument to play / Instrument spielen; play.pastimes.watching_tv*6=TV to watch / Fernsehen; play.pastimes.bartending*6=drinks to mix / Drinks mixen;
    play.pastimes.brewing_alchemy*6=potions to brew / Tränke brauen; play.pastimes.painting*6=painting on the side / Malen nebenbei; play.pastimes.photography*6=photos on the side / Fotos nebenbei;
    play.pastimes.pets*6=animals to pet / Tiere streicheln; play.pastimes.gardening*6=gardening on the side / Gärtnern nebenbei; play.pastimes.fishing*6=fishing on the side / Angeln nebenbei;
    play.pastimes.hunting*6=hunting on the side / Jagen nebenbei; play.pastimes.camping*6=camping on the side / Campen nebenbei; play.pastimes.stargazing*6=stars to watch / Sterne gucken`,
  "In town": `
    world.places.garden; world.places.zoo; world.places.amusement_park; world.places.museum; world.places.theater; world.places.stage_club; world.places.night_street; world.places.big_city;
    world.places.subway; world.places.train_station; world.places.train; world.places.airport; world.places.harbor; world.places.highway; world.places.race_track; world.places.stadium;
    world.places.arena*6=in an arena / in der Arena; world.places.gym_dojo*6=in a gym or dojo / im Gym oder Dojo; world.places.casino; world.places.hotel; world.places.restaurant; world.places.shop;
    world.places.mall; world.places.office; world.places.construction_site; world.places.factory; world.places.laboratory; world.places.junkyard; world.places.sewer; world.places.prison;
    world.places.police_station*6=in a police station / auf der Polizeiwache; world.places.courtroom; world.places.military_base; world.places.hospital; world.places.asylum; world.places.university;
    world.places.school; world.places.library; world.places.home; world.places.suburb; world.places.small_town; world.places.village; world.places.mansion`,
  "Countries": `
    world.regions.canada*6=in Canada / in Kanada; world.regions.north_america*6=in North America / in Nordamerika; world.regions.mexico*6=in Mexico / in Mexiko;
    world.regions.caribbean*6=in the Caribbean / in der Karibik; world.regions.latin_america*6=in Latin America / in Lateinamerika; world.regions.brazil*6=in Brazil / in Brasilien;
    world.regions.spain_portugal*6=in Spain and Portugal / in Spanien und Portugal; world.regions.italy*6=in Italy / in Italien; world.regions.greece*6=in Greece / in Griechenland;
    world.regions.france*6=in France / in Frankreich; world.regions.germany*6=in Germany / in Deutschland; world.regions.western_europe*6=in Western Europe / in Westeuropa;
    world.regions.britain_ireland*6=in Britain and Ireland / in Großbritannien und Irland; world.regions.nordic*6=in the Nordic countries / in Nordeuropa;
    world.regions.arctic*6=in the Arctic / in der Arktis; world.regions.czechia*6=in Czechia / in Tschechien; world.regions.poland*6=in Poland / in Polen;
    world.regions.ukraine*6=in Ukraine / in der Ukraine; world.regions.eastern_europe*6=in Eastern Europe / in Osteuropa; world.regions.russia*6=in Russia / in Russland;
    world.regions.central_asia*6=in Mongolia / in der Mongolei; world.regions.turkey*6=in Turkey / in der Türkei; world.regions.middle_east*6=in the Middle East / im Nahen Osten;
    world.regions.egypt*6=in Egypt / in Ägypten; world.regions.north_africa*6=in North Africa / in Nordafrika; world.regions.africa*6=in Africa / in Afrika; world.regions.india*6=in India / in Indien;
    world.regions.southeast_asia*6=in Southeast Asia / in Südostasien; world.regions.australia_oceania*6=in Australia / in Australien; world.regions.china*6=in China / in China;
    world.regions.korea*6=in Korea / in Korea; world.regions.japan*6=in Japan / in Japan; world.regions.whole_earth*6=all over the Earth / auf der ganzen Erde`,
  "Past and future": `
    world.periods.prehistory; world.periods.antiquity; world.periods.middle_ages; world.periods.renaissance*6=in the 15th to 17th century / im 15. bis 17. Jahrhundert;
    world.periods.c18*6=in the 18th century / im 18. Jahrhundert; world.periods.c19; world.periods.wild_west; world.periods.world_war_1*6=in the First World War / im Ersten Weltkrieg;
    world.periods.interwar; world.periods.world_war_2; world.periods.y1950s*6=in the 1950s / in den 1950ern; world.periods.y1960s*6=in the 1960s / in den 1960ern;
    world.periods.y1970s*6=in the 1970s / in den 1970ern; world.periods.cold_war; world.periods.y1980s!; world.periods.y1990s; world.periods.y2000s*6=in the 2000s / in den 2000ern;
    world.periods.today*6=today / in der heutigen Zeit; world.periods.near_future*6=in the near future / in naher Zukunft; world.periods.far_future;
    world.periods.alternate_history*6=in a history that never was / in alternativer Geschichte; world.periods.through_ages*6=through the ages / durch alle Zeiten;
    world.periods.made_up_time*6=in a time of its own / in einer eigenen Zeit`,
  "Nature": `
    world.season.christmas; world.season.winter!; world.places.snow_ice; world.places.mountains; world.places.caves; world.places.volcano; world.places.desert;
    world.season.heat*6=in the heat / in der Hitze; world.places.wasteland; survive.harsh_nature; world.wilderness; world.places.savanna_steppe*6=in a savanna or steppe / in Savanne oder Steppe;
    world.places.jungle; world.places.swamp; world.places.river_lake; world.places.island; world.places.coast_beach; world.places.open_sea; world.places.underwater; world.season.summer;
    world.season.sunny*6=in the sunshine / bei Sonnenschein; world.season.spring*6=in spring / im Frühling; world.places.fields; world.places.farm; world.places.forest!; world.season.autumn;
    world.season.halloween; world.season.night; world.season.fog; world.season.rain; world.season.storm; world.season.changing_weather*6=in weather that changes / bei wechselndem Wetter`,
  "Creatures": `
    world.beings.sharks; world.beings.mermaids; world.beings.fairies; world.beings.witches; world.beings.werewolves; world.beings.vampires; world.beings.zombies; world.beings.mutants;
    world.beings.cyborgs; world.beings.robots; world.beings.aliens; world.beings.slimes; world.beings.insects; world.beings.spiders; world.beings.skeletons; world.beings.ghosts; world.beings.demons;
    world.beings.gods; world.beings.giants; world.beings.dragons; world.beings.dinosaurs; world.beings.birds; world.beings.monkeys; world.beings.cats; world.beings.dogs; world.beings.horses`,
  "All about": `
    any.horses; any.dogs; any.cats; any.animals; any.insects; any.spiders; any.dinosaurs; any.dragons!; any.magic; any.ghosts; any.vampires; any.zombies; any.robots; any.aliens; any.space!;
    any.time_travel; any.aircraft; any.trains; any.cars; any.motorcycles; any.heists!; any.hacking; any.prison; any.hospital; any.school; any.toys; any.japan; any.ninjas_samurai; any.knights;
    any.vikings; any.wild_west; any.pirates; any.ships; any.underwater; any.snow`,
  "Strange places": `
    world.places.heaven_sky; world.places.galaxy_map*6=on a map of a galaxy / auf einer Galaxiekarte; world.places.open_space; world.places.space_station; world.places.spaceship;
    world.places.moon_mars; world.places.alien_planet; world.places.inside_a_computer; world.places.inside_a_body; world.places.food_land; world.places.tabletop;
    world.places.abstract*6=in no place at all / an keinem echten Ort; world.places.dream; world.places.liminal; world.places.maze; world.places.hell; world.places.graveyard; world.places.mine;
    world.places.dungeon; world.places.tower; world.places.castle; world.places.temple; world.places.ruins; world.places.bunker; world.places.battlefield; world.places.ship;
    world.places.world_map*6=on a map of countries / auf einer Landkarte`,
  "Myths": `
    world.myths.christian*6=the Bible / Bibel; world.myths.occult*6=tarot and the occult / Tarot und Okkultes; world.myths.lovecraft*6=Lovecraft / Lovecraft;
    world.myths.urban_legends*6=urban legends / urbane Legenden; world.myths.arabian*6=Arabian Nights / Tausendundeine Nacht; world.myths.arthurian*6=King Arthur / König Artus;
    world.myths.voodoo*6=voodoo / Voodoo; world.myths.african*6=African myths / afrikanische Mythen; world.myths.slavic*6=Slavic myths / slawische Mythen;
    world.myths.mesoamerican*6=Aztec and Maya myths / Mythen der Azteken und Maya; world.myths.mesopotamian*6=Mesopotamian myths / mesopotamische Mythen;
    world.myths.indian*6=Indian myths / indische Mythen; world.myths.celtic*6=Celtic myths / keltische Mythen; world.myths.norse*6=Norse myths / nordische Mythen;
    world.myths.greek_roman*6=Greek and Roman myths / griechisch-römische Mythen; world.myths.egyptian*6=Egyptian myths / ägyptische Mythen; world.myths.japanese*6=Japanese myths / japanische Mythen;
    world.myths.chinese*6=Chinese myths / chinesische Mythen; world.myths.korean*6=Korean myths / koreanische Mythen; world.myths.native_american*6=Native American myths / indigene Mythen Amerikas`,
  "Kinds of world": `
    world.myth; world.magic=a world of magic / Welt voller Magie; world.medieval; world.undead; world.past; world.military; world.machines_and_steam;
    world.robots=a world of robots / Welt voller Roboter; world.high_tech; world.space=out in space / draußen im All; world.neon_future!; world.oppressive_state; world.after_the_end!; world.city;
    world.modern*0; world.realistic*0; world.time_bends; world.other_realities; world.dreamlike; world.cartoon*0`,
  "Based on": `
    kind.drawn_from.legend*6=from a legend or classic tale / nach Sage oder Klassiker; kind.drawn_from.internet_story*6=from an internet legend / nach einer Internetlegende;
    kind.drawn_from.music_act*6=from a band or musician / nach Band oder Musiker; kind.drawn_from.own_life*6=from the maker’s own life / aus dem Leben der Macher;
    kind.drawn_from.tabletop_rpg*6=from a tabletop RPG / nach Pen-and-Paper; kind.drawn_from.board_game*6=from a board or card game / nach Brett- oder Kartenspiel;
    kind.drawn_from.game_show*6=from a game show / nach einer Spielshow; kind.drawn_from.another_game*6=close to another game / nah an einem anderen Spiel;
    kind.drawn_from.mod*6=once a mod / früher mal eine Mod; kind.drawn_from.guest_stars*6=with heroes from many worlds / mit Helden aus vielen Welten;
    kind.drawn_from.toys*6=from toys / nach Spielzeug; kind.drawn_from.manga_anime*6=from manga or anime / nach Manga oder Anime; kind.drawn_from.tv_series*6=from a TV series / nach einer Serie;
    kind.drawn_from.comic*6=from a comic / nach einem Comic; kind.drawn_from.film*6=from a film / nach einem Film; kind.drawn_from.novel*6=from a book / nach einem Buch;
    kind.drawn_from.real_events*6=from real events / nach wahren Ereignissen; kind.drawn_from.real_person*6=about a real person / über eine echte Person;
    kind.drawn_from.real_league*6=from a real league or sport / nach echter Liga oder Sportart; kind.drawn_from.real_makes*6=with real cars / mit echten Autos`,
  "Look": `
    look.technique.live_action; look.technique.vhs_crt; look.lifelike*0; look.rich_detail*0; look.beautiful_places; look.spectacle; look.flashy; look.animated; look.sexy; asks.aged*0; look.grotesque;
    look.gloomy; look.gothic; look.psychedelic; look.stylized*0; look.anime; look.cute; look.comic; look.technique.drawn_2d*0; look.technique.watercolor; look.technique.ink;
    look.technique.silhouettes; look.technique.paper; look.technique.clay; look.technique.toy_bricks; look.handmade; look.minimal; look.technique.low_poly*0; look.retro; look.technique.pixel_art;
    look.technique.text_only`,
  "Colors": `
    look.technique.black_white; look.colors.one_accent*6=one color that stands out / einzelner Farbtupfer; look.darkness; look.colors.dark*6=mostly dark / größtenteils dunkel;
    look.colors.gray*6=washed-out colors / blasse Farben; look.colors.cold*6=cold colors / kalte Farben; look.colors.earthy*6=earthy colors / erdige Farben;
    look.colors.sepia*6=like old photos / wie alte Fotos; look.colors.warm*6=warm colors / warme Farben; look.colors.pastel*6=pastel colors / Pastellfarben;
    look.colors.candy*6=colors like candy / Bonbonfarben; look.colors.bright*6=bright colors / leuchtende Farben; look.colorful*0; look.colors.changing*6=colors that change / wechselnde Farben;
    look.colors.neon*6=neon colors / Neonfarben`,
  "Seen from": `
    view.inside*0; view.camera.cockpit*6=seen from a cockpit / aus dem Cockpit; view.camera.your_surroundings*6=in your own room / im eigenen Zimmer;
    view.camera.over_shoulder*6=seen over the shoulder / über die Schulter; view.camera.behind_vehicle*6=seen from behind the car / hinter dem Auto;
    view.camera.far_behind*6=seen from well behind / von weit hinten; view.camera.fixed_angles*6=seen from fixed angles / aus festen Blickwinkeln;
    view.camera.split_screen*6=on a split screen / auf geteiltem Bildschirm; view.camera.isometric*6=seen slanted from above / schräg von oben; view.above*0;
    view.camera.free_map*0=seen as a map / als Karte; view.camera.straight_down*6=seen straight from above / senkrecht von oben; view.camera.over_table*6=seen over a table / über einen Tisch hinweg;
    view.camera.side_scrolling*6=seen from the side / von der Seite; view.camera.auto_scrolling*6=scrolling by itself / mit Autoscrolling; view.flat*0;
    view.camera.single_screen*6=all on one screen / alles auf einem Bildschirm; view.camera.still_pictures*0=in still pictures / in stehenden Bildern;
    view.camera.tv_broadcast*6=like a TV broadcast / wie im Fernsehen; view.camera.through_a_device*6=seen through a screen, phone or camera / durch Handy oder Kamera;
    view.camera.fake_computer*6=on a make-believe computer / auf einem Fantasie-Computer; view.busy_screen*0`,
  "Good for": `
    good_for.with_children!; good_for.with_partner; good_for.first_game!; good_for.couch_friends!; good_for.watching; good_for.letting_off_steam; good_for.winding_down!; good_for.background;
    good_for.listening!; good_for.on_the_go`,
  "How long": `
    any.short_sessions*0; shape.sitting.under_5; shape.sitting.m5_15; shape.sitting.m15_30; shape.sitting.m30_60; shape.sitting.h1_2; shape.sitting.over_2h; any.short_game; shape.length.under_2h!;
    shape.length.h2_5; any.weekend_game*0; shape.length.h5_10; any.long_game; shape.length.h40_80; shape.length.over_80h!; shape.length.no_finish`,
  "Time and money": `
    any.paid_luck*0; asks.money_pressure*0; asks.limited_time*0; asks.daily*0; asks.grind*0; asks.padding*0; asks.slow_start*0; asks.series_knowledge*0`,
  "Be warned": `
    warnings.phobias.heights*0=heights / große Höhe; warnings.phobias.motion_sickness*0=motion sickness / Bewegungsübelkeit; warnings.phobias.deep_water*0=deep water / tiefes Wasser;
    warnings.phobias.sea_creatures*0=sea creatures / Meerestiere; warnings.phobias.giant_things*0=giant things / riesige Dinge; warnings.phobias.snakes*0=snakes / Schlangen;
    warnings.phobias.rats*0=rats and mice / Ratten und Mäuse; warnings.phobias.insects*0=crawling insects / krabbelnde Insekten; warnings.phobias.spiders*0=crawling spiders / krabbelnde Spinnen;
    warnings.phobias.many_holes*0=clusters of holes / Löcher dicht an dicht; warnings.phobias.tight_spaces*0=tight spaces / enge Räume; warnings.phobias.darkness*0=deep darkness / tiefe Dunkelheit;
    warnings.phobias.being_chased*0=being chased / verfolgt werden; warnings.phobias.jump_scares*0=jump scares / Jumpscares; warnings.phobias.loud_noises*0=sudden loud noises / plötzlicher Lärm;
    warnings.phobias.dolls_clowns*0=dolls or clowns / Puppen oder Clowns; warnings.phobias.needles_surgery*0=needles and surgery / Nadeln und Operationen;
    warnings.phobias.vomit*0=vomiting / Erbrechen; any.animals_hurt*0; warnings.gore*0; warnings.violence*0; warnings.language*0; warnings.sexual*0`,
  "Secrets and lies": `
    story.motifs.serial_killer; story.motifs.murder_mystery; story.motifs.missing_person; story.motifs.haunted_house; story.motifs.small_town_secret; story.motifs.cult;
    story.motifs.secret_society*6=with a secret society / mit einem Geheimbund; story.motifs.conspiracy*6=with a conspiracy / mit einer Verschwörung; story.motifs.evil_company;
    story.motifs.experiment*6=with experiments on people / mit Menschenversuchen; story.motifs.inner_voices*6=with voices in your head / mit Stimmen im Kopf;
    story.motifs.other_self*6=with your other self / mit deinem anderen Ich; story.motifs.double*6=with twins and doubles / mit Doppelgängern;
    story.motifs.double_life*6=with a double life / mit einem Doppelleben; story.motifs.amnesia; story.motifs.haunted_by_past*6=with a past that haunts / mit quälender Vergangenheit;
    story.motifs.ordinary_turns_strange*6=where the ordinary turns strange / mit Alltag, der seltsam wird; story.motifs.dream_or_simulation*6=with a dream or simulation / mit Traum oder Simulation;
    story.motifs.whom_to_trust*6=where nobody can be trusted / voller Misstrauen; story.motifs.you_are_the_villain*6=where you turn out to be the villain / mit dir als Schurken;
    story.motifs.hidden_mastermind*6=with a hidden mastermind / mit einem geheimen Drahtzieher; story.motifs.betrayal*6=with a friend who betrays you / mit Verrat unter Freunden;
    story.motifs.switching_sides*6=with people who change sides / mit Seitenwechseln; people.scheming; story.motifs.court_intrigue*6=with intrigue at court / mit Intrigen am Hof`,
  "Adventures": `
    story.kind_of_story.adventure*6=treasure hunts / Schatzsuchen; story.kind_of_story.swashbuckler*6=pirates and swordsmen / Mantel und Degen; story.motifs.lost_civilization; story.motifs.road_trip;
    story.kind_of_story.road_story*6=road trips / Roadtrips; story.motifs.stranded; story.kind_of_story.survival_story*6=survival stories / Überlebenskämpfe;
    story.motifs.imprisoned*6=where you are locked up / in Gefangenschaft; story.motifs.death_game; story.motifs.trapped_in_a_game*6=trapped in a game / in einem Spiel gefangen;
    story.motifs.tournament*6=with a tournament / mit einem Turnier; story.motifs.underdog*6=where the underdog wins / mit Sieg des Außenseiters; story.world_at_stake;
    story.motifs.heroic_sacrifice*6=with a sacrifice / mit einem Opfertod; story.motifs.dying_hero*6=with a hero who is dying / mit einem sterbenden Helden;
    story.motifs.fallen_hero*6=with a hero who falls / mit einem gefallenen Helden; story.motifs.redemption*6=with something to make up for / mit Wiedergutmachung;
    story.kind_of_story.disaster*6=disasters / Katastrophen; story.motifs.pandemic*6=with a plague / mit einer Seuche; story.motifs.last_human`,
  "Magic and sci-fi": `
    story.kind_of_story.cyberpunk*6=cyberpunk / Cyberpunk; story.kind_of_story.dystopia*6=dystopia / Dystopie; story.kind_of_story.after_the_end*6=after the end of the world / nach dem Weltuntergang;
    story.kind_of_story.giant_robots*6=giant robots / Riesenroboter; story.motifs.machine_revolt*6=with machines that turn on us / mit Aufstand der Maschinen;
    story.motifs.clones*6=with clones / mit Klonen; story.kind_of_story.hard_science*6=science fiction close to science / realistische Science-Fiction;
    story.kind_of_story.space_opera*6=space opera / Space Opera; story.kind_of_story.alien_story*6=alien stories / Alien-Geschichten; story.motifs.first_contact;
    story.motifs.alien_invasion*6=with an alien invasion / mit Alien-Invasion; story.kind_of_story.superhero*6=superhero stories / Superheldengeschichten;
    story.kind_of_story.magical_girl*6=magical girls / Magical Girls; story.motifs.transported*6=where you land in another world / in fremder Welt gelandet;
    story.motifs.worlds_in_books*6=with worlds inside books / mit Welten in Büchern; story.motifs.parallel_worlds*6=with parallel worlds / mit Parallelwelten; story.motifs.time_loop!;
    story.kind_of_story.time_travel*6=time travel stories / Zeitreisegeschichten; story.motifs.time_travel*6=with time travel / mit Zeitreisen;
    story.motifs.changing_past*6=where you change the past / mit veränderter Vergangenheit; story.motifs.body_swap*6=with bodies that are swapped / mit Körpertausch;
    story.motifs.reborn*6=where you are born again / mit Wiedergeburt; story.motifs.resurrection*6=with a way back from death / mit Rückkehr aus dem Tod;
    story.motifs.possession*6=with possession / mit Besessenheit; story.motifs.deal_with_devil*6=with a deal with the devil / mit Teufelspakt; story.motifs.curse;
    story.kind_of_story.ghost_story*6=ghost stories / Geistergeschichten; story.kind_of_story.zombie_story*6=zombie stories / Zombiegeschichten;
    story.kind_of_story.monster_story*6=monster stories / Monstergeschichten; story.kind_of_story.urban_fantasy*6=fantasy in our world / Fantasy in unserer Welt;
    story.kind_of_story.dark_fantasy*6=dark fantasy / Dark Fantasy; story.motifs.ancient_evil*6=with an ancient evil / mit einem uralten Übel;
    story.motifs.powerful_object*6=with a powerful object / mit mächtigem Gegenstand; story.motifs.prophecy*6=with a prophecy / mit einer Prophezeiung;
    story.motifs.chosen_one*6=with the chosen one / mit einem Auserwählten; story.kind_of_story.sword_sorcery*6=swords and sorcery / Schwerter und Zauberei;
    story.kind_of_story.high_fantasy*6=epic fantasy / epische Fantasy; story.kind_of_story.fairy_tale*6=fairy tales / Märchen`,
  "Kinds of story": `
    story.kind_of_story.childrens_story*6=stories for children / Kindergeschichten; story.kind_of_story.comedy*6=comedy / Komödie;
    story.kind_of_story.romantic_comedy*6=romantic comedies / Liebeskomödien; story.kind_of_story.love_story*6=love stories / Liebesgeschichten;
    story.kind_of_story.slice_of_life*6=stories of everyday life / Alltagsgeschichten; story.kind_of_story.family_story*6=family stories / Familiengeschichten;
    story.kind_of_story.coming_of_age*6=stories of growing up / vom Erwachsenwerden; story.kind_of_story.school_story*6=school stories / Schulgeschichten;
    story.motifs.school_life*6=with school life / mit Schulalltag; story.kind_of_story.sports_story*6=sports stories / Sportgeschichten;
    story.kind_of_story.autobiographical*6=the maker’s own life / Autobiografisches; story.motifs.making_a_game*6=about making games / über das Spielemachen;
    story.kind_of_story.philosophical*6=philosophical stories / philosophische Geschichten; story.kind_of_story.tragedy*6=tragedies / Tragödien;
    story.kind_of_story.royal_drama*6=royal drama / Königsdramen; story.kind_of_story.history_story*6=historical drama / Historiendramen;
    story.kind_of_story.war_story*6=war stories / Kriegsgeschichten; story.kind_of_story.political*6=political stories / politische Geschichten;
    story.kind_of_story.courtroom*6=courtroom drama / Gerichtsdramen; story.kind_of_story.police*6=police stories / Polizeigeschichten;
    story.kind_of_story.detective*6=detective stories / Detektivgeschichten; story.kind_of_story.whodunit*6=whodunits / Krimis zum Miträtseln; story.kind_of_story.noir*6=film noir / Film noir;
    story.kind_of_story.gangster*6=gangster stories / Gangstergeschichten; story.kind_of_story.heist*6=a heist story / Coups; story.kind_of_story.spy*6=spy stories / Agentengeschichten;
    story.kind_of_story.thriller*6=thrillers / Thriller; story.kind_of_story.western*6=westerns / Western; story.kind_of_story.martial_arts*6=kung fu stories / Kung-Fu-Geschichten;
    story.kind_of_story.b_movie*6=trashy on purpose / absichtlicher Trash`,
  "Plot and cast": `
    story.everyday; story.characters; story.dialogue*0; story.own_hero*0; story.personal*0; story.importance*0; shape.set_pieces; story.villain; story.twists; story.mystery!; story.slow_burn;
    story.complexity; story.lore; shape.quests*0; shape.side_content`,
  "How it is told": `
    asks.reading; kind.names.text_adventure*6=text adventures / Textadventures; kind.names.visual_novel*6=visual novels / Visual Novels; kind.names.otome*6=otome / Otome;
    kind.names.dating_sim*6=dating sims / Dating-Sims; kind.names.interactive_drama*6=interactive films / interaktive Filme; kind.names.fmv_game*6=filmed games / gefilmte Spiele;
    story.told_through.live_action*6=told by filmed actors / erzählt in echten Filmszenen; story.cutscenes*0; kind.names.point_and_click*6=point and click / Point-and-Click;
    kind.names.narrative_adventure*6=story adventures / Story-Adventures; kind.names.walking_sim*6=walking simulators / Walking-Simulatoren; story.told_by_places;
    story.told_through.item_texts*6=told through its items / erzählt durch Gegenstände; story.told_through.notes*6=told in found notes / erzählt in Notizen;
    story.told_through.chat*6=told in messages and screens / erzählt in Chats; story.told_through.news*6=told in news and headlines / erzählt in Schlagzeilen;
    story.told_through.radio*6=told over the radio / erzählt über Funk; story.told_through.songs*6=told in songs / erzählt in Liedern;
    story.told_through.no_words*6=told without words / erzählt ohne Worte; story.told_through.comics*6=told in comic panels / erzählt in Comicbildern;
    story.told_through.narrator*6=told by a narrator / mit Erzählstimme; story.told_through.commentary*6=with commentators / mit Kommentatoren; story.told_through.host*6=with a host / mit Moderator;
    story.told_through.comments_on_you*6=where the game talks about you / mit Sprüchen über dich; story.knows_it_is_a_game; story.turns_into_something_else; story.out_of_order; story.in_pieces;
    story.unreliable; story.open_to_interpretation; story.symbolic; story.poetic`,
  "Choices and endings": `
    freedom.story_choices!; freedom.moral_choices; story.told_through.events*0=little events to decide / kleine Zwischenfälle; people.judging;
    people.companion_kinds.recruits*6=people you can lose / Gefährten, die sterben können; people.reputation; people.persuading; freedom.role; story.ending.happy*6=a happy ending / glückliches Ende;
    story.ending.bittersweet*6=a bittersweet ending / bittersüßes Ende; story.ending.sad*6=a sad ending / trauriges Ende; story.ending.shock*6=an ending that shocks / schockierendes Ende;
    story.ending.cliffhanger*6=a cliffhanger / Cliffhanger; story.ending.open*6=an open ending / offenes Ende; story.ending.several*6=several endings / mehrere Enden;
    story.ending.secret_ending*6=a hidden true ending / geheimes wahres Ende`,
  "Big themes": `
    any.queer; theme.sexuality_and_gender; any.love!; theme.machines; theme.technology; theme.science; theme.history; theme.politics; theme.oppression; theme.prejudice; theme.money; theme.crime;
    theme.justice; theme.right_and_wrong; theme.guilt; theme.revenge; any.war; theme.war=what war does / Folgen des Krieges; theme.heroism; theme.survival; theme.fate; theme.faith; theme.meaning;
    theme.death; theme.grief; theme.loneliness; any.mental_health; theme.mind; theme.obsession; theme.memory; theme.identity; theme.humanity; theme.nature; theme.art; theme.growing_old;
    theme.growing_up; theme.friendship; theme.kindness; theme.community; theme.family!`,
  "People": `
    story.motifs.found_family; story.bonds.whole_family*6=a whole family / ganze Familie; story.bonds.grandparents*6=grandparent and grandchild / Großeltern und Enkel;
    story.bonds.mother_child*6=mother and child / Mutter und Kind; story.bonds.father_child*6=father and child / Vater und Kind; story.bonds.siblings*6=brothers and sisters / Geschwister;
    people.companion_kinds.child*6=a child at your side / Kind an deiner Seite; people.companion_kinds.family*6=family members at your side / Familie an deiner Seite; people.talking;
    people.befriending; people.dating; story.bonds.new_love*6=new love / frische Liebe; story.bonds.couple*6=a couple / Liebespaar; story.bonds.lost_love*6=lost love / verlorene Liebe;
    story.motifs.love_triangle*6=with a love triangle / mit Dreiecksbeziehung; story.bonds.queer_love*6=queer love / queere Liebe;
    story.bonds.nonhuman_love*6=love with someone who isn’t human / Liebe zu einem Fabelwesen; story.bonds.human_machine*6=a human and a machine / Mensch und Maschine;
    people.companion_kinds.robot*6=a robot at your side / Roboter an deiner Seite; people.companion_kinds.voice*6=a voice on the radio / Stimme im Funkgerät;
    story.bonds.work_partners*6=two partners at work / zwei Partner im Dienst; people.companion_kinds.partner*6=a partner at your side / Partner an deiner Seite; people.companions!;
    people.companion_kinds.crew*6=a crew at your side / Crew an deiner Seite; story.bonds.team*6=a team / Team; people.companion_kinds.party*6=a party of heroes / Heldengruppe;
    people.companion_kinds.friends*6=friends at your side / Freunde an deiner Seite; story.bonds.friends*6=old friends / alte Freunde;
    story.bonds.mentor*6=a mentor and a student / Lehrmeister und Schüler; story.bonds.rivals*6=old rivals / alte Rivalen; story.bonds.enemies_allied*6=enemies who must cooperate / verbündete Feinde;
    story.bonds.comrades*6=comrades in war / Kameraden im Krieg; people.companion_kinds.soldiers*6=fellow soldiers at your side / Soldaten an deiner Seite;
    people.companion_kinds.horse*6=a horse at your side / Pferd an deiner Seite; people.companion_kinds.dog*6=a dog at your side / Hund an deiner Seite;
    people.companion_kinds.cat*6=a cat at your side / Katze an deiner Seite; people.companion_kinds.other_animal*6=another animal at your side / anderes Tier an deiner Seite;
    story.bonds.human_animal*6=a human and an animal / Mensch und Tier; people.companion_kinds.caught_creatures*6=creatures you caught at your side / gefangene Monster als Helfer;
    people.companion_kinds.monster*6=a creature at your side / Monster an deiner Seite; story.motifs.monster_friend; people.companion_kinds.spirit*6=a ghost at your side / Geist an deiner Seite;
    story.bonds.human_spirit*6=a human and a spirit / Mensch und Geist`,
  "Who you are": `
    lead.who.ghost_or_dead; lead.who.zombie*6=as a zombie / als Zombie; lead.who.vampire; lead.who.demon*6=as a demon / als Dämon; lead.who.monster; lead.who.alien; lead.who.robot;
    lead.who.vehicle_only*6=as a vehicle / als Fahrzeug; lead.who.object; lead.who.force_of_nature*6=as a force of nature / als Naturgewalt; lead.who.god; lead.who.dragon; lead.who.dinosaur;
    lead.who.insect; lead.who.tiny; lead.who.animal; lead.who.cat!; lead.who.dog; lead.who.mascot*6=as a cartoon mascot / als Cartoon-Maskottchen;
    lead.who.fantasy_people*6=as an elf or a dwarf / als Elf oder Zwerg; lead.who.anything*6=as anything you like / als alles, was du willst; lead.ordinary_lead;
    lead.role.parent*6=as a parent / als Mutter oder Vater; lead.who.child; lead.who.teenager*0; lead.who.old_person; lead.who.woman*0; lead.who.man*0=as a man / als Mann;
    lead.who.trans*6=as a trans character / als trans Person; lead.who.queer*6=as a queer character / als queere Person; lead.who.person_of_color*6=as a person of color / als Person of Color;
    lead.who.disabled*6=as somebody with a disability / als Mensch mit Behinderung; lead.who.silent*6=as somebody who never speaks / als stumme Figur;
    lead.who.real_person*6=as a real person / als echte Person; lead.who.group*6=as a group / als Gruppe; lead.who.several_leads*6=as several people in turn / als mehrere im Wechsel;
    lead.who.heirs*6=as your own heirs / als deine eigenen Erben`,
  "Hero or villain": `
    lead.role.ruler*6=as a ruler / als Herrscher; lead.role.prince_princess*6=as a prince or princess / als Prinz oder Prinzessin; lead.role.commander*6=as a general / als General;
    lead.role.soldier*6=as a soldier / als Soldat; lead.role.mercenary*6=as a mercenary / als Söldner; lead.role.rebel*6=as a rebel / als Rebell; lead.role.survivor*6=as a survivor / als Überlebender;
    lead.role.adventurer*6=as an adventurer / als Abenteurer; lead.role.knight*6=as a knight / als Ritter; lead.role.wizard*6=as a witch or wizard / als Hexe oder Zauberer;
    lead.role.priest*6=as a priest or cultist / als Priester oder Kultist; lead.role.ghost_hunter*6=as a ghost hunter / als Geisterjäger;
    lead.role.monster_hunter*6=as a monster hunter / als Monsterjäger; lead.role.viking*6=as a Viking / als Wikinger; lead.role.pirate*6=as a pirate / als Pirat;
    lead.role.samurai_ninja*6=as a samurai or ninja / als Samurai oder Ninja; lead.role.martial_artist*6=as a martial artist / als Kampfkünstler; lead.role.superhero*6=as a superhero / als Superheld;
    any.superheroes; lead.who.licensed_hero*6=as a hero you know / als bekannter Held; any.spies; lead.role.spy*6=as a spy / als Spion; lead.role.hacker*6=as a hacker / als Hacker;
    lead.role.assassin*6=as an assassin / als Assassine; lead.dark_lead; lead.role.prisoner*6=as a prisoner / als Gefangener; lead.role.thief*6=as a thief / als Dieb;
    lead.role.gangster*6=as a gangster / als Gangster; lead.role.smuggler*6=as a smuggler / als Schmuggler; lead.role.card_player*6=as a gambler / als Zocker;
    lead.role.cowboy*6=as a cowboy / als Cowboy`,
  "Your job": `
    lead.role.artist*6=as an artist / als Künstler; lead.role.musician*6=as a musician / als Musiker; lead.role.idol*6=as an idol or dancer / als Idol oder Tänzer;
    lead.role.athlete*6=as an athlete / als Sportler; lead.role.manager*6=as a coach / als Trainer; lead.role.racer*6=as a racing driver / als Rennfahrer; lead.role.driver*6=as a courier / als Kurier;
    lead.role.captain*6=as a captain / als Kapitän; lead.role.astronaut*6=as an astronaut / als Astronaut; lead.role.scientist*6=as a scientist / als Forscher;
    lead.role.doctor*6=as a doctor / als Arzt; lead.role.rescuer*6=as a firefighter / bei der Feuerwehr; lead.role.police*6=as police / bei der Polizei;
    lead.role.detective*6=as a detective / als Detektiv; lead.role.journalist*6=as a journalist / als Reporter; lead.role.lawyer*6=as a lawyer / als Anwalt;
    lead.role.official*6=as a border guard / als Grenzbeamter; lead.role.teacher*6=as a teacher / als Lehrer; lead.role.student*6=as a student / als Schüler;
    lead.role.office_worker*6=as an office worker / im Bürojob; lead.role.cleaner*6=as a cleaner / als Putzkraft; lead.role.cook*6=as a cook / als Koch;
    lead.role.shopkeeper*6=as a shopkeeper / als Ladenbesitzer; lead.role.trader*6=as a trader / als Händler; lead.role.craftsman*6=as a craftsperson / als Handwerker;
    lead.role.builder*6=as a builder / als Baumeister; lead.role.mayor*6=as a mayor / als Bürgermeister; lead.role.settler*6=as a settler / als Siedler; lead.role.farmer*6=as a farmer / als Bauer;
    lead.role.trainer*6=as a creature trainer / als Monstertrainer; lead.role.hunter_fisher*6=as a hunter / als Jäger`,
  "Business": `
    make.honest_work; kind.names.job_sim*6=job simulators / Job-Simulatoren; kind.names.time_management*6=time management / Zeitmanagement;
    make.in_charge_of.restaurant*6=a restaurant to run / eigenes Restaurant; make.in_charge_of.hotel*6=a hotel to run / eigenes Hotel; make.in_charge_of.shop*6=a shop to run / eigener Laden;
    make.trading; kind.names.trading_game*6=trading games / Handelsspiele; make.business; make.in_charge_of.company*6=a company to run / eigene Firma; kind.names.tycoon*6=tycoons / Tycoon-Spiele;
    kind.names.management_sim*6=management sims / Managementspiele; make.leading_people; make.in_charge_of.hospital*6=a hospital to run / eigenes Krankenhaus;
    make.in_charge_of.school*6=a school to run / eigene Schule; make.in_charge_of.museum*6=a museum to run / eigenes Museum; make.in_charge_of.park_zoo*6=a park or zoo to run / eigener Park oder Zoo;
    make.in_charge_of.film_tv*6=a film studio to run / eigenes Filmstudio; make.in_charge_of.game_studio*6=a game studio to run / eigenes Spielestudio;
    make.in_charge_of.band_studio*6=a band to manage / eigene Band; make.in_charge_of.sports_club*6=a sports club to run / eigener Sportverein;
    kind.names.sports_manager*6=sports managers / Sportmanager; make.in_charge_of.racing_team*6=a racing team to run / eigenes Rennteam;
    make.in_charge_of.transport*6=transport lines to run / eigenes Verkehrsnetz; make.in_charge_of.factory*6=a factory to run / eigene Fabrik; play.watching_it_run;
    kind.names.idle_game*6=idle games / Idle-Spiele; growth.ever_bigger`,
  "City and empire": `
    make.in_charge_of.gang*6=a gang to run / eigene Gang; make.in_charge_of.cult*6=a cult to run / eigene Sekte; make.in_charge_of.dungeon*6=a dungeon to run / eigener Dungeon;
    make.in_charge_of.caravan*6=an expedition to lead / eigene Expedition; make.in_charge_of.crew_ship*6=a ship and its crew / eigenes Schiff mit Crew;
    make.in_charge_of.space_program*6=a space program to run / eigenes Raumfahrtprogramm; make.in_charge_of.space_empire*6=a space empire to run / eigenes Sternenreich;
    make.in_charge_of.planet*6=a planet to run / eigene Planeten; make.in_charge_of.species_or_life*6=a species to guide / eigene Spezies; kind.names.god_game*6=god games / Götterspiele;
    growth.generations; growth.technology; make.in_charge_of.army_base*6=an army base to run / eigener Stützpunkt; make.in_charge_of.country*6=a country to run / eigenes Land;
    make.in_charge_of.city*6=a city to run / eigene Stadt; kind.names.city_builder*6=city builders / Städtebauspiele; make.building_kinds.roads_zones*6=roads and zones / Straßen und Zonen;
    make.settlement!; make.in_charge_of.village*6=a village to run / eigenes Dorf; make.in_charge_of.colony*6=a colony to run / eigene Kolonie; kind.names.colony_sim*6=colony sims / Koloniespiele;
    growth.team`,
  "Building": `
    make.building; make.building_kinds.plans*6=workers who build for you / Arbeiter, die für dich bauen; make.building_kinds.defenses*6=walls and defenses / Mauern und Abwehr;
    make.building_kinds.bridges*6=bridges to build / Brücken bauen; make.building_kinds.tracks_routes*6=tracks to lay / Strecken bauen;
    make.building_kinds.vehicles*6=vehicles to build / Fahrzeuge bauen; make.building_kinds.machines*6=pipes and conveyor belts / Rohre und Förderbänder;
    kind.names.factory_game*6=factory games / Fabrikspiele; make.production!; make.tinkering; make.creating; kind.names.user_made_platform*6=games by players / Spiele von Spielern;
    make.building_kinds.on_a_grid*6=building on a grid / Bauen im Raster; make.building_kinds.free_placing*6=building without a grid / Bauen ohne Raster;
    make.building_kinds.single_blocks*6=building with blocks / Bauen mit Blöcken; make.building_kinds.terrain*6=ground to shape / Gelände formen; make.digging; make.gathering; make.crafting;
    make.building_kinds.ready_rooms*6=rooms to place / Räume platzieren; make.building_kinds.furniture*6=furniture to place / Möbel aufstellen`,
  "Home and farm": `
    make.decorating!; make.dressing_up; shape.home_base!; make.in_charge_of.household*6=a household to run / eigener Haushalt; kind.names.life_sim*6=life sims / Lebenssimulationen;
    make.in_charge_of.family_line*6=a family over generations / Familie über Generationen; make.caring; kind.names.raising_sim*6=raising sims / Aufzuchtspiele; make.creatures!;
    make.in_charge_of.farm*6=a farm to run / eigener Bauernhof; make.farming!; kind.names.farming_sim*6=farming sims / Bauernhofspiele; any.fishing; any.food; make.cooking!;
    kind.names.cooking_game*6=cooking games / Kochspiele`,
});

export interface Word {
  /** Its place in the round. */
  at: number;
  address: string;
  text: string;
  /** Its English name, whatever the language of the page. */
  en: string;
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
  en: string;
  /** Its first word in the round, and the one after its last. */
  from: number;
  to: number;
}

function read(): { round: Word[]; lands: Land[] } {
  const round: Word[] = [];
  const lands = GROUPS.flatMap(([area, names]) => names.map(({ name, en: group }): Land => {
    const from = round.length;
    for (const entry of IN_GROUP[group]!.split(";")) {
      const [, address = "", first, worth = "10", own] = /^\s*([a-z0-9_.]+)(!?)(?:\*(\d+))?(?:=(.+))?$/s.exec(entry) ?? [];
      const { en, text } = own ? nameIn(own) : (WORDS.get(address) ?? { en: address, text: address });
      round.push({ at: round.length, address, en, text, slug: slugOf(en), area, worth: Number(worth) / 10, isFirst: first === "!" });
    }
    return { area, name, en: group, from, to: round.length };
  }));
  return { round, lands };
}

export const { round: ROUND_OF_WORDS, lands: LANDS } = read();
const [byAddress, bySlug] = [new Map(ROUND_OF_WORDS.map((word) => [word.address, word])), new Map(ROUND_OF_WORDS.map((word) => [word.slug, word]))];
export const wordAt = (address: string): Word | undefined => byAddress.get(address);
export const wordCalled = (slug: string): Word | undefined => bySlug.get(slug);
export const landCalled = (slug: string): Land | undefined => LANDS.find(({ en }) => slugOf(en) === slug);
