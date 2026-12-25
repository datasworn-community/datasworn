import {
	IdElements,
	IdParser,
	type Datasworn
} from '@datasworn-community/core'

import { extractIdRefs } from './id-references.js'

const { WildcardString } = IdElements.CONST

type JsonObject = Record<string, unknown>

export interface ExpansionDependencyConfig {
	/**
	 * Packages this one depends on. For an expansion, every entry except its own
	 * ruleset becomes a required expansion dependency. A ruleset can't require
	 * an expansion, so a ruleset's entries are left out of the field.
	 */
	dependencies?: readonly string[]
	/** Packages this one has optional content for. */
	optionalDependencies?: readonly string[]
}

type ExpansionDependencyList = 'required' | 'optional'

function isObject(value: unknown): value is JsonObject {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function stringList(value: unknown): string[] {
	return Array.isArray(value)
		? value.filter((item): item is string => typeof item === 'string')
		: []
}

function unique(values: readonly string[]): string[] {
	return [...new Set(values)]
}

/**
 * Adds the build config's dependencies to a merged package's
 * `expansion_dependencies`, keeping any lists the source already declares.
 * Leaves the package untouched when the config adds nothing, so a package with
 * no field still has none.
 */
export function applyConfiguredExpansionDependencies(
	data: JsonObject,
	config: ExpansionDependencyConfig
): void {
	const packageId = typeof data._id === 'string' ? data._id : undefined
	const ruleset = data.type === 'expansion' ? data.ruleset : undefined

	const configured: Record<ExpansionDependencyList, string[]> = {
		required:
			data.type === 'expansion'
				? (config.dependencies ?? []).filter(
						(id) => id !== ruleset && id !== packageId
					)
				: [],
		optional: [...(config.optionalDependencies ?? [])]
	}

	if (configured.required.length === 0 && configured.optional.length === 0)
		return

	const current = isObject(data.expansion_dependencies)
		? data.expansion_dependencies
		: {}
	const next: JsonObject = { ...current }

	for (const list of ['required', 'optional'] as const) {
		const ids = unique([...stringList(current[list]), ...configured[list]])
		if (ids.length > 0) next[list] = ids
	}

	const required = new Set(stringList(next.required))
	const both = stringList(next.optional).filter((id) => required.has(id))
	if (both.length > 0)
		throw new Error(
			`${packageId ?? 'package'}: ${both.join(', ')} listed as both a required and an optional expansion dependency`
		)

	data.expansion_dependencies = next
}

type RulesPackageTree = Record<string, Datasworn.RulesPackage>

export interface ExpansionDependencyReport {
	/** Problems that should fail the build. */
	errors: string[]
	/** Advice that shouldn't fail the build. */
	warnings: string[]
}

/** The expansion IDs a package declares in `expansion_dependencies`. */
export function declaredExpansionDependencies(
	data: Datasworn.RulesPackage
): Record<ExpansionDependencyList, string[]> {
	const field = data.expansion_dependencies as JsonObject | undefined
	return {
		required: stringList(field?.required),
		optional: stringList(field?.optional)
	}
}

function rulesetOf(data: Datasworn.RulesPackage): string {
	return data.type === 'expansion' ? data.ruleset : data._id
}

function targetPackageId(id: string): string | undefined {
	try {
		const packageId = IdParser.parse(id).rulesPackageId
		return packageId.includes(WildcardString) ? undefined : packageId
	} catch {
		// Unparseable references are reported by ID-reference validation.
		return undefined
	}
}

function referencedPackages(data: Datasworn.RulesPackage): Map<string, string[]> {
	const byPackage = new Map<string, string[]>()
	for (const id of extractIdRefs(data)) {
		const packageId = targetPackageId(id)
		if (packageId == null) continue
		const ids = byPackage.get(packageId) ?? []
		ids.push(id)
		byPackage.set(packageId, ids)
	}
	return byPackage
}

/**
 * Checks a built package's `expansion_dependencies` against a tree of loaded
 * packages.
 *
 * - Each listed package that is in the tree must be an expansion of the same
 *   ruleset as `data`. Listed packages that aren't in the tree aren't checked.
 * - When the field is present, every ID reference (including `replaces`,
 *   `enhances` and links) must point into `data`, its ruleset or a listed
 *   expansion. Wildcard package IDs are allowed.
 * - When the field is absent, references into other packages are allowed and
 *   reported as a warning.
 */
export function validateExpansionDependencies(
	data: Datasworn.RulesPackage,
	tree: RulesPackageTree
): ExpansionDependencyReport {
	const report: ExpansionDependencyReport = { errors: [], warnings: [] }
	const ruleset = rulesetOf(data)
	const declared = declaredExpansionDependencies(data)
	const references = referencedPackages(data)

	if (data.expansion_dependencies == null) {
		const outside = [...references.keys()].filter(
			(packageId) => packageId !== data._id && packageId !== ruleset
		)
		if (outside.length > 0)
			report.warnings.push(
				`${data._id}: references ${outside.sort().join(', ')} without listing ${outside.length === 1 ? 'it' : 'them'} in expansion_dependencies`
			)
		return report
	}

	for (const id of [...declared.required, ...declared.optional]) {
		if (id === data._id) {
			report.errors.push(`${data._id}: expansion_dependencies lists the package itself`)
			continue
		}
		const dependency = tree[id]
		if (dependency == null) continue
		if (dependency.type !== 'expansion')
			report.errors.push(
				`${data._id}: expansion_dependencies lists ${id}, which is a ruleset, not an expansion`
			)
		else if (dependency.ruleset !== ruleset)
			report.errors.push(
				`${data._id}: expansion_dependencies lists ${id}, which is an expansion of ${dependency.ruleset}, not of ${ruleset}`
			)
	}

	const allowed = new Set([
		data._id,
		ruleset,
		...declared.required,
		...declared.optional
	])
	for (const [packageId, ids] of references) {
		if (allowed.has(packageId)) continue
		report.errors.push(
			`${data._id}: references ${packageId}, which expansion_dependencies doesn't list:\n  ${ids.sort().join('\n  ')}`
		)
	}

	return report
}

/**
 * Drops unresolved references that point into an optional expansion that
 * isn't in the tree. Content that targets a missing optional expansion is
 * allowed to match nothing.
 */
export function withoutMissingOptionalTargets(
	data: Datasworn.RulesPackage,
	tree: RulesPackageTree,
	ids: Iterable<string>
): string[] {
	const optional = new Set(declaredExpansionDependencies(data).optional)
	return [...ids].filter((id) => {
		const packageId = targetPackageId(id)
		return !(packageId != null && optional.has(packageId) && tree[packageId] == null)
	})
}
