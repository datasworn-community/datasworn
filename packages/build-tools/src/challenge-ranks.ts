import type { Datasworn } from '@datasworn-community/core'

import {
	type RuleReferenceReport,
	type RulesPackageTree,
	validateRuleReferences
} from './rule-references.js'

export type ChallengeRankReport = RuleReferenceReport

/**
 * Checks that every `challenge_rank` in a built package is a key of
 * `rules.challenge_ranks` in a package it plays with: the package itself, its
 * ruleset, or an expansion it lists in `expansion_dependencies`.
 */
export function validateChallengeRanks(
	data: Datasworn.RulesPackage,
	tree: RulesPackageTree
): ChallengeRankReport {
	return validateRuleReferences(data, tree, {
		property: 'challenge_rank',
		rulesProperty: 'challenge_ranks',
		noun: 'challenge rank'
	})
}
