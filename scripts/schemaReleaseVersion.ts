export interface Semver {
	major: number
	minor: number
	patch: number
}

function assert(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(message)
}

export function parseSemver(version: string): Semver {
	const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)
	assert(match, `Expected plain semver version, received ${version}`)
	return {
		major: Number(match[1]),
		minor: Number(match[2]),
		patch: Number(match[3])
	}
}

export function formatSemver(version: Semver): string {
	return `${version.major}.${version.minor}.${version.patch}`
}

/**
 * Checks that the schema version a release would publish advances the way its
 * schema release label says.
 *
 * `release:minor-schema` is an additive change and advances the minor version.
 * `release:major-schema` is a breaking change and advances the major version.
 * A `0.x` line makes no stability promise, so there a breaking change may
 * advance the minor version instead and leave `1.0.0` for when the schema is
 * stable. Either way the new schema line starts at patch 0.
 */
export function assertSchemaVersionMatchesLabel(
	label: string,
	currentVersion: string,
	nextVersion: string
): void {
	const current = parseSemver(currentVersion)
	const next = parseSemver(nextVersion)
	const advancesMajor = next.major > current.major
	const advancesMinor = next.major === current.major && next.minor > current.minor

	if (label === 'release:major-schema') {
		if (current.major === 0)
			assert(
				advancesMajor || advancesMinor,
				`release:major-schema on a 0.x schema line requires DATASWORN_SCHEMA_VERSION to advance minor or major version beyond ${currentVersion}; found ${nextVersion}`
			)
		else
			assert(
				advancesMajor,
				`release:major-schema requires DATASWORN_SCHEMA_VERSION to advance major version beyond ${currentVersion}; found ${nextVersion}`
			)
	}

	if (label === 'release:minor-schema')
		assert(
			advancesMinor,
			`release:minor-schema requires DATASWORN_SCHEMA_VERSION to advance minor version beyond ${currentVersion}; found ${nextVersion}`
		)

	assert(
		next.patch === 0,
		`Schema-line releases must reset patch to 0; found ${nextVersion}`
	)
}
