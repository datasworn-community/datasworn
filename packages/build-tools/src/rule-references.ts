import type { Datasworn } from '@datasworn-community/core'

import { declaredExpansionDependencies } from './expansion-dependencies.js'

export type RulesPackageTree = Record<string, Datasworn.RulesPackage>

export interface RuleReferenceReport {
	errors: string[]
	warnings: string[]
}

export interface RuleReferenceKind {
	/** The content property that holds the key, e.g. `challenge_rank`. */
	property: string
	/** The property of `rules` whose keys it names, e.g. `challenge_ranks`. */
	rulesProperty: 'challenge_ranks' | 'tracks'
	/** What one reference is called in messages, e.g. `challenge rank`. */
	noun: string
}

interface RuleReferenceUse {
	key: string
	/** The ID of the nearest node that holds the reference. */
	nodeId: string
}

function ruleReferenceUses(
	value: unknown,
	property: string,
	nodeId: string,
	uses: RuleReferenceUse[] = []
): RuleReferenceUse[] {
	if (Array.isArray(value)) {
		for (const item of value) ruleReferenceUses(item, property, nodeId, uses)
		return uses
	}
	if (typeof value !== 'object' || value === null) return uses

	const node = value as Record<string, unknown>
	const ownId = typeof node._id === 'string' ? node._id : nodeId
	const key = node[property]
	if (typeof key === 'string') uses.push({ key, nodeId: ownId })
	for (const child of Object.values(node))
		ruleReferenceUses(child, property, ownId, uses)

	return uses
}

/**
 * Checks that every use of a rule key in a built package's content is declared
 * in the rules of a package it plays with: the package itself, its ruleset, or
 * an expansion it lists in `expansion_dependencies`.
 *
 * An unknown key is an error. When the package's ruleset isn't in the tree,
 * its rules can't be known, so keys the other packages don't declare are
 * reported as a warning instead.
 */
export function validateRuleReferences(
	data: Datasworn.RulesPackage,
	tree: RulesPackageTree,
	{ property, rulesProperty, noun }: RuleReferenceKind
): RuleReferenceReport {
	const report: RuleReferenceReport = { errors: [], warnings: [] }
	const { rules: _rules, ...content } = data
	const uses = ruleReferenceUses(content, property, data._id)
	if (uses.length === 0) return report

	const expansions = declaredExpansionDependencies(data)
	const sources = [
		data,
		...(data.type === 'expansion' ? [tree[data.ruleset]] : []),
		...[...expansions.required, ...expansions.optional].map((id) => tree[id])
	]
	const known = new Set(
		sources.flatMap((source) => Object.keys(source?.rules?.[rulesProperty] ?? {}))
	)
	const unknown = uses.filter(({ key }) => !known.has(key))
	if (unknown.length === 0) return report

	const list = unknown
		.map(({ key, nodeId }) => `${nodeId}: ${key}`)
		.sort()
		.join('\n  ')
	if (data.type === 'expansion' && tree[data.ruleset] == null)
		report.warnings.push(
			`${data._id}: can't check ${unknown.length} ${noun}(s) because the ruleset ${data.ruleset} isn't loaded:\n  ${list}`
		)
	else
		report.errors.push(
			`${data._id}: ${unknown.length} ${noun}(s) not found in rules.${rulesProperty}:\n  ${list}`
		)

	return report
}
