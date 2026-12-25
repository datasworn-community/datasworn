import { type Static, Type } from '@sinclair/typebox'
import { Label } from '../common/Text.js'
import { UnionEnumFromRecord } from '../utils/UnionEnumFromRecord.js'

export const TrackKind = UnionEnumFromRecord(
	{
		progress:
			'A progress track: ten boxes of four ticks each, marked according to a challenge rank.',
		clock: 'A clock: a number of segments that are filled one at a time.',
		hybrid:
			'A progress track paired with a clock, like a scene challenge (Starforged).'
	},
	{
		$id: 'TrackKind',
		description: 'The mechanical form of a type of track.'
	}
)
export type TrackKind = Static<typeof TrackKind>

export const TrackRule = Type.Object(
	{
		label: Type.Ref(Label, {
			description: 'A label for this type of track.',
			examples: ['vow', 'clock', 'scene challenge']
		}),
		track_kind: Type.Ref(TrackKind),
		rollable: Type.Boolean({
			default: false,
			description: 'Can a progress roll be made against tracks of this type?'
		}),
		segment_options: Type.Array(Type.Integer({ minimum: 1 }), {
			default: [],
			examples: [[4, 6, 8, 10]],
			description:
				"The numbers of clock segments that a track of this type may have. Empty for tracks that don't have a clock."
		}),
		completion_moves: Type.Array(Type.Ref('AnyMoveId'), {
			default: [],
			examples: [['move:starforged/scene_challenge/finish_the_scene']],
			description:
				'The moves that are made to complete a track of this type, usually with a progress roll.'
		})
	},
	{
		$id: 'TrackRule',
		description:
			'Describes a type of track that players create during play, like a vow, a journey, a clock, or a scene challenge (Starforged). For tracks that belong to a player character for their whole life, see SpecialTrackRule.'
	}
)
export type TrackRule = Static<typeof TrackRule>
