import type { Migrations } from '@datasworn-community/core'

type IdMap = Migrations.ReplacementMapData

/**
 * Combines a package's ID maps, given oldest first, into one map from every
 * old ID to its current ID.
 *
 * Maps are chained: when one map renames `a` to `b` and a later map renames
 * `b` to `c`, the result maps both `a` and `b` to `c`. An ID mapped to `null`
 * was removed and stays `null`. When a later map has an ID that an earlier
 * map also has as a key, the later map's entry is used.
 */
export function combineIdMaps(maps: readonly IdMap[]): IdMap {
	const combined = new Map<string, string | null>()

	for (const map of maps) {
		for (const [oldId, currentId] of combined)
			if (currentId != null && Object.hasOwn(map, currentId))
				combined.set(oldId, map[currentId])

		for (const [oldId, currentId] of Object.entries(map))
			combined.set(oldId, currentId)
	}

	return Object.fromEntries(combined)
}
