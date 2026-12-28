import { type Static, Type } from '@sinclair/typebox'
import * as Generic from '../Generic.js'
import { UnionEnumFromRecord } from '../utils/UnionEnumFromRecord.js'
import Id from './Id.js'
import * as Text from './Text.js'

export const ChallengeRank = UnionEnumFromRecord(
	{
		1: 'Troublesome',
		2: 'Dangerous',
		3: 'Formidable',
		4: 'Extreme',
		5: 'Epic'
	},
	{
		$id: 'ChallengeRank',
		deprecated: true,
		remarks:
			"Deprecated in favor of ChallengeRankKey, a key of the ruleset's `rules.challenge_ranks`.",
		description:
			'Challenge rank, represented as an integer from 1 (troublesome) to 5 (epic).'
	}
)
export type ChallengeRank = Static<typeof ChallengeRank>

export const ChallengeRankKey = Type.Ref(Id.DictKey, {
	$id: 'ChallengeRankKey',
	examples: ['troublesome', 'dangerous', 'formidable', 'extreme', 'epic'],
	description:
		"A challenge rank specified by the ruleset: a key of the ruleset's `rules.challenge_ranks`."
})
export type ChallengeRankKey = Static<typeof ChallengeRankKey>

export const SpecialTrackType = Type.Ref(Id.DictKey, {
	$id: 'SpecialTrackType',
	examples: [
		'bonds',
		'failure_track',
		'quests_legacy',
		'bonds_legacy',
		'discoveries_legacy'
	],
	description: `Special, ruleset-specific progress tracks. Usually, one exists per player character, and they persist through the life of the player character.
'Canonical' examples:
  * \`bonds\`, described in the Ironsworn Rulebook. For the Starforged legacy track, use \`bonds_legacy\` instead.
  * \`failure_track\`, described in Ironsworn: Delve
  * \`quests_legacy\`, \`bonds_legacy\`, and \`discoveries_legacy\`, described Ironsworn: Starforged

`
})

export type SpecialTrackType = Static<typeof SpecialTrackType>
export const TrackType = Type.Ref(Id.DictKey, {
	$id: 'TrackType',
	examples: ['vow', 'journey', 'combat', 'scene_challenge'],
	description:
		"A type of track specified by the ruleset: a key of the ruleset's `rules.tracks`."
})
export type TrackType = Static<typeof TrackType>

export const ProgressTrackTypeInfo = Type.Object(
	{
		category: Type.Ref(Text.Label, {
			description: 'A category label for progress tracks of this type.',
			examples: [
				'Vow',
				'Journey',
				'Combat',
				'Scene Challenge',
				'Expedition',
				'Connection',
				'Delve'
			]
		}),
		controls: Type.Optional(Generic.Dictionary(Type.Object({})))
	},
	{
		$id: 'ProgressTrackTypeInfo',
		deprecated: true,
		remarks:
			"Deprecated in favor of the ruleset's `rules.tracks`, which a progress move points at with `track_type`.",
		description: 'Describes the features of a type of progress track.'
	}
)
export type ProgressTrackTypeInfo = Static<typeof ProgressTrackTypeInfo>
