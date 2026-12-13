import counts from "./instanceCounts.json";
import { greekStrongFamily } from "./greekBesorah";

export type InstanceCounts = { total: number; tanakh: number; besorah: number };

const index: Record<string, InstanceCounts> = counts;

export function getInstanceCounts(strong?: string | null): InstanceCounts | undefined {
	const key = strong?.trim().toUpperCase();
	if (!key || !/^[HDG]\d+[A-Z]?$/.test(key)) return undefined;
	return index[key] ?? (key.startsWith("G") ? index[greekStrongFamily(key)] : undefined)
		?? { total: 0, tanakh: 0, besorah: 0 };
}
