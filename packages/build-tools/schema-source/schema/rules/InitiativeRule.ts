import { type Static, Type } from '@sinclair/typebox'
import { Label } from '../common/Text.js'

export const InitiativeState = Type.Object(
	{
		label: Type.Ref(Label, {
			description: 'A label for this state.',
			examples: ['In Control', 'In a Bad Spot', 'Out of Combat']
		})
	},
	{
		$id: 'InitiativeState',
		description: "Describes one state of a player character's combat position."
	}
)
export type InitiativeState = Static<typeof InitiativeState>

export const InitiativeRule = Type.Object(
	{
		label: Type.Ref(Label, {
			description: 'A label for the combat position mechanic as a whole.',
			examples: ['initiative', 'position']
		}),
		states: Type.Object(
			{
				has_initiative: Type.Ref(InitiativeState, {
					description:
						'The player character has the upper hand, e.g. "Has Initiative" (classic Ironsworn) or "In Control" (Starforged).'
				}),
				no_initiative: Type.Ref(InitiativeState, {
					description:
						'The player character is on the back foot, e.g. "No Initiative" (classic Ironsworn) or "In a Bad Spot" (Starforged).'
				}),
				out_of_combat: Type.Ref(InitiativeState, {
					description: 'The player character is not in a fight.'
				})
			},
			{
				description: 'The states that a player character may be in.'
			}
		)
	},
	{
		$id: 'InitiativeRule',
		description:
			"Describes what this ruleset calls a player character's combat position and each of its states. It names them only: which moves depend on a state is not described."
	}
)
export type InitiativeRule = Static<typeof InitiativeRule>
