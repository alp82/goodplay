import { both } from "../../core/language.ts";

/**
 * What the traits are called in German that have no place on the planet of
 * words. They are only found by typing, and stand among the reasons. In
 * English they are called what the list calls them.
 */
const IN_GROUP: Record<string, Record<string, string>> = both({}, {
  any: {
    self_harm: "Suizid oder Selbstverletzung",
  },
  "fight.flow": {
    random_encounters: "Zufallskämpfe", foes_visible: "Gegner vorher sichtbar", separate_screen: "eigener Kampfbildschirm", grid: "Kämpfe auf Feldern", timed_presses: "Knopfdruck im richtigen Moment",
    fights_by_itself: "kämpft von selbst", auto_aim_fire: "Waffen feuern von selbst", cards: "Kämpfe mit Karten", parry: "Parieren", finishers: "Finishing Moves", slow_motion: "Zeitlupe",
    cover: "in Deckung gehen", aim_at_parts: "Treffer auf Körperteile", environment_use: "Umgebung als Waffe", elements: "Elemente, die reagieren", summons: "beschworene Helfer",
    swap_fighters: "Kämpfer auswechseln", friendly_fire: "eigene Leute treffbar", morale: "Angst und Moral", waves: "Gegnerwellen", stamina: "begrenzte Ausdauer",
    super_moves: "aufladbare Superangriffe", weapons_break: "Waffen nutzen sich ab", types: "jeder Typ schlägt einen anderen", turn_points: "Punkte für jeden Zug",
    foes_announce: "Gegner kündigen sich an", splitting: "Gegner zerfallen in kleinere", set_path: "Gegner auf festem Weg", own_maze: "Bauten lenken die Gegner", line: "eine Linie halten",
    manual_reload: "Nachladen von Hand", noise: "Lärm verrät dich", few_shots: "nur wenige Schüsse zugleich", answer_in_turn: "Handeln im fremden Zug", supply: "Nachschub für Truppen",
    real_guns: "Waffen wie echte", skill_bar: "Ziel und Fähigkeitenleiste", skill_decides: "Figurenwerte entscheiden Treffer", lock_on_many: "viele Ziele anvisieren",
    buy_troops: "Einheiten im Kampf kaufen", energy_refills: "Energie lädt sich im Kampf auf", ring_out: "aus dem Ring werfen", delayed: "Angriffe mit Verzögerung",
    foes_fight: "Gegner bekämpfen sich", hit_chances: "sichtbare Trefferchancen", no_health_bars: "Wunden statt Lebensbalken",
  },
  fight: {
    no_kill: "ohne Töten durchspielbar",
  },
  "move.ways": {
    swimming: "Schwimmen", slow_on_purpose: "langsames, schweres Gehen", wraparound: "links raus, rechts rein",
  },
  "think.puzzle_kinds": {
    jigsaw: "Puzzles", sentence_rules: "Regeln verändern",
  },
  "make.in_charge_of": {
    prison: "eigenes Gefängnis", airport: "eigener Flughafen",
  },
  "make.building_kinds": {
    fits_itself: "Bauteile passen sich an",
  },
  "play.power": {
    time_moves_with_you: "Zeit läuft nur, wenn du läufst", light: "Licht", raising_dead: "Tote erwecken", reading_minds: "Gedanken lesen", music_as_power: "Musik als Kraft", gluing: "Dinge verbinden",
    super_strength: "Superstärke", blood: "Blut", super_speed: "Supertempo", special_sight: "sehen, was andere nicht sehen", copying_powers: "Kräfte der Gegner übernehmen",
    disasters: "Naturkatastrophen",
  },
  "play.sports": {
    climbing: "Klettern", handball: "Handball", badminton: "Badminton", archery: "Bogenschießen", street_racing: "Straßenrennen", yoga: "Yoga und Dehnen",
  },
  "play.table_games": {
    solitaire: "Patience", rummy: "Rommé", trick_taking: "Stichspiele", mahjong: "Mahjong am Tisch", go: "Go", backgammon: "Backgammon", ludo: "Mensch ärgere dich nicht", crossword: "Kreuzworträtsel",
  },
  "play.music_play": {
    notes_on_lanes: "Noten, die auf dich zukommen", call_response: "Gehörtes nachspielen", steps: "Schritte auf Pfeilen", copy_dancer: "einem Tänzer nachtanzen", singing: "Mitsingen",
    to_the_beat: "Bewegen im Takt", free_playing: "freies Musizieren", arranging: "Klänge anordnen", conducting: "Schwingen zur Melodie", own_instrument: "mit echtem Instrument",
  },
  "controls.ways_to_play": {
    mouse_only: "nur mit Maus", one_hand: "mit einer Hand", one_button: "mit einer Taste", touch: "mit Touch", gamepad: "mit Gamepad", keyboard_mouse: "mit Tastatur und Maus",
    keyboard_only: "nur mit Tastatur", motion: "mit Bewegungssteuerung", voice: "mit der Stimme", steering_wheel: "mit Lenkrad", flight_stick: "mit Flugstick",
    plastic_instrument: "mit Plastikinstrument", dance_mat: "mit Tanzmatte", light_gun: "mit Lightgun", camera: "mit Kamera als Controller", second_screen: "mit Handy oder zweitem Bildschirm",
    pen: "mit Stift", arcade_stick: "mit Arcade-Stick", trackball: "mit Trackball oder Drehregler", typing: "mit eigenen Worten", pedal: "mit Fußpedal", upright: "auf hochkantem Bildschirm",
    seated: "im Sitzen, in VR", standing: "im Stehen, in VR", room_scale: "mit Herumlaufen im Raum", walking_outside: "mit Laufen im Freien", handwriting: "mit Handschrift",
  },
  "challenge.difficulty_options": {
    levels: "Schwierigkeitsgrade", story_mode: "sehr leichter Story-Modus", assists: "einzelne Hilfen", adapts: "Schwierigkeit passt sich an", no_fail: "Scheitern unmöglich",
    one_setting: "ein Schwierigkeitsgrad für alle", harder_modes: "schwere Modi für später", skippable: "schwere Stellen überspringbar", hints: "eingebaute Tipps", practice: "Übungsmodus",
    take_back: "Fehler rückgängig machen", catch_up: "Hilfe für Zurückliegende", custom_rules: "eigene Spielregeln", bonus_goals: "Extraziele in jedem Level",
    restrictions: "Nochmal mit Einschränkungen", hard_detours: "schwere Umwege", creative_mode: "freier Modus ohne Grenzen",
  },
  "challenge.failure_costs": {
    nothing: "Scheitern kostet fast nichts", checkpoint: "zurück zum Checkpoint", level_restart: "Level beginnt von vorn", run_over: "ganzer Run vorbei", lost_things: "Verlust von Items oder Geld",
    lost_people: "Figuren sind für immer weg", lost_save: "Spielstand wird gelöscht", lost_rank: "Verlust von Rang oder Punkten", story_goes_on: "Story geht anders weiter",
    wait: "Warten auf die nächste Runde", lives: "begrenzte Leben", respawn: "schnelles Wiederkommen", match_lost: "verlorenes Match", time_lost: "Zeit oder Plätze verlieren",
    streak_breaks: "gerissene Serie", bankrupt: "Pleite", stuck: "unbemerkte Sackgassen", fired: "gefeuert werden", continue_credit: "Weiterspielen mit neuem Credit",
    partner_revives: "ein Partner hilft dir auf", instant_retry: "sofort noch mal", fall_back: "Zurückfallen nach unten", death_scenes: "sehenswerte Tode",
  },
  "shape.time": {
    real_time: "in Echtzeit", pausable_orders: "Pausieren und Befehle geben", turns: "Züge", timed_turns: "Züge auf Zeit", only_when_you_move: "Zeit nur bei Bewegung", day_night: "Tag und Nacht",
    calendar: "Kalender", seasons: "Jahreszeiten", real_clock: "wie die echte Uhr", runs_while_away: "läuft ohne dich weiter", loop: "immer dieselbe Zeit", speed_control: "einstellbares Tempo",
    jumps: "Zeitsprünge", rounds: "Runden oder Halbzeiten", on_the_beat: "im Takt der Musik", by_action: "jede Tat kostet Zeit", ages: "vergehende Zeitalter", level_clock: "Uhr in jedem Level",
    refilled_clock: "nachfüllbare Uhr", limited_moves: "begrenzte Züge oder Versuche", lives_refill: "Leben füllen sich mit der Zeit", one_a_day: "eins pro Tag",
    dangerous_nights: "gefährliche Nächte", timed_answers: "Antworten auf Zeit", growing_threat: "wachsende Gefahr",
  },
  "shape.length": {
    h10_20: "in 10 bis 20 Stunden durch", h20_40: "in 20 bis 40 Stunden durch",
  },
  "shape.saving": {
    anywhere: "überall speichern", checkpoints: "automatische Checkpoints", save_points: "feste Speicherpunkte", end_of_day: "Speichern am Ende des Tages", no_saving: "kein Speichern",
    pause: "jederzeit pausieren", no_pause: "keine Pause möglich", after_match: "Speichern nach jedem Match", online: "ständiges Speichern online", suspend: "Speichern nur zum Unterbrechen",
    passwords: "Codes statt Spielständen", no_going_back: "endgültige Entscheidungen",
  },
  shape: {
    missable: "Verpassbares",
  },
  "shape.again": {
    new_game_plus: "New Game Plus", other_characters: "andere Figuren oder Seiten", high_scores: "Highscores", daily_challenge: "tägliche Herausforderungen", speedruns: "Speedruns",
    achievements: "alles abschließen", new_seeds: "neue Welten oder Runs", online_matches: "Online-Matches", comfort: "einfach wieder dort sein", nothing_new: "einmal reicht",
    unlocks: "mehr zum Freischalten", new_career: "neue Saison oder Karriere", new_strategies: "andere Decks und Builds", with_friends: "Abende mit Freunden", prestige: "Neuanfang mit Dauerbonus",
    second_loop: "schwerere zweite Runde", endgame: "Endgame", whole_story: "ganze Story erst nach mehreren Runden",
  },
  "shape.updates": {
    complete: "fertig erschienen", expansions: "gewachsen durch Erweiterungen", seasons: "Seasons und Events", early_access: "noch im Early Access", servers_closed: "abgeschaltete Server",
    community_kept: "von Fans am Leben gehalten", free_updates: "große Gratis-Updates", yearly: "jedes Jahr eine neue Ausgabe", episodes: "in Episoden erschienen", not_sold: "nicht mehr im Verkauf",
  },
  freedom: {
    create_character: "selbst erstellte Figur", mods: "wichtige Mods", level_editor: "mit Level-Editor",
  },
  "together.group": {
    one: "für 1 Spieler", two: "für 2 Spieler", three_four: "für 3 bis 4 Spieler", five_eight: "für 5 bis 8 Spieler", nine_twenty: "für 9 bis 20 Spieler", more: "für mehr als 20 Spieler",
    hundreds: "für Hunderte in einer Schlacht",
  },
  "together.how": {
    async: "zeitversetzt spielen", traces: "nur Spuren von anderen", watching: "Zuschauer machen mit", voices_in_game: "eure Stimmen im Spiel", one_war: "alle an derselben Geschichte",
    meet_in_person: "Treffen in der echten Welt", same_task: "dasselbe Rätsel für alle", gifts: "kleine Geschenke für Freunde", limited_talk: "eingeschränktes Reden",
    picks_bans: "Figuren wählen und sperren", two_factions: "verfeindete Lager", fixed_dates: "feste Termine", player_empires: "Spieler gründen eigene Reiche", live_events: "Events von Spielern",
    swaps: "Tauschen mit Freunden",
  },
  together: {
    needs_others: "allein kein Spaß",
  },
  "view.camera": {
    switchable: "umschaltbare Kamera", on_rails: "Kamera auf Schienen", lanes: "Bahnen laufen auf dich zu",
  },
  "asks.payments": {
    nothing: "ohne Zusatzkosten", cosmetics: "nur Aussehen zu kaufen", expansions: "große Erweiterungen", many_small_dlcs: "viele kleine DLCs", season_pass: "Battle Pass", loot_boxes: "Zufallskisten",
    gacha: "Gacha", pay_to_win: "Vorteile für Geld", pay_to_skip: "Zeit sparen für Geld", subscription: "Abo", ads: "Werbung", real_money_trade: "Handel um echtes Geld",
    real_gambling: "Wetten um echtes Geld", free_game: "kostenloses Spiel", single_items: "Figuren, Autos oder Songs einzeln", card_packs: "Kartenpackungen",
    special_hardware: "besonderer Controller nötig", play_money: "Spielgeld ohne Auszahlung",
  },
  "asks.language": {
    none: "ohne Worte spielbar", little: "wenig Text", much: "viel Text oder Sprache", wordplay: "lebt von Wortspielen",
  },
  "asks.works_without": {
    internet: "ohne Internet", an_account: "ohne Konto", sound: "ohne Ton", color_vision: "ohne Farben zu unterscheiden", quick_reactions: "ohne schnelle Reaktionen",
    precise_aiming: "ohne genaues Zielen", button_mashing: "ohne Knöpfehämmern", reading: "ohne Lesen", sight: "ohne Sehen", standing_space: "ohne Aufstehen und viel Platz",
  },
  "asks.computer": {
    any: "für fast jeden PC", old_laptop: "für alte Laptops", average: "für normale PCs", strong: "für starke PCs",
  },
  asks: {
    pen_and_paper: "besser mit Stift und Papier",
  },
  good_for: {
    know_nothing: "am besten ahnungslos starten",
  },
  "good_for.ages": {
    age_3_5: "ab 3 bis 5 Jahren", age_6_7: "ab 6 oder 7 Jahren", age_8_9: "ab 8 oder 9 Jahren", age_10_12: "ab 10 bis 12 Jahren", age_13_15: "ab 13 bis 15 Jahren", age_16_17: "ab 16 oder 17 Jahren",
    adults: "für Erwachsene",
  },
  "good_for.teaches": {
    history: "Geschichte lernen", geography: "Geografie lernen", language: "eine Sprache lernen", science: "Wissenschaft lernen", nature: "Natur verstehen", programming: "Programmieren lernen",
    math: "Mathe lernen", music: "Musik lernen", typing: "Zehnfingersystem lernen", economics: "Wirtschaft verstehen", engineering: "Technik verstehen", medicine: "Medizin verstehen",
    sport_rules: "einen Sport lernen", vehicles: "Fahren oder Fliegen lernen", society: "Gesellschaft und Politik verstehen", mental_health: "Psyche verstehen", craft: "ein Handwerk lernen",
    cooking: "Kochen lernen", art_design: "Zeichnen und Gestalten lernen", real_card_board_game: "echtes Karten- oder Brettspiel lernen", exercise: "Training für den Körper",
    philosophy: "Philosophie", brain_training: "Gehirntraining",
  },
  "warnings.contains": {
    suicide: "Suizid", self_harm: "Selbstverletzung", sexual_violence: "sexuelle Gewalt", domestic_abuse: "häusliche Gewalt", child_harm: "Gewalt gegen Kinder", animal_harm: "Gewalt gegen Tiere",
    animal_death: "ein geliebtes Tier stirbt", torture: "Folter", body_horror: "entstellte Körper", cannibalism: "Kannibalismus", mass_murder: "Massaker und Kriegsverbrechen", slavery: "Sklaverei",
    racism: "Rassismus", sexism: "Sexismus", queer_hate: "Hass auf queere Menschen", mental_illness: "psychische Krankheit", dementia: "Demenz", illness_death: "tödliche Krankheit",
    pregnancy_loss: "Verlust eines Babys", parent_death: "Tod eines Elternteils", drug_abuse: "Sucht", kidnapping: "Entführung", cruelty_by_you: "du musst Grausames tun",
    religious_offense: "verspottete Religion", nazis: "Nazi-Symbole", drug_use: "Drogenkonsum", alcohol_smoking: "Alkohol und Rauchen", bullying: "Mobbing", school_violence: "Gewalt an einer Schule",
    stalking: "Stalking", being_eaten: "gefressen werden", prostitution: "Prostitution", possession: "Besessenheit", experiment: "Menschenversuche", captivity: "Gefangenschaft",
    child_death: "Tod eines Kindes", child_sexual_abuse: "Missbrauch von Kindern", incest: "Inzest", eating_disorder: "Essstörungen", disability_hate: "Hass auf Menschen mit Behinderung",
    terrorism: "Terrorismus", drowning: "Ertrinken", eye_harm: "Verletzungen am Auge", unreality: "Zweifel an der Wirklichkeit",
  },
  "warnings.phobias": {
    flashing: "flackerndes Licht",
  },
  "warnings.other_players": {
    toxic: "häufige Beleidigungen", voice_chat: "offener Sprachchat", cheating: "häufiges Cheaten", griefing: "Fremde machen deins kaputt", user_content: "ungeprüfte Inhalte von Spielern",
    text_chat: "offener Textchat", veterans: "Anfänger gegen Profis", empty: "wenige Spieler übrig", strangers_children: "Fremde sprechen Kinder an", harassment: "sexuelle Belästigung",
    emotes_only: "Fremde senden nur Emotes",
  },
  "story.drives": {
    rescue: "Rettung von jemandem", escape: "Flucht", investigation: "Nachforschungen", survival: "Überlebenskampf", war: "Krieg", rebellion: "Rebellion", heist: "Raubzug", hunt: "Jagd",
    competition: "Sieg im Wettbewerb", coming_home: "Heimweg", rise: "Aufstieg aus dem Nichts", love: "Liebe", duty: "Auftrag", discovery: "Entdeckungen",
    exploring_past: "Aufdecken der Vergangenheit", crime_career: "Verbrecherlaufbahn", raising_someone: "Schutz für ein Kind oder Gefährten", grief_work: "Umgang mit einem Verlust",
    power: "Griff nach der Macht", treasure: "Schatz", journey: "lange Reise", defense: "Verteidigung der Heimat", conquest: "Eroberung", cure: "Suche nach einem Heilmittel",
    clear_name: "Beweis der Unschuld", building_up: "Wiederaufbau", self: "Überwindung der eigenen Schwäche",
  },
  "story.told_through": {
    text: "erzählt in Texten", manual: "erzählt außerhalb des Spiels",
  },
  "story.ending": {
    no_ending: "gar kein Ende",
  },
  "story.kind_of_story": {
    cosmic_horror: "kosmischer Horror", parody: "Parodie",
  },
  "lead.who": {
    nonbinary: "weder Mann noch Frau", nobody: "unsichtbare Hauptfigur",
  },
  "theme.subjects": {
    food_sweets: "Essen und Süßes", animals: "Tiere", pets: "Haustiere", dinosaurs: "Dinosaurier", plants_gardens: "Pflanzen und Gärten", sea: "Meer", mountains: "Berge", weather: "Wetter",
    sport: "Sport", cars: "Autos", trains: "Züge", aviation: "Luftfahrt", ships: "Schiffe", space_travel: "Raumfahrt", construction: "Baustellen", farming_life: "Leben auf dem Bauernhof",
    school_life: "Schule", work_life: "Büro und Arbeit", medicine: "Medizin", law: "Recht und Gerichte", police_work: "Polizeiarbeit", journalism: "Journalismus", music_scene: "Bands und Musik",
    dance: "Tanz", film_tv: "Film und Fernsehen", books: "Bücher und Schreiben", painting: "Malerei", fashion: "Mode", games_themselves: "Spiele selbst", internet_culture: "Internet- und Fankultur",
    toys: "Spielzeug", magic_tricks: "Zirkus und Zauberkunst", cooking: "Kochen", fishing: "Angeln", camping: "Camping und Wandern", travel: "Reisen", holidays: "Feste und Feiertage",
    home_life: "Wohnen und Umziehen", childhood: "Kindheit", pregnancy_parenting: "Kinderkriegen", love_life: "Dating", migration: "Weggehen und Grenzen", climate: "Klima und Umwelt",
    economy: "Handel und Wirtschaft", elections: "Wahlen und Regierung", spies: "Spione", pirates: "Piraten", knights: "Ritter", ninjas_samurai: "Ninjas und Samurai", wild_west: "Cowboys",
    vikings: "Wikinger", ancient_world: "alte Völker", martial_arts: "Kampfkunst", weapons_gear: "Waffen und Ausrüstung", robots_ai: "Roboter und KI", math: "Zahlen und Mathe", language: "Sprache",
    folklore: "Volksmärchen", religion: "Religion", occult: "Okkultes", street_culture: "Skaten, Graffiti und Hip-Hop", disability: "Leben mit Behinderung", addiction: "Sucht",
    mental_health: "psychische Gesundheit", gambling_scene: "Casinos und Glücksspiel",
  },
  world: {
    real_place: "ein echter, erkennbarer Ort",
  },
  "world.regions": {
    indigenous: "bei indigenen Völkern",
  },
  "world.beings": {
    farm_animals: "mit Bauernhoftieren", wild_animals: "mit wilden Tieren", frogs_reptiles: "mit Fröschen und Reptilien", fish: "mit Fischen und Meerestieren", angels: "mit Engeln",
    elves_dwarves: "mit Elfen und Zwergen", orcs_goblins: "mit Orks und Goblins", plants: "mit lebenden Pflanzen", kaiju: "mit Riesenmonstern",
    collectible_creatures: "mit erfundenen Haustiermonstern", talking_animals: "mit sprechenden Tieren", living_things: "mit lebendigen Dingen", toys: "mit Spielzeugfiguren",
    furries: "mit menschenähnlichen Tieren", undead: "mit anderen Untoten", monsters: "mit eigenen Monstern", wizards: "mit Zauberern", trolls_ogres: "mit Trollen und Ogern", golems: "mit Golems",
    mythical_beasts: "mit Einhörnern, Greifen und Co.", spirits: "mit Naturgeistern",
  },
  "world.myths": {
    fairy_tales: "Märchen",
  },
  "look.technique": {
    voxel: "aus Voxeln", modern_3d: "in detailreichem 3D", cel_shading: "in 3D wie gezeichnet", flat_2d: "in flachen Formen", prerendered: "in vorgerenderten Bildern",
    pixel_3d: "mit Pixelfiguren in 3D", photo: "aus Fotos", vector_lines: "in leuchtenden Linien", few_colors: "in ein oder zwei Farben", old_console_3d: "in 3D wie in den 1990ern",
    miniature: "als Miniatur", tables_maps: "aus Tabellen und Karten", illustrated_cards: "aus illustrierten Karten", side_3d: "in 3D von der Seite", traced: "vom Film abgezeichnet",
    ascii: "aus Buchstaben", playable_film: "als spielbarer Trickfilm",
  },
  "look.figures": {
    realistic: "realistische Menschen", heroic: "muskulöse Helden", chibi: "große Köpfe, kleine Körper", cartoon: "Cartoonfiguren", anime: "Animefiguren", stick_figures: "Strichmännchen",
    blocky: "klobige Figuren", simple_shapes: "Figuren aus einfachen Formen", faceless: "Figuren ohne Gesicht", puppets_toys: "Puppen oder Spielzeug", pixels: "Figuren aus wenigen Pixeln",
    silhouettes: "Figuren als Schatten", photographed: "echte Schauspieler", portraits: "große Porträts neben Text", none: "kaum Figuren",
  },
  "look.colors": {
    black_white: "Schwarz-Weiß",
  },
  sound: {
    own_music: "mit deiner eigenen Musik",
  },
  "sound.speech": {
    full_voice: "alles vertont", some_lines: "nur zum Teil vertont", made_up_language: "erfundene Sprache", beeps: "Laute statt Worte", narrator: "sprechender Erzähler", announcer: "Ansager",
    units_answer: "antwortende Einheiten", barks: "kurze Rufe im Kampf", singing: "singende Figuren", robot_voice: "Computerstimme", no_speech: "niemand spricht",
  },
  "kind.names": {
    gacha_game: "Gacha-Spiele", erotic: "Erotikspiele", chess_like: "Spiele wie Schach", mahjong_solitaire: "Mahjong oder Patience", artillery_game: "Artilleriespiele", lane_battler: "Lane-Battler",
    top_down_racer: "Rennspiele von oben", bike_racer: "Motorradrennspiele", multi_sport: "Sportspiele mit vielen Sportarten", rhythm_action: "Rhythmus-Action", bubble_shooter: "Bubble-Shooter",
    hide_and_seek: "Versteckspiele", table_mahjong: "Mahjong am Tisch", line_puzzle: "Linienrätsel", paddle_game: "Pong-Spiele", word_guessing: "Wörterraten", location_game: "Spiele für draußen",
    draw_and_guess: "Montagsmaler",
  },
});

export const RARE_NAMES: ReadonlyMap<string, string> = new Map(Object.entries(IN_GROUP).flatMap(([group, names]) => Object.entries(names).map(([name, text]) => [`${group}.${name}`, text] as const)));
