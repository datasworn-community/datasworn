import { type Static, Type } from '@sinclair/typebox'
import Id from '../common/Id.js'
import { Label, MarkdownString } from '../common/Text.js'
import * as Generic from '../Generic.js'

export const PositionStateKey = Type.Ref(Id.DictKey, {
	$id: 'PositionStateKey',
	examples: ['reactive', 'neutral', 'proactive'],
	description: `A state of a player character's position: a key of the ruleset's \`rules.position.states\`.

By convention, rulesets share these keys for states that mean the same thing, so that the states of different rulesets line up:
  * \`reactive\`: the character is forced to react, e.g. "your foe has initiative" (classic Ironsworn) or "in a bad spot" (Starforged).
  * \`proactive\`: the character acts on their own terms, e.g. "you have initiative" (classic Ironsworn) or "in control" (Starforged).
  * \`neutral\`: a state between the two, for rulesets that have one.

A ruleset may use other keys for states that have no such counterpart.`
})
export type PositionStateKey = Static<typeof PositionStateKey>

export const PositionState = Type.Object(
	{
		label: Type.Ref(Label, {
			description: 'A label for this state.',
			examples: ['In Control', 'In a Bad Spot']
		}),
		description: Type.Optional(
			Type.Ref(MarkdownString, {
				description: 'A description of this state.'
			})
		)
	},
	{
		$id: 'PositionState',
		description: "Describes one state of a player character's position."
	}
)
export type PositionState = Static<typeof PositionState>

export const PositionRule = Type.Object(
	{
		label: Type.Ref(Label, {
			description: 'A label for the mechanic as a whole.',
			examples: ['initiative', 'position']
		}),
		states: Generic.Dictionary(Type.Ref(PositionState, { default: undefined }), {
			default: undefined,
			minProperties: 1,
			description:
				'The states that a player character may be in. See PositionStateKey for the keys that rulesets share by convention.'
		}),
		order: Type.Array(Type.Ref(PositionStateKey), {
			minItems: 1,
			uniqueItems: true,
			examples: [
				['reactive', 'proactive'],
				['reactive', 'neutral', 'proactive']
			],
			description:
				'The key of every state, from the least favorable to the player character to the most favorable. Gaining position moves one state later in this list, and losing position moves one state earlier.'
		}),
		starting_state: Type.Optional(
			Type.Ref(PositionStateKey, {
				description:
					'The state that a new player character begins in. When this is set, a player character always has a position. When it is omitted, a player character has a position only while it matters, such as during a fight.'
			})
		)
	},
	{
		$id: 'PositionRule',
		description:
			'Describes how much control a player character has over a situation: what this ruleset calls the mechanic, like initiative (classic Ironsworn) or position (Starforged), and the states it has. It names the states only: which moves depend on a state or change it is not described.'
	}
)
export type PositionRule = Static<typeof PositionRule>
