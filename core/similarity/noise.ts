/**
 * IGDB's keywords also record where a game was sold, which prizes it won and
 * which controllers it knows. Two games that share such a keyword have nothing
 * in common when played. The list comes from IGDB's most used keywords.
 */
const NOISE = [
  // Shops, services and consoles
  /\b(steam|xbox|playstation|psone|ps[1-5]|psp|ps vita|nintendo|wii|wiiware|dsi|dsiware|gamecube|game boy|satellaview|kinect)\b/,
  /\b(eshop|gog|gog\.com|ea app|humble|netflix|twitch|onlive|gamersgate|epic games|game ?pass|play pass|virtual console)\b/,
  /\b(media type|player's choice|previously on|available on|digital distribution|games on demand|greatest hits|retail|windows store|retroachievements)\b/,
  // Fairs, prizes and jams
  /\b(e3|pax|gamescom|gdc|igf|expo|tokyo game show|electronics show|next ?fest|showcase|awards?|nominee|\w*jam)\b/,
  // How it is sold, made and paid for
  /\b(downloadable content|dlc|_dlc|demo|freeware|free[- ]to[- ]play|in-app purchases|microtransactions?|loot boxes|season pass|subscription)\b/,
  /\b(crowd ?funded|crowdfunding|kickstarter|indiegogo|patreon|early access|public testing|ai-generated|indie developer|solo developer)\b/,
  /\b(developed by one person|platform exclusive|exclusive|japan only|unofficial|unlicensed|licensed|bootleg|bundled?|pre-?order)\b/,
  // What kind of release it is, and what it is called
  /\b(sequel|prequel|trilogy|reboot|remake|remaster(ed)?|port|compilation|version|edition|(un|re-)?released?|cancel(l)?ed|titles?|tie-in)\b/,
  /\b(translation|translations|banned|censor(ed|ship)?|nsfw_\w+|box art|cartridges?|compact disc|laserdisc|cd-rom|budget)\b/,
  // Technology, controls and settings
  /\b(support|compatib(le|ility)|controllers?|dualshock|dualsense|touch controls|only option|remote play|cloud (gaming|saves)|cross-(save|play))\b/,
  /\b(4k|hd|\d+ fps|high definition|bink|motion blur|ray tracing|ragdoll|day one patch|digital rights|drm|multi-monitor)\b/,
  /\b(achievements?|troph(y|ies)|leaderboards?|accessibility|adjustable text|color alternatives|camera comfort|custom volume|timed input)\b/,
  /\b(subtitles?|subtitled|voice acting|voiced|(stereo|surround) sound|dolby|soundtrack|commentary|language selection|wilhelm scream)\b/,
  /\b(save anytime|save points?|auto-saving|quickloading|battery save|password save|checkpoints|single-player only|minimal hardware)\b/,
];

export function saysNothingAboutPlay(keyword: string): boolean {
  const name = keyword.toLowerCase();
  return NOISE.some((pattern) => pattern.test(name));
}
