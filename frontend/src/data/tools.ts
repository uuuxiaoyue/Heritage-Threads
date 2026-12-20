export function filterBy<T>(items: readonly T[], predicates: ((item: T) => boolean)[]) {
  return items.filter(item => predicates.every(predicate => predicate(item)));
}
export function groupBy<T>(items: readonly T[], key: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(item);
  }
  return groups;
}
/** Count each value once per object, including repeated input IDs. */
export function countValues<T>(items: readonly T[], id: (item: T) => string, values: (item: T) => string[]) {
  const members = new Map<string, Set<string>>();
  for (const item of items) for (const value of values(item)) {
    if (!members.has(value)) members.set(value, new Set());
    members.get(value)!.add(id(item));
  }
  return new Map([...members].map(([value, ids]) => [value, ids.size]));
}
export type Interval = { start: number; end: number };
/** Inclusive intervals, in the caller's chosen consistent year convention. */
export function overlaps(a: Interval | null, b: Interval | null) {
  return !!a && !!b && a.start <= a.end && b.start <= b.end && a.start <= b.end && b.start <= a.end;
}
export function splitRaw(value: string | null | undefined): string[] {
  if (!value) return [];
  let s = value, old = "";
  while (old !== s) { old = s; s = s.replace(/\([^()]*\)|（[^（）]*）/g, ""); }
  return [...new Set(s.split(/[;,；，]/).map(t => t.split(/[=＝]/)[0].trim()).filter(t => t && t !== "——"))];
}
