/**
 * What to write when a table's tags go from `before` to `after`. Only the
 * difference: tags another device touched meanwhile stay as it left them.
 */
export function tagChanges(
  before: Iterable<string>,
  after: Iterable<string>,
): { added: string[]; removed: string[] } {
  const was = new Set(before);
  const is = new Set(after);
  return {
    added: Array.from(is).filter((id) => !was.has(id)),
    removed: Array.from(was).filter((id) => !is.has(id)),
  };
}
