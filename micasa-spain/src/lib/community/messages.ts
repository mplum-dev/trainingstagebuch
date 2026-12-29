import type { CommunityData, Message, Ownership, Unit } from "./types";

/** Ein Gespräch gehört zu einer Einheit und einer Person. */
export type Thread = { key: string; unit: Unit; owner_id: string; owner?: Ownership; list: Message[]; unread: number };
export const threadKey = (unit: string, owner: string) => `${unit}:${owner}`;

/** Gespräche, neueste zuerst. Ungelesen ist, was die Gegenseite geschrieben hat. */
export function threads(d: Pick<CommunityData, "messages" | "units" | "ownerships">, asManager: boolean): Thread[] {
  const map = new Map<string, Thread>();
  for (const m of [...d.messages].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const key = threadKey(m.unit_id, m.owner_id);
    let x = map.get(key);
    if (!x) {
      const unit = d.units.find((u) => u.id === m.unit_id);
      if (!unit) continue;
      map.set(key, x = { key, unit, owner_id: m.owner_id, owner: d.ownerships.find((o) => o.unit_id === m.unit_id && o.user_id === m.owner_id), list: [], unread: 0 });
    }
    x.list.push(m);
    if (m.from_manager !== asManager && !m.read_at) x.unread++;
  }
  return [...map.values()].sort((a, b) => b.list.at(-1)!.created_at.localeCompare(a.list.at(-1)!.created_at));
}
export const unread = (d: Pick<CommunityData, "messages">, asManager: boolean) => d.messages.filter((m) => m.from_manager !== asManager && !m.read_at).length;
