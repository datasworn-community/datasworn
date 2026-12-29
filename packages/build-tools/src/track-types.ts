import type { Datasworn } from '@datasworn-community/core'

import {
	type RuleReferenceReport,
	type RulesPackageTree,
	validateRuleReferences
} from './rule-references.js'

export type TrackTypeReport = RuleReferenceReport

/**
 * Checks that every `track_type` in a built package is a key of `rules.tracks`
 * in a package it plays with: the package itself, its ruleset, or an expansion
 * it lists in `expansion_dependencies`.
 */
export function validateTrackTypes(
	data: Datasworn.RulesPackage,
	tree: RulesPackageTree
): TrackTypeReport {
	return validateRuleReferences(data, tree, {
		property: 'track_type',
		rulesProperty: 'tracks',
		noun: 'track type'
	})
}
