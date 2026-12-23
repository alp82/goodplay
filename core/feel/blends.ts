/**
 * One word that people use for what the list has in several places. Somebody
 * who wants a ship doesn't care whether it is the place, the vehicle or the
 * subject. A blend has as much of it as the strongest of its parts. A part with
 * a factor counts less: a game with boats in it is not a game about ships. Nor
 * is one with a ship among its places, because the usual game has nine of
 * them, and a few subjects. And a game can be called horror and hardly frighten.
 */
export interface Blend {
  key: string;
  label: string;
  means: string;
  /** Addresses in the list, some with a factor, such as "move.vehicles.boats*0.6". */
  of: string;
}

/** Blends stand in a group of their own, which the list doesn't have. */
export const BLEND_GROUP = { key: "any", label: "In short" };

export const BLENDS: Blend[] = [
  { key: "puzzles", label: "Puzzles", means: "Puzzles and riddles of any kind.", of: "think.spatial think.logic think.deciphering think.items_and_riddles think.physics*0.8 think.rule_discovery*0.8 think.deduction*0.8 think.programming think.matching think.narrowing" },
  { key: "ships", label: "Ships and the sea", means: "On a ship, with one, or about them.", of: "move.sailing world.places.ship*0.6 world.places.open_sea*0.6 theme.subjects.ships*0.8 kind.names.naval_combat make.in_charge_of.crew_ship*0.7 lead.role.captain*0.7 move.vehicles.boats*0.5" },
  { key: "underwater", label: "Under water", means: "Diving, or a world below the surface.", of: "move.diving world.places.underwater*0.6 move.vehicles.submarines*0.5 theme.subjects.sea*0.7" },
  { key: "trains", label: "Trains", means: "On a train, driving one, or building the line.", of: "world.places.train*0.6 move.vehicles.trains*0.6 theme.subjects.trains*0.8 world.places.train_station*0.5" },
  { key: "cars", label: "Cars", means: "Driving, racing or tuning cars.", of: "move.driving move.racing move.vehicles.race_cars theme.subjects.cars*0.8 move.vehicles.cars*0.6" },
  { key: "motorcycles", label: "Motorcycles", means: "Riding motorcycles, or races with them.", of: "play.sports.motorcycling kind.names.bike_racer move.vehicles.motorcycles*0.7" },
  { key: "aircraft", label: "Planes and helicopters", means: "Flying a plane or a helicopter.", of: "kind.names.flight_sim theme.subjects.aviation*0.8 move.vehicles.planes*0.8 move.vehicles.helicopters*0.6" },
  { key: "space", label: "Space", means: "Among the stars: ships, stations and other planets.", of: "world.space kind.names.space_sim kind.names.space_combat world.places.spaceship*0.5 world.places.space_station*0.5 world.places.open_space*0.5 theme.subjects.space_travel*0.5" },
  { key: "horses", label: "Horses", means: "Riding horses or caring for them.", of: "move.vehicles.horses*0.8 world.beings.horses people.companion_kinds.horse play.sports.horse_racing" },
  { key: "dogs", label: "Dogs", means: "A dog at your side, or you are one.", of: "lead.who.dog people.companion_kinds.dog world.beings.dogs*0.7" },
  { key: "cats", label: "Cats", means: "A cat at your side, or you are one.", of: "lead.who.cat people.companion_kinds.cat world.beings.cats*0.7" },
  { key: "animals", label: "Animals", means: "Animals matter, as heroes, as friends or as a task.", of: "lead.who.animal theme.subjects.animals*0.8 theme.subjects.pets*0.8 world.beings.farm_animals world.beings.wild_animals world.beings.talking_animals*0.8 people.companion_kinds.other_animal lead.who.cat lead.who.dog make.in_charge_of.park_zoo*0.5" },
  { key: "dinosaurs", label: "Dinosaurs", means: "Dinosaurs in any role.", of: "world.beings.dinosaurs theme.subjects.dinosaurs*0.8 lead.who.dinosaur" },
  { key: "dragons", label: "Dragons", means: "Dragons in any role.", of: "world.beings.dragons lead.who.dragon move.vehicles.flying_creatures*0.7" },
  { key: "insects", label: "Insects", means: "Insects in any role.", of: "world.beings.insects lead.who.insect" },
  { key: "spiders", label: "Spiders", means: "Spiders can be seen.", of: "warnings.phobias.spiders world.beings.spiders" },
  { key: "zombies", label: "Zombies", means: "Zombies in any role.", of: "world.beings.zombies story.kind_of_story.zombie_story lead.who.zombie" },
  { key: "vampires", label: "Vampires", means: "Vampires in any role.", of: "world.beings.vampires lead.who.vampire" },
  { key: "ghosts", label: "Ghosts", means: "Ghosts in any role.", of: "world.beings.ghosts lead.who.ghost_or_dead story.kind_of_story.ghost_story lead.role.ghost_hunter people.companion_kinds.spirit*0.7" },
  { key: "robots", label: "Robots", means: "Robots and thinking machines in any role.", of: "world.robots world.beings.robots*0.8 lead.who.robot theme.subjects.robots_ai*0.8 people.companion_kinds.robot*0.7 move.vehicles.mechs*0.8" },
  { key: "aliens", label: "Aliens", means: "Life from other planets in any role.", of: "world.beings.aliens lead.who.alien story.kind_of_story.alien_story story.motifs.alien_invasion story.motifs.first_contact" },
  { key: "pirates", label: "Pirates", means: "Pirates in any role.", of: "theme.subjects.pirates*0.8 lead.role.pirate story.kind_of_story.swashbuckler*0.6" },
  { key: "ninjas_samurai", label: "Ninjas and samurai", means: "Ninjas and samurai in any role.", of: "theme.subjects.ninjas_samurai*0.8 lead.role.samurai_ninja" },
  { key: "knights", label: "Knights and castles", means: "The Middle Ages, real or imagined.", of: "world.medieval theme.subjects.knights*0.8 lead.role.knight world.places.castle*0.5 world.periods.middle_ages*0.8" },
  { key: "vikings", label: "Vikings", means: "Vikings and the myths of the north.", of: "theme.subjects.vikings*0.8 lead.role.viking world.myths.norse*0.8" },
  { key: "wild_west", label: "Wild West", means: "Cowboys, dust and revolvers.", of: "world.periods.wild_west theme.subjects.wild_west*0.8 lead.role.cowboy story.kind_of_story.western" },
  { key: "magic", label: "Magic and wizards", means: "A world with magic, or spells to cast.", of: "world.magic fight.weapons.magic*0.7 lead.role.wizard world.beings.wizards*0.7 world.beings.witches*0.7" },
  { key: "superheroes", label: "Superheroes", means: "Superheroes and their powers.", of: "lead.role.superhero story.kind_of_story.superhero" },
  { key: "spies", label: "Spies", means: "Spies and secret missions.", of: "theme.subjects.spies*0.8 lead.role.spy story.kind_of_story.spy" },
  { key: "detective", label: "Detective stories", means: "A case to solve, or a detective to follow.", of: "think.deduction lead.role.detective kind.names.detective_game story.kind_of_story.detective story.kind_of_story.whodunit story.motifs.murder_mystery" },
  { key: "heists", label: "Heists", means: "Planning a theft and getting away with it.", of: "story.drives.heist story.kind_of_story.heist lead.role.thief*0.8" },
  { key: "hacking", label: "Hacking", means: "Breaking into computers.", of: "play.power.hacking lead.role.hacker" },
  { key: "school", label: "School", means: "At a school, or about being a pupil.", of: "world.places.school*0.6 world.places.university*0.5 theme.subjects.school_life*0.8 story.kind_of_story.school_story story.motifs.school_life lead.role.student*0.8 make.in_charge_of.school" },
  { key: "prison", label: "Prison", means: "In a prison, or running one.", of: "world.places.prison*0.6 lead.role.prisoner make.in_charge_of.prison story.motifs.imprisoned*0.7" },
  { key: "hospital", label: "Hospitals and medicine", means: "Doctors, patients and illness.", of: "world.places.hospital*0.6 theme.subjects.medicine*0.8 lead.role.doctor make.in_charge_of.hospital" },
  { key: "food", label: "Food and cooking", means: "Cooking, serving or simply lots of food.", of: "make.cooking theme.subjects.cooking*0.8 theme.subjects.food_sweets*0.8 lead.role.cook kind.names.cooking_game make.in_charge_of.restaurant world.places.food_land*0.6" },
  { key: "fishing", label: "Fishing", means: "Fishing, as the point of the game or beside it.", of: "play.sports.fishing theme.subjects.fishing*0.8 play.pastimes.fishing*0.7" },
  { key: "music", label: "Making music", means: "Playing, singing or composing.", of: "play.rhythm sound.you_play_it theme.subjects.music_scene*0.8 lead.role.musician kind.names.music_maker play.pastimes.music_making*0.6" },
  { key: "dancing", label: "Dancing", means: "Dancing, on a mat or on the screen.", of: "play.music_play.steps play.music_play.copy_dancer kind.names.dance_game theme.subjects.dance*0.8 play.pastimes.dancing*0.6" },
  { key: "singing", label: "Singing", means: "Singing into a microphone.", of: "play.music_play.singing kind.names.singing_game play.pastimes.karaoke*0.6" },
  { key: "chess", label: "Chess", means: "Chess, or something close to it.", of: "kind.names.chess_like play.table_games.chess*0.7" },
  { key: "horror", label: "Horror", means: "Meant to frighten you.", of: "feel.fear kind.names.survival_horror*0.7 kind.names.psychological_horror*0.7 kind.names.hide_horror*0.7 kind.names.asymmetric_horror*0.7 kind.names.horror_co_op*0.7 feel.unease*0.6" },
  { key: "fighting_game", label: "Fighting game", means: "Two on a stage, each with moves of their own.", of: "kind.names.fighting_2d kind.names.fighting_3d kind.names.platform_fighter fight.duels*0.5" },
  { key: "war", label: "War", means: "Soldiers, battles and what they leave behind.", of: "theme.war world.military*0.8 story.kind_of_story.war_story world.periods.world_war_1*0.8 world.periods.world_war_2*0.8 world.places.battlefield*0.5" },
  { key: "love", label: "Love and romance", means: "Falling in love, or a story about it.", of: "feel.romance people.dating kind.names.dating_sim kind.names.otome story.kind_of_story.love_story story.kind_of_story.romantic_comedy" },
  { key: "queer", label: "Queer stories", means: "Queer characters, love and lives.", of: "lead.who.queer lead.who.trans story.bonds.queer_love theme.sexuality_and_gender*0.8" },
  { key: "mental_health", label: "Mental health", means: "Depression, anxiety and other troubles of the mind.", of: "theme.subjects.mental_health*0.8 theme.mind*0.8 warnings.contains.mental_illness*0.8" },
  { key: "time_travel", label: "Time travel", means: "Traveling through time, turning it back or living it again.", of: "world.time_bends story.motifs.time_travel story.motifs.time_loop story.kind_of_story.time_travel play.power.rewind_time" },
  { key: "snow", label: "Snow and ice", means: "Winter, or a frozen place.", of: "world.places.snow_ice*0.5 world.season.winter world.regions.arctic" },
  { key: "toys", label: "Toys", means: "Toys come alive, or everything is made of them.", of: "world.beings.toys theme.subjects.toys*0.8 look.technique.toy_bricks look.figures.puppets_toys" },
  { key: "japan", label: "Japan", means: "Set in Japan, or full of its legends.", of: "world.regions.japan world.myths.japanese*0.8" },
  { key: "multiplayer", label: "Several players", means: "With or against other people.", of: "together.with together.against" },
  { key: "short_sessions", label: "A few minutes are enough", means: "One sitting naturally takes under 15 minutes.", of: "shape.sitting.under_5 shape.sitting.m5_15" },
  { key: "short_game", label: "Over in an evening or two", means: "Finished in under five hours.", of: "shape.length.under_2h shape.length.h2_5" },
  { key: "weekend_game", label: "Over in a weekend", means: "Finished in under ten hours.", of: "shape.length.under_2h shape.length.h2_5 shape.length.h5_10" },
  { key: "long_game", label: "Lasts for weeks", means: "Takes more than 40 hours to finish.", of: "shape.length.h40_80 shape.length.over_80h" },
  { key: "animals_hurt", label: "Animals get hurt", means: "An animal suffers or dies.", of: "warnings.contains.animal_harm warnings.contains.animal_death" },
  { key: "self_harm", label: "Suicide or self-harm", means: "Suicide or self-harm is shown or told.", of: "warnings.contains.suicide warnings.contains.self_harm" },
  { key: "paid_luck", label: "Random boxes and pay to win", means: "Money buys luck or an advantage.", of: "asks.payments.loot_boxes asks.payments.gacha asks.payments.pay_to_win asks.payments.card_packs*0.8 asks.money_pressure" },
];

export interface BlendPart {
  address: string;
  factor: number;
}

export function partsOf(blend: Blend): BlendPart[] {
  return blend.of.split(" ").map((part) => {
    const [address, factor] = part.split("*");
    return { address: address!, factor: factor === undefined ? 1 : Number(factor) };
  });
}
