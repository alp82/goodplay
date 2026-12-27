/**
 * One thing for everybody in this process, by its name. The English and the
 * German site are two builds beside each other in one server, so whatever only
 * a module holds would be there twice: a limit would let twice as much through,
 * and the fingerprints would take twice the memory.
 */
export function inCommon<Thing>(name: string, make: () => Thing): Thing {
  const things = ((globalThis as { goodplayInCommon?: Map<string, unknown> }).goodplayInCommon ??= new Map());
  if (!things.has(name)) things.set(name, make());
  return things.get(name) as Thing;
}
