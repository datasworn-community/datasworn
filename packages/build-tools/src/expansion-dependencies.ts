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
