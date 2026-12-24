/**
 * The words that give a story away: whoever sees a cover above one of them knows how its game ends, or what it hides. The words themselves are harmless.
 * What the back of a box tells isn't here (a time loop, no memory, a haunted house), nor what is mostly where a story begins.
 */
const SPOILERS = new Set([
  // Everything about how it ends.
  "story.ending.happy", "story.ending.sad", "story.ending.bittersweet", "story.ending.open", "story.ending.cliffhanger", "story.ending.shock", "story.ending.secret_ending", "story.ending.several", "story.kind_of_story.tragedy",
  // Who somebody really is, and who does what to whom.
  "story.motifs.betrayal", "story.motifs.you_are_the_villain", "story.motifs.hidden_mastermind", "story.motifs.switching_sides", "story.motifs.heroic_sacrifice", "story.motifs.fallen_hero", "story.motifs.dying_hero", "story.motifs.other_self", "story.motifs.double", "story.motifs.clones",
  // What isn't what it seems.
  "story.twists", "story.unreliable", "story.turns_into_something_else", "story.motifs.dream_or_simulation", "story.motifs.trapped_in_a_game", "story.motifs.resurrection", "story.motifs.reborn", "story.motifs.possession", "story.motifs.body_swap", "story.motifs.changing_past",
]);
export const isSpoiler = (address: string): boolean => SPOILERS.has(address);
