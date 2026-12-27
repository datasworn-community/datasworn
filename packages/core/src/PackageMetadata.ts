import type * as Datasworn from './Datasworn.js'

/** A world as listed in a content package's `metadata.json`. */
export type PackageMetadataWorld = Pick<Datasworn.World, '_id' | 'name'>

type MetadataFields =
	| '_id'
	| 'type'
	| 'datasworn_version'
	| 'title'
	| 'short_title'
	| 'authors'
	| 'license'
	| 'url'
	| 'date'
	| 'expansion_dependencies'

interface PackageMetadataWorlds {
	/** The package's worlds, by key. Left out when the package has none. */
	worlds?: Record<string, PackageMetadataWorld>
}

/** The `metadata.json` of a ruleset's content package. */
export type RulesetMetadata = Pick<Datasworn.Ruleset, MetadataFields> &
	PackageMetadataWorlds

/** The `metadata.json` of an expansion's content package. */
export type ExpansionMetadata = Pick<
	Datasworn.Expansion,
	MetadataFields | 'ruleset'
> &
	PackageMetadataWorlds

/**
 * The contents of a content package's `metadata.json`: the fields an app
 * needs to list the package, copied from the package's JSON.
 */
export type PackageMetadata = RulesetMetadata | ExpansionMetadata
