import { type Static, Type } from '@sinclair/typebox'
import { Label, MarkdownString } from '../common/Text.js'
import { UnionEnumFromRecord } from '../utils/UnionEnumFromRecord.js'
import { Tags } from './TagRule.js'

export const SpecialTrackFillBehavior = UnionEnumFromRecord(
	{
		stop: 'The track stays full and can no longer be marked.',
		rollover:
			'The track is cleared and marking continues, carrying over any ticks beyond the last box.'
	},
	{
		$id: 'SpecialTrackFillBehavior',
		description: 'What happens when every box of a special track is filled.'
	}
)
export type SpecialTrackFillBehavior = Static<typeof SpecialTrackFillBehavior>

export const SpecialTrackRule = Type.Object(
	{
		label: Type.Ref(Label, {
			description: 'A label for this special track.'
		}),
		description: Type.Ref(MarkdownString, {
			description: 'A description of this special track.'
		}),
		shared: Type.Boolean({
			default: false,
			description: 'Is this track shared by all players?'
		}),
		optional: Type.Boolean({
			default: false,
			description: 'Is this track an optional rule?'
		}),
		ticks_per_mark: Type.Integer({
			minimum: 1,
			default: 1,
			description:
				'The number of ticks added to this track each time it is marked. A box holds 4 ticks.'
		}),
		on_fill: Type.Ref(SpecialTrackFillBehavior, { default: 'stop' }),
		experience_per_box: Type.Integer({
			minimum: 0,
			default: 0,
			description: 'The experience earned for each box filled on this track.'
		}),
		experience_per_box_after_rollover: Type.Integer({
			minimum: 0,
			description:
				"The experience earned for each box filled on this track once it has rolled over. Use 0 for a track that doesn't roll over."
		}),
		tags: Type.Optional(Type.Ref(Tags, { releaseStage: 'experimental' }))
	},
	{
		$id: 'SpecialTrackRule',
		description:
			'Describes a special track like Bonds (classic Ironsworn), Failure (Delve), or Legacies (Starforged).'
	}
)
export type SpecialTrackRule = Static<typeof SpecialTrackRule>
