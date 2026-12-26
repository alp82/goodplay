/**
 * Whose scores we take: magazines and sites that wrote a review themselves.
 *
 * These are the short names of Wikipedia's table of reviews, from
 * https://en.wikipedia.org/wiki/Module:Video_game_reviews/data on 23 December
 * 2026. A code that isn't here isn't shown by Wikipedia either.
 */
export const MAGAZINES: ReadonlyMap<string, string> = new Map(Object.entries({
  "1UP": "1Up.com", "4P": "4Players", ACE: "ACE", AdvGamers: "Adventure Gamers", Allgame: "AllGame",
  ASM: "Aktueller Software Markt", AmAction: "Amiga Action", AmComputing: "Amiga Computing", AmForce: "Amiga Force",
  AmFormat: "Amiga Format", AmPower: "Amiga Power", AmUI: "Amiga User International", AAction: "Amstrad Action",
  Amtix: "Amtix", AppSpy: "AppSpy", AVC: "The A.V. Club", BMD: "Beep! MegaDrive", CNG: "CNET Gamecenter",
  CU: "Commodore User", CGR: "Computer Game Review", CGM: "Computer Games Magazine", CGSP: "Computer Games Strategy Plus",
  CGW: "Computer Gaming World", CP: "Consoles +", CRASH: "Crash", CVG: "Computer and Video Games", Destruct: "Destructoid",
  DT: "Digital Trends", Dragon: "Dragon", EZA: "Easy Allies", Edge: "Edge", EGM: "Electronic Gaming Monthly",
  EPD: "EP Daily", EuroG: "Eurogamer", Fam: "Famitsu", G4: "G4", GI: "Game Informer", GP: "Game Players", GD: "GameDaily",
  GameFan: "GameFan", Gamekult: "Gamekult", GamePro: "GamePro", GameRev: "GameRevolution", GMaster: "GamesMaster",
  GSpot: "GameSpot", GSpy: "GameSpy", GRadar: "GamesRadar+", GStar: "GameStar", GTM: "GamesTM", GX: "Games-X",
  GT: "GameTrailers", Gamezebo: "Gamezebo", GameZone: "GameZone", GPCE: "Gekkan PC Engine", Gen4: "Génération 4",
  GB: "Giant Bomb", HCG: "Hardcore Gamer", HC: "HobbyConsolas", Hyper: "Hyper", IGN: "IGN", IW: "Impress Watch",
  JXV: "Jeuxvideo.com", JP: "Joypad", JS: "Joystick", Joystiq: "Joystiq", KS: "Kill Screen", MG: "M! Games", ML: "MacLife",
  MW: "Macworld", MPCE: "Marukatsu PC Engine", MaxPC: "Maximum PC", MM: "Mean Machines", MMS: "Mean Machines Sega",
  MF: "Mega Fun", MS: "MeriStation", MIC: "Micromanía", N64: "N64 Magazine", NGen: "Next Generation", NG: "NGamer",
  NGC: "NGC Magazine", NLife: "Nintendo Life", NP: "Nintendo Power", NWR: "Nintendo World Report", NME: "NME",
  ONM: "Official Nintendo Magazine", OPMAU: "PlayStation Official Magazine – Australia",
  OPMUK: "PlayStation Official Magazine – UK", OPM: "Official U.S. PlayStation Magazine",
  OXMUK: "Official Xbox Magazine (UK)", OXM: "Official Xbox Magazine (US)", PALGN: "PALGN", PCA: "PC Accelerator",
  PCEF: "PC Engine Fan", PCF: "PC Format", PCGUK: "PC Gamer (UK)", PCGUS: "PC Gamer (US)", PCG: "PC Games (DE)",
  GPPCG: "PC Games (US)", PCPP: "PC PowerPlay", PCZone: "PC Zone", PCGN: "PCGamesN", PCM: "PCMag", Play: "Play",
  PG: "Pocket Gamer", Poly: "Polygon", PO: "Player One", PSM: "PlayStation: The Official Magazine", PSM3: "PSM3",
  PSQ: "Push Square", Raze: "Raze", Retro: "Retro Gamer", RPG: "RPGamer", RPGFan: "RPGFan", SN: "Shacknews",
  SUser: "Sinclair User", STAction: "ST Action", STFormat: "ST Format", STRev: "ST Review", SJ: "Superjuegos",
  SGP: "Super Game Power", SP: "Super Play", TX: "TeamXbox", TR: "TechRadar", TELE: "The Telegraph",
  TGM: "The Games Machine (UK)", TGMIt: "The Games Machine (Italy)", TG: "The Guardian", T1: "The One", TILT: "Tilt",
  TOT: "Total!", TA: "TouchArcade", TRev: "Trusted Reviews", USG: "USgamer", VB: "VentureBeat",
  VGC: "Video Games Chronicle", VG247: "VG247", VGS: "Video Games (DE)", VG: "VideoGamer.com",
  VGCE: "VideoGames & Computer Entertainment", XPlay: "X-Play", YSinclair: "Your Sinclair", Zero: "Zero", Z64: "Zzap!64",
}));

/** The magazines whose scores we ask Wikidata for, by their item there. No other reviewer is in the question. */
export const MAGAZINE_ITEMS: ReadonlyMap<string, string> = new Map(Object.entries({
  Q3100340: "Génération 4", Q2936149: "Canard PC", Q2366665: "Gameblog", Q281055: "Jeuxvideo.com", Q45836: "GameSpot",
  Q281042: "Gamekult", Q207708: "IGN", Q21563301: "Nintendo Life", Q591573: "Famitsu", Q793975: "Edge", Q459734: "GameStar",
  Q4037983: "Electronic Games",
}));

/**
 * Those who collect other people's reviews. The terms of OpenCritic and
 * Metacritic forbid us their numbers, also when someone else passes them on,
 * GameRankings became part of Metacritic, and nobody has allowed us the others.
 */
const COLLECTORS = /(?:open|meta)critic|gamerankings|criticdb|kritikanstvo|pocketmeta|glitchwave|moby(?:games|rank|score)|rottentomatoes/i;

/** Whether a name, a text or an address leads to someone who only collects reviews. */
export function isFromCollector(text: string): boolean {
  if (COLLECTORS.test(text)) return true;
  const decoded = text
    .replace(/&#(x[\da-f]+|\d+);/gi, (_, code: string) => {
      const point = Number(code.replace(/^x/i, "0x"));
      return point <= 0x10ffff ? String.fromCodePoint(point) : "";
    })
    .replace(/%([\da-f]{2})/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&\w+;/g, "");
  return COLLECTORS.test(decoded.normalize("NFKC").replace(/[^a-z]/gi, ""));
}
