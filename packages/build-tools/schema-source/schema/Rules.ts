import { type Static, Type } from '@sinclair/typebox'
import * as Generic from './Generic.js'
import { ChallengeRankRule } from './rules/ChallengeRankRule.js'
import { ConditionMeterRule } from './rules/ConditionMeterRule.js'
import { ImpactCategory } from './rules/ImpactRule.js'
import { MomentumRule } from './rules/MomentumRule.js'
import { PositionRule } from './rules/PositionRule.js'
import { SpecialTrackRule } from './rules/SpecialTrackRule.js'
import { StatRule } from './rules/StatRule.js'
import { TagRule } from './rules/TagRule.js'
import { TrackRule } from './rules/TrackRule.js'

export * from './rules/ChallengeRankRule.js'
export * from './rules/ConditionMeterRule.js'
export * from './rules/ImpactRule.js'
export * from './rules/MomentumRule.js'
export * from './rules/PositionRule.js'
export * from './rules/SpecialTrackRule.js'
export * from './rules/StatRule.js'
export * from './rules/TagRule.js'
export * from './rules/TrackRule.js'

export const Rules = Type.Object(
	{
		stats: Generic.Dictionary(Type.Ref(StatRule, { default: undefined }), {
			description:
				'Describes the standard stats used by player characters in this ruleset.'
		}),
		condition_meters: Generic.Dictionary(
			Type.Ref(ConditionMeterRule, { default: undefined }),
			{
				description:
					'Describes the standard condition meters used by player characters in this ruleset.'
			}
		),
		impacts: Generic.Dictionary(
			Type.Ref(ImpactCategory, { default: undefined }),
			{
				description:
					'Describes the standard impacts/debilities used by player characters in this ruleset.'
			}
		),
		special_tracks: Generic.Dictionary(
			Type.Ref(SpecialTrackRule, { default: undefined }),
			{
				description:
					'Describes the special tracks used by player characters in this ruleset, like Bonds (classic Ironsworn), Failure (Delve), or Legacies (Starforged).'
			}
		),
		tracks: Generic.Dictionary(Type.Ref(TrackRule, { default: undefined }), {
			description:
				'Describes the types of track that players create during play in this ruleset, like vows, journeys, and clocks.'
		}),
		position: Type.Optional(
			Type.Ref(PositionRule, {
				description:
					"Describes how much control a player character has over a situation, like initiative (classic Ironsworn) or position (Starforged). Omitted by a ruleset that doesn't track it."
			})
		),
		momentum: Type.Optional(
			Type.Ref(MomentumRule, {
				description:
					"Describes how momentum works in this ruleset. Omitted by a ruleset that doesn't use momentum."
			})
		),
		challenge_ranks: Generic.Dictionary(
			Type.Ref(ChallengeRankRule, { default: undefined }),
			{
				description:
					'Describes the challenge ranks of this ruleset, like troublesome or epic, and how quickly a progress track of each rank fills. Ranks are ordered by `progress_ticks`, from the most ticks (the lowest rank) to the fewest (the highest).'
			}
		),
		tags: Generic.Dictionary(Type.Ref(TagRule), {
			releaseStage: 'experimental'
		})
	},
	{
		$id: 'Rules',
		description:
			'Describes the rules of this ruleset, such as stats, condition meters, tracks, and challenge ranks.',
		releaseStage: 'experimental'
	}
)
export type Rules = Static<typeof Rules>
export type TRules = typeof Rules

export const RulesExpansion = Type.Partial(Rules, {
	$id: 'RulesExpansion'
})

export type RulesExpansion = Static<typeof RulesExpansion>
export type TRulesExpansion = typeof RulesExpansion
