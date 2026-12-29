import { type Static, Type } from '@sinclair/typebox'
import { mapValues } from 'lodash-es'
import { rootSchemaName, VERSION } from '../scripts/const.js'
import { SourceInfo } from './common/Metadata.js'
import * as Text from './common/Text.js'
import * as Generic from './Generic.js'
import * as Rules from './Rules.js'
import * as Utils from './Utils.js'
import { Assign } from './utils/FlatIntersect.js'

export const Version = Type.Literal(VERSION, {
	description: 'The version of the Datasworn format used by this data.',
	pattern:
		/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/
			.source
})

const ExpansionIdList = (description: string) =>
	Type.Array(Type.Ref('ExpansionId'), { uniqueItems: true, description })

const requiredExpansionsDescription =
	'Expansions that must be loaded alongside this package. Its content (for example `replaces`, `enhances` or links) targets them, and it does not work as written without them. Each must be an expansion of the same ruleset as this package.'

const optionalExpansionsDescription =
	'Expansions that this package has extra content for. Content that targets them applies only when they are loaded, and matches nothing otherwise. Each must be an expansion of the same ruleset as this package.'

export const ExpansionDependencies = Type.Object(
	{
		required: Type.Optional(ExpansionIdList(requiredExpansionsDescription)),
		optional: Type.Optional(ExpansionIdList(optionalExpansionsDescription))
	},
	{
		$id: 'ExpansionDependencies',
		additionalProperties: false,
		description:
			"Other expansions this expansion's content depends on, beyond its ruleset. When this is omitted, the package declares no dependencies."
	}
)
export type ExpansionDependencies = Static<typeof ExpansionDependencies>

export const RulesetExpansionDependencies = Type.Object(
	{
		optional: Type.Optional(ExpansionIdList(optionalExpansionsDescription))
	},
	{
		$id: 'RulesetExpansionDependencies',
		additionalProperties: false,
		description:
			"Expansions this ruleset has extra content for. A ruleset stands alone, so it can't require an expansion. When this is omitted, the package declares no dependencies."
	}
)
export type RulesetExpansionDependencies = Static<
	typeof RulesetExpansionDependencies
>

const RulesPackageBase = Type.Object({
	_id: Type.Ref('RulesPackageId'),
	type: Type.String(),
	// name: Utils.SourceOptional(Type.Ref(Text.Label)),
	datasworn_version: Version,
	description: Type.Optional(Type.Ref(Text.MarkdownString)),
	short_title: Type.Optional(
		Type.Ref(Text.Label, {
			description:
				"A short display name for this package, for places where `title` is too long, such as a list of packages. It usually drops what the ruleset's name already says.",
			examples: ['Delve', 'Starforged', 'Sundered Isles']
		})
	),
	...mapValues(Type.Required(Type.Omit(SourceInfo, ['page'])).properties, (v) =>
		Utils.setSourceOptional(v)
	),
	oracles: Utils.setSourceOptional(
		Generic.Dictionary(Type.Ref('OracleTablesCollection'), {
			description:
				'A dictionary object containing oracle collections, which may contain oracle tables and/or oracle collections.'
		})
	),
	moves: Utils.setSourceOptional(
		Generic.Dictionary(Type.Ref('MoveCategory'), {
			description:
				'A dictionary object containing move categories, which contain moves.'
		})
	),
	assets: Utils.setSourceOptional(
		Generic.Dictionary(Type.Ref('AssetCollection'), {
			description:
				'A dictionary object containing asset collections, which contain assets.'
		})
	),
	atlas: Type.Optional(
		Generic.Dictionary(Type.Ref('AtlasCollection'), {
			description:
				'A dictionary object containing atlas collections, which contain atlas entries.'
		})
	),
	npcs: Type.Optional(
		Generic.Dictionary(Type.Ref('NpcCollection'), {
			description:
				'A dictionary object containing NPC collections, which contain NPCs.'
		})
	),
	truths: Type.Optional(
		Generic.Dictionary(Type.Ref('Truth'), {
			description: 'A dictionary object of truth categories.'
		})
	),
	worlds: Type.Optional(
		Generic.Dictionary(Type.Ref('World'), {
			description:
				'A dictionary object of named worlds and their associated setting truths.'
		})
	),
	rarities: Type.Optional(
		Generic.Dictionary(Type.Ref('Rarity'), {
			description:
				'A dictionary object containing rarities, like those presented in Ironsworn: Delve.'
		})
	),
	delve_sites: Type.Optional(
		Generic.Dictionary(Type.Ref('DelveSite'), {
			description:
				'A dictionary object of delve sites, like the premade delve sites presented in Ironsworn: Delve'
		})
	),
	site_themes: Type.Optional(
		Generic.Dictionary(Type.Ref('DelveSiteTheme'), {
			description: 'A dictionary object containing delve site themes.'
		})
	),
	site_domains: Type.Optional(
		Generic.Dictionary(Type.Ref('DelveSiteDomain'), {
			description: 'A dictionary object containing delve site domains.'
		})
	)
})

export const Ruleset = Assign(
	RulesPackageBase,
	Type.Object({
		_id: Type.Ref('RulesetId'),
		type: Type.Literal('ruleset'),
		rules: Utils.setSourceOptional(Type.Ref(Rules.Rules)),
		expansion_dependencies: Type.Optional(
			Type.Ref(RulesetExpansionDependencies)
		)
	}),
	{
		$id: 'Ruleset',
		additionalProperties: true,
		description:
			'A standalone Datasworn package that describes its own ruleset.'
	}
)

export type Ruleset = Static<typeof Ruleset>

export const Expansion = Assign(
	Type.Omit(RulesPackageBase, ['rules']),
	Type.Object({
		_id: Type.Ref('ExpansionId'),
		type: Type.Literal('expansion'),
		ruleset: Type.Ref('RulesetId'),
		rules: Type.Optional(Type.Ref(Rules.RulesExpansion)),
		expansion_dependencies: Type.Optional(Type.Ref(ExpansionDependencies))
	}),
	{
		additionalProperties: true,

		description:
			'A Datasworn package that relies on an external package to provide its ruleset.',
		$id: 'Expansion'
	}
)
export type Expansion = Static<typeof Expansion>

export const RulesPackage = Utils.DiscriminatedUnion(
	{
		ruleset: Ruleset,
		expansion: Expansion
	},
	'type',
	{
		description:
			'Describes game rules compatible with the Ironsworn tabletop role-playing game by Shawn Tomkin.',
		title: rootSchemaName,
		$id: rootSchemaName
	}
)

export type RulesPackage = Static<typeof RulesPackage>
