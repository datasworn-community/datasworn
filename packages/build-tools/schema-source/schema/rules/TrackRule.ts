import { type Static, Type } from '@sinclair/typebox'
import { Label } from '../common/Text.js'
import { DiscriminatedUnion } from '../utils/DiscriminatedUnion.js'

export const TrackClockRule = Type.Object(
	{
		segment_options: Type.Array(Type.Integer({ minimum: 1 }), {
			minItems: 1,
			examples: [[4, 6, 8, 10], [4]],
			description:
				'The numbers of segments that a clock of this type may have. One is chosen when the track is created.'
		})
	},
	{
		$id: 'TrackClockRule',
		description:
			'Describes the clock of a type of track: a number of segments that are filled one at a time.'
	}
)
export type TrackClockRule = Static<typeof TrackClockRule>

const label = Type.Ref(Label, {
	description: 'A label for this type of track.',
	examples: ['vow', 'clock', 'scene challenge']
})

export const TrackRuleProgress = Type.Object(
	{
		label,
		track_kind: Type.Literal('progress')
	},
	{
		$id: 'TrackRuleProgress',
		description:
			'A type of track that is a progress track, like a vow or a journey: ten boxes of four ticks each, marked according to a challenge rank chosen when the track is created.'
	}
)
export type TrackRuleProgress = Static<typeof TrackRuleProgress>

export const TrackRuleClock = Type.Object(
	{
		label,
		track_kind: Type.Literal('clock'),
		clock: Type.Ref(TrackClockRule)
	},
	{
		$id: 'TrackRuleClock',
		description: 'A type of track that is a clock.'
	}
)
export type TrackRuleClock = Static<typeof TrackRuleClock>

export const TrackRuleHybrid = Type.Object(
	{
		label,
		track_kind: Type.Literal('hybrid'),
		clock: Type.Ref(TrackClockRule)
	},
	{
		$id: 'TrackRuleHybrid',
		description:
			'A type of track that pairs a progress track with a clock, like a scene challenge (Starforged).'
	}
)
export type TrackRuleHybrid = Static<typeof TrackRuleHybrid>

export const TrackRule = DiscriminatedUnion(
	{
		progress: TrackRuleProgress,
		clock: TrackRuleClock,
		hybrid: TrackRuleHybrid
	},
	'track_kind',
	{
		$id: 'TrackRule',
		description:
			'Describes a type of track that players create during play, like a vow, a journey, a clock, or a scene challenge (Starforged). Its `track_kind` says which parts it has: a progress track, a clock, or both. A clock carries its settings in `clock`. The moves that roll on a type of track name it with their `track_type`. For tracks that belong to a player character for their whole life, see SpecialTrackRule.'
	}
)
export type TrackRule = Static<typeof TrackRule>
