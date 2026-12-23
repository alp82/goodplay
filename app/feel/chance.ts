/** A number between 0 and 1 that is always the same for the same words, so that a shared link shows everybody the same. */
export function chance(...words: (string | number)[]): number {
  let hash = 2_166_136_261;
  const text = words.join("|");
  for (let at = 0; at < text.length; at += 1) hash = Math.imul(hash ^ text.charCodeAt(at), 16_777_619);
  hash = Math.imul(hash ^ (hash >>> 15), 2_246_822_507);
  return ((hash ^ (hash >>> 13)) >>> 0) / 4_294_967_296;
}
