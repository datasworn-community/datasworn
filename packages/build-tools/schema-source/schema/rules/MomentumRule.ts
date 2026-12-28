import { type Static, Type } from '@sinclair/typebox'
import { Label } from '../common/Text.js'

export const MomentumRule = Type.Object(
	{
		label: Type.Ref(Label, {
			default: 'momentum',
			examples: ['momentum', 'focus'],
			description: 'What this ruleset calls momentum.'
		}),
		min: Type.Integer({
			default: -6,
			description: 'The lowest value that momentum can have.'
		}),
		max: Type.Integer({
			default: 10,
			description:
				'The highest value that momentum can have when no impacts are marked.'
		}),
		default_reset: Type.Integer({
			default: 2,
			description:
				'The value that momentum resets to when no impacts are marked.'
		}),
		starting_value: Type.Integer({
			default: 2,
			description: 'The momentum of a new player character.'
		}),
		impact_max_penalty: Type.Integer({
			minimum: 0,
			default: 1,
			description:
				'How much each marked impact lowers the highest value that momentum can have.'
		}),
		impact_reset_penalty: Type.Integer({
			minimum: 0,
			default: 1,
			description:
				'How much each marked impact lowers the value that momentum resets to. The reset value is never lower than 0.'
		})
	},
	{
		$id: 'MomentumRule',
		description:
			"Describes the range of a player character's momentum, where it starts and resets, and how marked impacts change it."
	}
)
export type MomentumRule = Static<typeof MomentumRule>
