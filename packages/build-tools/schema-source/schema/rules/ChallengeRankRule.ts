import { type Static, Type } from '@sinclair/typebox'
import { Label } from '../common/Text.js'

export const ChallengeRankRule = Type.Object(
	{
		label: Type.Ref(Label, {
			description: 'A label for this challenge rank.',
			examples: ['troublesome', 'dangerous', 'formidable', 'extreme', 'epic']
		}),
		progress_ticks: Type.Integer({
			minimum: 1,
			examples: [12, 8, 4, 2, 1],
			description:
				"The number of ticks added to a progress track of this rank each time progress is marked. A progress box holds 4 ticks. This also orders a ruleset's ranks: the fewer the ticks, the higher the rank, so no two ranks of a ruleset have the same value."
		})
	},
	{
		$id: 'ChallengeRankRule',
		description:
			'Describes a challenge rank: how difficult a challenge is, and so how quickly its progress track fills.'
	}
)
export type ChallengeRankRule = Static<typeof ChallengeRankRule>
