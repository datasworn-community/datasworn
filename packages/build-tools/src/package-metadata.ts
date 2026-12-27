import type {
	Datasworn,
	PackageMetadata,
	PackageMetadataWorld
} from '@datasworn-community/core'

// In the order they are written to `metadata.json`.
const copiedFields = [
	'_id',
	'type',
	'ruleset',
	'datasworn_version',
	'title',
	'short_title',
	'authors',
	'license',
	'url',
	'date',
	'expansion_dependencies'
] as const

/**
 * The contents of a content package's `metadata.json`: the fields an app
 * needs to list the package, without loading the package's JSON.
 *
 * Values are copied from the built package. A field the package lacks is left
 * out, and so is `worlds` when the package has none.
 */
export function packageMetadata(data: Datasworn.RulesPackage): PackageMetadata {
	const source: Record<string, unknown> = { ...data }
	const metadata: Record<string, unknown> = {}

	for (const field of copiedFields)
		if (source[field] !== undefined) metadata[field] = source[field]

	const worlds = Object.entries(data.worlds ?? {}).map(
		([key, world]) =>
			[key, { _id: world._id, name: world.name }] satisfies [
				string,
				PackageMetadataWorld
			]
	)
	if (worlds.length > 0) metadata.worlds = Object.fromEntries(worlds)

	return metadata as unknown as PackageMetadata
}
