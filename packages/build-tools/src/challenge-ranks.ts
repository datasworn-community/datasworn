import type { Datasworn } from '@datasworn-community/core'

import { declaredExpansionDependencies } from './expansion-dependencies.js'

type RulesPackageTree = Record<string, Datasworn.RulesPackage>

export interface ChallengeRankReport {
	errors: string[]
	warnings: string[]
}

interface ChallengeRankUse {
	key: string
	/** The ID of the nearest node that holds the reference. */
	nodeId: string
}

function challengeRankUses(
	value: unknown,
	nodeId: string,
	uses: ChallengeRankUse[] = []
): ChallengeRankUse[] {
	if (Array.isArray(value)) {
		for (const item of value) challengeRankUses(item, nodeId, uses)
		return uses
	}
	if (typeof value !== 'object' || value === null) return uses

	const node = value as Record<string, unknown>
	const ownId = typeof node._id === 'string' ? node._id : nodeId
	if (typeof node.challenge_rank === 'string')
		uses.push({ key: node.challenge_rank, nodeId: ownId })
	for (const child of Object.values(node)) challengeRankUses(child, ownId, uses)

	return uses
}

function declaredChallengeRanks(data: Datasworn.RulesPackage | undefined): string[] {
	return Object.keys(data?.rules?.challenge_ranks ?? {})
}

/**
 * Checks that every `challenge_rank` in a built package is a key of
 * `rules.challenge_ranks` in a package it plays with: the package itself, its
 * ruleset, or an expansion it lists in `expansion_dependencies`.
 *
 * An unknown rank is an error. When the package's ruleset isn't in the tree,
 * its ranks can't be known, so ranks the other packages don't declare are
 * reported as a warning instead.
 */
export function validateChallengeRanks(
	data: Datasworn.RulesPackage,
	tree: RulesPackageTree
): ChallengeRankReport {
	const report: ChallengeRankReport = { errors: [], warnings: [] }
	const { rules: _rules, ...content } = data
	const uses = challengeRankUses(content, data._id)
	if (uses.length === 0) return report

	const expansions = declaredExpansionDependencies(data)
	const sources = [
		data,
		...(data.type === 'expansion' ? [tree[data.ruleset]] : []),
		...[...expansions.required, ...expansions.optional].map((id) => tree[id])
	]
	const known = new Set(sources.flatMap(declaredChallengeRanks))
	const unknown = uses.filter(({ key }) => !known.has(key))
	if (unknown.length === 0) return report

	const list = unknown
		.map(({ key, nodeId }) => `${nodeId}: ${key}`)
		.sort()
		.join('\n  ')
	if (data.type === 'expansion' && tree[data.ruleset] == null)
		report.warnings.push(
			`${data._id}: can't check ${unknown.length} challenge rank(s) because the ruleset ${data.ruleset} isn't loaded:\n  ${list}`
		)
	else
		report.errors.push(
			`${data._id}: ${unknown.length} challenge rank(s) not found in rules.challenge_ranks:\n  ${list}`
		)

	return report
}
