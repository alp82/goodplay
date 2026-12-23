/**
 * The awards that we show, by their items on Wikidata. Wikidata has joke awards
 * too, and ones for games that weren't finished, so nothing else gets in. The
 * first of each giver is the one for the whole game.
 */
export const AWARDS: Record<string, Record<string, string>> = {
  "The Game Awards": {
    Q78762377: "Game of the Year", Q104117224: "Best Art Direction", Q104117232: "Best Indie Game", Q104117222: "Best Direction",
    Q50808923: "Best Mobile or Handheld Game", Q104117238: "Best Action Game", Q104117241: "Best Action Adventure Game",
    Q104117248: "Best Multiplayer Game", Q104117223: "Best Narrative", Q104117247: "Best Sports or Racing Game",
    Q50808928: "Best Family Game", Q104117243: "Best Role-Playing Game", Q104117244: "Best Fighting Game",
    Q104117245: "Best Strategy or Simulation Game", Q104117249: "Best Debut Game", Q104117235: "Best VR Game",
    Q104117231: "Best Ongoing Game", Q104117229: "Games for Impact", Q104117225: "Best Music", Q104117226: "Best Audio Design",
    Q104117256: "Player's Voice", Q56043889: "Best Remaster", Q104117227: "Best Performance", Q104117237: "Innovation in Accessibility",
  },
  "BAFTA Games Awards": {
    Q16969671: "Best Game", Q19650349: "Game Design", Q19650442: "Multiplayer Game", Q116922536: "Family Game", Q19650347: "Debut Game",
    Q30594677: "British Game", Q132559257: "Sports Game", Q62756963: "Narrative", Q116922481: "Evolving Game", Q135221665: "Story",
    Q132559275: "Strategy Game", Q132546394: "Action Game", Q135318612: "Mobile and Handheld Game", Q133190943: "Action and Adventure Game",
    Q50808914: "Mobile Game", Q133191134: "Casual Game", Q133088488: "Handheld Game", Q132557038: "Racing Game",
    Q132551627: "GameCube Game", Q132556366: "PC Game", Q136351489: "Persistent Game", Q135092297: "Story and Character",
    Q135092313: "Strategy and Simulation Game", Q132559387: "Xbox Game", Q132547250: "Adventure Game", Q132550968: "Game Boy Advance Game",
    Q133097731: "PlayStation 2 Game", Q134543272: "Simulation Game", Q135231809: "Social Network Game", Q117101316: "Audio",
    Q116948016: "Music", Q62757821: "Artistic Achievement", Q111328727: "New Intellectual Property", Q116980731: "Animation",
    Q62761029: "Game Beyond Entertainment", Q134527866: "Game Innovation", Q133264882: "Gameplay", Q133191171: "Character",
    Q134543321: "Soundtrack", Q30634724: "Technical Achievement", Q111945885: "Performer in a Leading Role",
    Q111945911: "Performer in a Supporting Role", Q19650475: "Performer", Q134533094: "Screenplay", Q135232118: "Technical Innovation",
    Q135224707: "Use of Online",
  },
  "D.I.C.E. Awards": {
    Q56033669: "Game of the Year", Q110554673: "Art Direction", Q110556328: "Game Design", Q96255662: "Game Direction",
    Q110554935: "Role-Playing Game of the Year", Q110554860: "Adventure Game of the Year",
    Q110554968: "Strategy or Simulation Game of the Year", Q111317671: "Computer Adventure Game of the Year",
    Q111317670: "Console Adventure Game of the Year", Q110556221: "VR Game of the Year", Q111313728: "Strategy Game of the Year",
    Q50808956: "Mobile Game of the Year", Q111313730: "Simulation Game of the Year", Q110554842: "Action Game of the Year",
    Q96255601: "Family Game of the Year", Q110554900: "Fighting Game of the Year", Q96255510: "Independent Game",
    Q110554920: "Racing Game of the Year", Q110554949: "Sports Game of the Year", Q110554799: "Story",
    Q110556300: "Online Game of the Year", Q141545476: "Computer Game of the Year", Q110553669: "Animation", Q110554788: "Audio Design",
    Q110554703: "Character", Q110554771: "Music", Q110554820: "Technical Achievement", Q110554976: "VR Technical Achievement",
  },
  "Game Developers Choice Awards": {
    Q24956138: "Game of the Year", Q60586736: "Best Design", Q50808884: "Best Mobile or Handheld Game", Q60586760: "Best Narrative",
    Q60586716: "Audience Award", Q60586733: "Best Debut", Q60586729: "Best Audio", Q60586763: "Best Technology",
    Q48977340: "Best Visual Art", Q60586740: "Innovation", Q110533026: "Social Impact",
  },
  "Golden Joystick Awards": {
    Q29915107: "Ultimate Game of the Year", Q96255019: "Best Indie Game", Q97362369: "PC Game of the Year", Q102304013: "Best Storytelling",
    Q109687485: "Best Multiplayer Game", Q136514374: "Best Early Access Game", Q102304071: "PlayStation Game of the Year",
    Q136489842: "Best Self-Published Indie Game", Q131309433: "Console Game of the Year", Q109687492: "Nintendo Game of the Year",
    Q109687493: "Xbox Game of the Year", Q50808945: "Handheld or Mobile Game of the Year", Q102304098: "Best Visual Design",
    Q102304047: "Best Audio", Q109687496: "Breakthrough Award", Q109687498: "Critics' Choice Award", Q136489806: "Best Soundtrack",
    Q136817537: "Still Playing Award, Mobile", Q136892252: "Streamers' Choice", Q109687495: "Still Playing Award",
    Q136817566: "Best Remake or Remaster", Q142126013: "Developers' Choice", Q50808942: "Innovation of the Year",
    Q136817976: "Best Lead Performer", Q136817990: "Best Supporting Performer", Q109687489: "Best Performer",
  },
  "Independent Games Festival": {
    Q16218137: "Grand Prize", Q79791383: "Excellence in Design", Q96313100: "Excellence in Narrative", Q110536091: "Best Student Game",
    Q74374539: "Audience Award", Q60662069: "Nuovo Award", Q110535994: "Excellence in Audio", Q110536025: "Excellence in Visual Art",
    Q138660750: "Technical Excellence",
  },
  "Japan Game Awards": {
    Q106155029: "Grand Prize", Q106152511: "Award for Excellence", Q108558616: "Game Designers Grand Prize",
    Q106155563: "Global Award, Japanese Game", Q106155648: "Global Award, Overseas Game", Q106154739: "Minister of Economy's Award",
    Q106155302: "Best Sales Award", Q136533038: "Breakthrough Award",
  },
  "German Computer Game Awards": {
    Q63098585: "Best German Game", Q141545438: "Best International Game", Q111313599: "Best International Multiplayer Game",
    Q141545436: "Best Mobile Game", Q141545433: "Best Youth Game", Q141545435: "Best Browser Game", Q141545434: "Best Children's Game",
    Q141545437: "Best Serious Game", Q141545445: "Best Expert Game", Q141545440: "Audience Award",
    Q141545439: "Best International Game World", Q111363120: "Best Debut", Q141545444: "Best Game World and Aesthetics",
    Q141545443: "Best Innovation and Technology", Q141545446: "Jury's Prize",
  },
  "Pégases": {
    Q84950390: "Best Video Game", Q84950412: "Best Game Design", Q84950392: "Best Indie Video Game", Q84950421: "Best International Game",
    Q84950396: "Best First Video Game", Q84950418: "Best Ongoing Game", Q84950423: "Best International Indie Game",
    Q84950411: "Best Narrative Design", Q84950424: "Best International Mobile Game", Q84950394: "Best Mobile Game",
    Q84950398: "Best Student Video Game", Q84950407: "Best Artistic Design", Q84950404: "Best Game with a Message",
    Q84950410: "Best Sound Design", Q111234552: "Audience Award", Q84950414: "Best Game Setting", Q84950416: "Best Character",
    Q110878472: "Best Accessibility",
  },
  "Steam Awards": {
    Q110582780: "Game of the Year", Q110582802: "VR Game of the Year", Q110583757: "Outstanding Story-Rich Game",
    Q110582982: "Better with Friends", Q105275320: "Labor of Love", Q110583143: "Best Game You Suck At",
    Q110583132: "Most Innovative Gameplay", Q110583028: "Outstanding Visual Style", Q110583769: "Sit Back and Relax",
    Q110583159: "Best Soundtrack", Q123985022: "Best Game on Steam Deck",
  },
  "App Store Awards": {
    Q103384530: "iPad Game of the Year", Q103383458: "iPhone Game of the Year", Q103384992: "Mac Game of the Year",
    Q103387296: "Apple Arcade Game of the Year", Q103385441: "Apple TV Game of the Year", Q103422592: "Apple Watch Game of the Year",
  },
};
