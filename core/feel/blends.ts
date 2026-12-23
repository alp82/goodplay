/**
 * One word that people use for what the list has in several places. Somebody
 * who wants a ship doesn't care whether it is the place, the vehicle or the
 * subject. A blend has as much of it as the strongest of its parts. A part with
 * a factor counts less: a game with boats in it is not a game about ships.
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
  { key: "ships", label: "Ships and the sea", means: "On a ship, with one, or about them.", of: "move.sailing world.places.ship world.places.open_sea theme.subjects.ships kind.names.naval_combat make.in_charge_of.crew_ship lead.role.captain*0.7 move.vehicles.boats*0.5" },
  { key: "underwater", label: "Under water", means: "Diving, or a world below the surface.", of: "move.diving world.places.underwater move.vehicles.submarines theme.subjects.sea*0.7" },
  { key: "trains", label: "Trains", means: "On a train, driving one, or building the line.", of: "world.places.train move.vehicles.trains theme.subjects.trains world.places.train_station*0.7" },
  { key: "cars", label: "Cars", means: "Driving, racing or tuning cars.", of: "move.driving move.racing move.vehicles.race_cars theme.subjects.cars move.vehicles.cars*0.6" },
  { key: "motorcycles", label: "Motorcycles", means: "Riding motorcycles, or races with them.", of: "play.sports.motorcycling kind.names.bike_racer move.vehicles.motorcycles*0.7" },
  { key: "aircraft", label: "Planes and helicopters", means: "Flying a plane or a helicopter.", of: "kind.names.flight_sim theme.subjects.aviation move.vehicles.planes*0.8 move.vehicles.helicopters*0.6" },
  { key: "space", label: "Space", means: "Among the stars: ships, stations and other planets.", of: "world.space world.places.spaceship world.places.space_station world.places.open_space kind.names.space_sim kind.names.space_combat theme.subjects.space_travel" },
  { key: "horses", label: "Horses", means: "Riding horses or caring for them.", of: "move.vehicles.horses*0.8 world.beings.horses people.companion_kinds.horse play.sports.horse_racing" },
  { key: "dogs", label: "Dogs", means: "A dog at your side, or you are one.", of: "lead.who.dog people.companion_kinds.dog world.beings.dogs*0.7" },
  { key: "cats", label: "Cats", means: "A cat at your side, or you are one.", of: "lead.who.cat people.companion_kinds.cat world.beings.cats*0.7" },
  { key: "animals", label: "Animals", means: "Animals matter, as heroes, as friends or as a task.", of: "lead.who.animal theme.subjects.animals theme.subjects.pets world.beings.farm_animals world.beings.wild_animals world.beings.talking_animals*0.8 people.companion_kinds.other_animal lead.who.cat lead.who.dog make.in_charge_of.park_zoo*0.5" },
  { key: "dinosaurs", label: "Dinosaurs", means: "Dinosaurs in any role.", of: "world.beings.dinosaurs theme.subjects.dinosaurs lead.who.dinosaur" },
  { key: "dragons", label: "Dragons", means: "Dragons in any role.", of: "world.beings.dragons lead.who.dragon move.vehicles.flying_creatures*0.7" },
  { key: "insects", label: "Insects", means: "Insects in any role.", of: "world.beings.insects lead.who.insect" },
  { key: "spiders", label: "Spiders", means: "Spiders can be seen.", of: "warnings.phobias.spiders world.beings.spiders" },
  { key: "zombies", label: "Zombies", means: "Zombies in any role.", of: "world.beings.zombies story.kind_of_story.zombie_story lead.who.zombie" },
  { key: "vampires", label: "Vampires", means: "Vampires in any role.", of: "world.beings.vampires lead.who.vampire" },
  { key: "ghosts", label: "Ghosts", means: "Ghosts in any role.", of: "world.beings.ghosts lead.who.ghost_or_dead story.kind_of_story.ghost_story lead.role.ghost_hunter people.companion_kinds.spirit*0.7" },
  { key: "robots", label: "Robots", means: "Robots and thinking machines in any role.", of: "world.robots world.beings.robots*0.8 lead.who.robot theme.subjects.robots_ai people.companion_kinds.robot*0.7 move.vehicles.mechs*0.8" },
  { key: "aliens", label: "Aliens", means: "Life from other planets in any role.", of: "world.beings.aliens lead.who.alien story.kind_of_story.alien_story story.motifs.alien_invasion story.motifs.first_contact" },
  { key: "pirates", label: "Pirates", means: "Pirates in any role.", of: "theme.subjects.pirates lead.role.pirate story.kind_of_story.swashbuckler*0.6" },
  { key: "ninjas_samurai", label: "Ninjas and samurai", means: "Ninjas and samurai in any role.", of: "theme.subjects.ninjas_samurai lead.role.samurai_ninja" },
  { key: "knights", label: "Knights and castles", means: "The Middle Ages, real or imagined.", of: "world.medieval theme.subjects.knights lead.role.knight world.places.castle*0.7 world.periods.middle_ages*0.8" },
  { key: "vikings", label: "Vikings", means: "Vikings and the myths of the north.", of: "theme.subjects.vikings lead.role.viking world.myths.norse*0.8" },
  { key: "wild_west", label: "Wild West", means: "Cowboys, dust and revolvers.", of: "world.periods.wild_west theme.subjects.wild_west lead.role.cowboy story.kind_of_story.western" },
  { key: "magic", label: "Magic and wizards", means: "A world with magic, or spells to cast.", of: "world.magic fight.weapons.magic*0.7 lead.role.wizard world.beings.wizards*0.7 world.beings.witches*0.7" },
  { key: "superheroes", label: "Superheroes", means: "Superheroes and their powers.", of: "lead.role.superhero story.kind_of_story.superhero" },
  { key: "spies", label: "Spies", means: "Spies and secret missions.", of: "theme.subjects.spies lead.role.spy story.kind_of_story.spy" },
  { key: "detective", label: "Detective stories", means: "A case to solve, or a detective to follow.", of: "think.deduction lead.role.detective kind.names.detective_game story.kind_of_story.detective story.kind_of_story.whodunit story.motifs.murder_mystery" },
  { key: "heists", label: "Heists", means: "Planning a theft and getting away with it.", of: "story.drives.heist story.kind_of_story.heist lead.role.thief*0.8" },
  { key: "hacking", label: "Hacking", means: "Breaking into computers.", of: "play.power.hacking lead.role.hacker" },
  { key: "school", label: "School", means: "At a school, or about being a pupil.", of: "world.places.school world.places.university*0.8 theme.subjects.school_life story.kind_of_story.school_story story.motifs.school_life lead.role.student*0.8 make.in_charge_of.school" },
  { key: "prison", label: "Prison", means: "In a prison, or running one.", of: "world.places.prison lead.role.prisoner make.in_charge_of.prison story.motifs.imprisoned*0.7" },
  { key: "hospital", label: "Hospitals and medicine", means: "Doctors, patients and illness.", of: "world.places.hospital theme.subjects.medicine lead.role.doctor make.in_charge_of.hospital" },
  { key: "food", label: "Food and cooking", means: "Cooking, serving or simply lots of food.", of: "make.cooking theme.subjects.cooking theme.subjects.food_sweets lead.role.cook kind.names.cooking_game make.in_charge_of.restaurant world.places.food_land" },
  { key: "fishing", label: "Fishing", means: "Fishing, as the point of the game or beside it.", of: "play.sports.fishing theme.subjects.fishing play.pastimes.fishing*0.7" },
  { key: "music", label: "Making music", means: "Playing, singing or composing.", of: "play.rhythm sound.you_play_it theme.subjects.music_scene lead.role.musician kind.names.music_maker play.pastimes.music_making*0.6" },
  { key: "dancing", label: "Dancing", means: "Dancing, on a mat or on the screen.", of: "play.music_play.steps play.music_play.copy_dancer kind.names.dance_game theme.subjects.dance play.pastimes.dancing*0.6" },
  { key: "singing", label: "Singing", means: "Singing into a microphone.", of: "play.music_play.singing kind.names.singing_game play.pastimes.karaoke*0.6" },
  { key: "chess", label: "Chess", means: "Chess, or something close to it.", of: "play.table_games.chess kind.names.chess_like" },
  { key: "horror", label: "Horror", means: "Meant to frighten you.", of: "feel.fear kind.names.survival_horror kind.names.psychological_horror kind.names.hide_horror kind.names.asymmetric_horror kind.names.horror_co_op feel.unease*0.6" },
  { key: "war", label: "War", means: "Soldiers, battles and what they leave behind.", of: "theme.war world.military*0.8 story.kind_of_story.war_story world.periods.world_war_1*0.8 world.periods.world_war_2*0.8 world.places.battlefield*0.7" },
  { key: "love", label: "Love and romance", means: "Falling in love, or a story about it.", of: "feel.romance people.dating kind.names.dating_sim kind.names.otome story.kind_of_story.love_story story.kind_of_story.romantic_comedy" },
  { key: "queer", label: "Queer stories", means: "Queer characters, love and lives.", of: "lead.who.queer lead.who.trans story.bonds.queer_love theme.sexuality_and_gender*0.8" },
  { key: "mental_health", label: "Mental health", means: "Depression, anxiety and other troubles of the mind.", of: "theme.subjects.mental_health theme.mind*0.8 warnings.contains.mental_illness*0.8" },
  { key: "time_travel", label: "Time travel", means: "Traveling through time, turning it back or living it again.", of: "world.time_bends story.motifs.time_travel story.motifs.time_loop story.kind_of_story.time_travel play.power.rewind_time" },
  { key: "snow", label: "Snow and ice", means: "Winter, or a frozen place.", of: "world.places.snow_ice*0.8 world.season.winter world.regions.arctic" },
  { key: "toys", label: "Toys", means: "Toys come alive, or everything is made of them.", of: "world.beings.toys theme.subjects.toys look.technique.toy_bricks look.figures.puppets_toys" },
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
