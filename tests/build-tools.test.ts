import { describe, expect, test } from 'bun:test'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import {
	DATASWORN_SCHEMA_VERSION,
	type Datasworn,
	type DataswornSource,
	type PackageMetadata
} from '@datasworn-community/core'
import {
	combineIdMaps,
	extractIdRefs,
	RulesPackageBuilder,
	validateChallengeRanks,
	validateTrackTypes,
	validateDiceRange,
	validateOracleCollection,
	validateOracleRollable,
	validateExpansionDependencies,
	validateIdRefs
} from '@datasworn-community/build-tools'
import {
	buildContentPackages,
	buildRulesPackage,
	loadCoreSchema,
	resolveCoreSchemaPath
} from '@datasworn-community/build-tools/node'

const schemaLine = DATASWORN_SCHEMA_VERSION.split('.').slice(0, 2).join('.')
const repository = {
	type: 'git',
	url: 'git+https://github.com/datasworn-community/fixture-content.git'
}

describe('@datasworn-community/build-tools', () => {
	test('builds in-memory source fragments after callers remove an invalid file', () => {
		const outputValidator = (value: unknown): value is Datasworn.RulesPackage =>
			typeof value === 'object' && value !== null
		const sourceValidator = (
			value: unknown
		): value is DataswornSource.RulesPackage => {
			if (
				typeof value === 'object' &&
				value !== null &&
				'invalid' in value
			)
				throw new Error('invalid source fragment')
			return true
		}

		RulesPackageBuilder.init({
			validator: outputValidator,
			sourceValidator
		})
		expect(RulesPackageBuilder.isInitialized).toBe(true)
		expect(RulesPackageBuilder.schemaValidator).toBe(outputValidator)
		expect(RulesPackageBuilder.sourceSchemaValidator).toBe(sourceValidator)

		const builder = new RulesPackageBuilder('fixture', console)
		builder.addFiles(
			{
				name: 'b.json',
				data: {
					_id: 'fixture',
					type: 'ruleset',
					datasworn_version: DATASWORN_SCHEMA_VERSION,
					title: 'Fixture'
				} as DataswornSource.RulesPackage
			},
			{
				name: 'bad.json',
				data: { invalid: true } as unknown as DataswornSource.RulesPackage
			},
			{
				name: 'a.json',
				data: {
					authors: [{ name: 'Datasworn Community' }],
					date: '2026-01-01',
					url: 'https://example.com',
					license: 'https://opensource.org/licenses/MIT',
					oracles: {},
					moves: {},
					assets: {},
					truths: {},
					rules: {
						stats: {},
						condition_meters: {},
						impacts: {},
						special_tracks: {},
						position: {
							label: 'initiative',
							states: {
								reactive: { label: 'Your foe has initiative' },
								proactive: { label: 'You have initiative' }
							},
							order: ['reactive', 'proactive']
						},
						momentum: {},
						tags: {}
					}
				} as unknown as DataswornSource.RulesPackage
			}
		)

		expect(builder.errors.get('bad.json')).toBeInstanceOf(Error)
		builder.files.delete('bad.json')
		builder.errors.delete('bad.json')

		expect(builder.build()).toBe(builder)
		expect(builder.toJSON()).toMatchObject({
			_id: 'fixture',
			type: 'ruleset',
			title: 'Fixture'
		})
	})

	test('rejects a gap between numbered oracle rows across a cosmetic row', () => {
		RulesPackageBuilder.init({
			validator: (_value): _value is Datasworn.RulesPackage => true,
			sourceValidator: (
				_value
			): _value is DataswornSource.RulesPackage =>
				true
		})
		const builder = new RulesPackageBuilder('fixture', console)
		builder.addFiles({
			name: 'oracles.json',
			data: inMemoryRuleset({
				oracles: {
					fixture: {
						name: 'Fixture Oracles',
						type: 'oracle_collection',
						oracle_type: 'tables',
						_source: sourceInfo,
						contents: {
							broken: {
								name: 'Broken Table',
								type: 'oracle_rollable',
								oracle_type: 'table_text',
								_source: sourceInfo,
								dice: '1d6',
								rows: [
									{ roll: { min: 1, max: 2 }, text: 'First' },
									{ roll: null, text: 'Decoration' },
									{ roll: { min: 4, max: 6 }, text: 'Last' }
								]
							}
						}
					}
				}
			})
		})

		expect(() => builder.build()).toThrow('not sequential')
	})

	test('rejects inconsistent shared text in an oracle collection', () => {
		RulesPackageBuilder.init({
			validator: (_value): _value is Datasworn.RulesPackage => true,
			sourceValidator: (
				_value
			): _value is DataswornSource.RulesPackage =>
				true
		})
		const builder = new RulesPackageBuilder('fixture', console)
		builder.addFiles({
			name: 'oracles.json',
			data: inMemoryRuleset({
				oracles: {
					shared: {
						name: 'Shared Result',
						type: 'oracle_collection',
						oracle_type: 'table_shared_text',
						_source: sourceInfo,
						contents: {
							first: {
								name: 'First Roll',
								type: 'oracle_rollable',
								oracle_type: 'column_text',
								dice: '1d2',
								rows: [
									{ roll: { min: 1, max: 1 }, text: 'Shared' },
									{ roll: { min: 2, max: 2 }, text: 'Ending' }
								]
							},
							second: {
								name: 'Second Roll',
								type: 'oracle_rollable',
								oracle_type: 'column_text',
								dice: '1d2',
								rows: [
									{ roll: { min: 1, max: 1 }, text: 'Different' },
									{ roll: { min: 2, max: 2 }, text: 'Ending' }
								]
							}
						}
					}
				}
			})
		})

		expect(() => builder.build()).toThrow(
			'table_shared_text child OracleRollables must have the same text content'
		)
	})

	test('rejects a reversed dice range through the public validator export', () => {
		expect(() => validateDiceRange({ min: 6, max: 1 })).toThrow(
			'DiceRange min (6) is greater than max (1)'
		)
	})

	test('rejects oracle rows outside the possible dice bounds', () => {
		expect(() =>
			validateOracleRollable({
				dice: '1d6',
				rows: [{ roll: { min: 1, max: 7 }, text: 'Impossible' }]
			} as Datasworn.OracleRollable)
		).toThrow('greater than the maximum possible roll of 1d6 (6)')
	})

	test('rejects a table whose rows stop short of the dice maximum', () => {
		// The gap the adjacency check cannot see. Every row here is inside the
		// bounds and every pair is sequential -- the table simply never covers
		// 100, so a roll of 100 selects nothing. Measured before this rule
		// existed: changing a real 1d100 table's last row from 96-100 to 96-99
		// left the build green.
		expect(() =>
			validateOracleRollable({
				dice: '1d100',
				rows: [
					{ roll: { min: 1, max: 50 }, text: 'Low' },
					{ roll: { min: 51, max: 99 }, text: 'High' }
				]
			} as Datasworn.OracleRollable)
		).toThrow(
			'last numbered row ends at 99, but the maximum possible roll of 1d100 is 100'
		)
	})

	test('rejects a table whose rows start above the dice minimum', () => {
		// The same gap at the other end, and the reason the rule is two checks
		// rather than one: adjacency is only ever evaluated between rows, so
		// neither end is constrained by it.
		expect(() =>
			validateOracleRollable({
				dice: '1d6',
				rows: [{ roll: { min: 2, max: 6 }, text: 'Missing the 1' }]
			} as Datasworn.OracleRollable)
		).toThrow(
			'first numbered row starts at 2, but the minimum possible roll of 1d6 is 1'
		)
	})

	test('accepts a table that covers its dice range exactly', () => {
		// The control. Without it the two rules above are satisfied by a
		// validator that rejects everything.
		expect(
			validateOracleRollable({
				dice: '1d6',
				rows: [
					{ roll: { min: 1, max: 3 }, text: 'Low' },
					{ roll: { min: 4, max: 6 }, text: 'High' }
				]
			} as Datasworn.OracleRollable)
		).toBe(true)
	})

	test('applies the bounds a modifier moves, not the bare dice bounds', () => {
		// diceRange() already accounts for modifiers (min = count + modifier,
		// max = count * sides + modifier). Pinned so the completeness rule is
		// never "simplified" to 1..sides.
		expect(
			validateOracleRollable({
				dice: '1d6+2',
				rows: [{ roll: { min: 3, max: 8 }, text: 'Shifted' }]
			} as Datasworn.OracleRollable)
		).toBe(true)
	})

	test('leaves a table with no numbered rows alone', () => {
		// Unnumbered rows are legitimate (shared-roll children carry text only),
		// so "covers the whole range" must not be asserted when there is nothing
		// numbered to cover it with.
		expect(
			validateOracleRollable({
				dice: '1d100',
				rows: [{ text: 'No roll on this row' }]
			} as unknown as Datasworn.OracleRollable)
		).toBe(true)
	})

	test('rejects mismatched roll ranges in table_shared_rolls children', () => {
		expect(() =>
			validateOracleCollection({
				oracle_type: 'table_shared_rolls',
				contents: {
					first: {
						rows: [{ roll: { min: 1, max: 2 }, text: 'First' }]
					},
					second: {
						rows: [{ roll: { min: 1, max: 3 }, text: 'Second' }]
					}
				}
			} as unknown as Datasworn.OracleCollection)
		).toThrow(
			'table_shared_rolls child OracleRollables must have the same roll ranges'
		)
	})

	test('loads JSON schemas shipped by core', async () => {
		const schemaPath = resolveCoreSchemaPath('datasworn.schema.json')
		const schema = await loadCoreSchema('datasworn.schema.json')

		expect(schemaPath.endsWith('packages/core/json/datasworn.schema.json')).toBe(
			true
		)
		expect(schema.title).toBe(`Datasworn v${DATASWORN_SCHEMA_VERSION}`)
	})

	test('builds a rules package from source files', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		const outDir = path.join(workDir, 'out')
		await mkdir(sourceDir, { recursive: true })

		await writeFile(
			path.join(sourceDir, 'ruleset.json'),
			`${JSON.stringify({
				_id: 'fixture',
				type: 'ruleset',
				datasworn_version: DATASWORN_SCHEMA_VERSION,
				title: 'Fixture',
				authors: [
					{
						name: 'Datasworn Community'
					}
				],
				date: '2026-01-01',
				url: 'https://example.com',
				license: 'https://opensource.org/licenses/MIT',
				oracles: {},
				moves: {},
				assets: {},
				truths: {},
				rules: {
					stats: {},
					condition_meters: {},
					impacts: {},
					special_tracks: {},
					position: {
						label: 'initiative',
						states: {
							reactive: { label: 'Your foe has initiative' },
							proactive: { label: 'You have initiative' }
						},
						order: ['reactive', 'proactive']
					},
					momentum: {},
					tags: {}
				}
			})}\n`
		)

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'ruleset',
			source: sourceDir,
			outDir
		})

		const output = JSON.parse(await readFile(result.outFile, 'utf8')) as {
			_id: string
			datasworn_version: string
		}

		expect(result.files).toHaveLength(1)
		expect(output._id).toBe('fixture')
		expect(output.datasworn_version).toBe(DATASWORN_SCHEMA_VERSION)
	})

	test('builds multiple named worlds without changing truth IDs', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-worlds-'))
		const sourceDir = path.join(workDir, 'source')
		const outDir = path.join(workDir, 'out')
		await writeMinimalRuleset(sourceDir, 'fixture', {
			truths: {
			origin: {
				name: 'Origin',
				type: 'truth',
				dice: '1d100',
				_source: {
					title: 'Fixture',
					authors: [{ name: 'Datasworn Community' }],
					date: '2026-01-01',
					url: 'https://example.com',
					license: 'https://opensource.org/licenses/MIT'
				},
				options: []
			},
			legacy: {
				name: 'Legacy',
				type: 'truth',
				dice: '1d100',
				_source: {
					title: 'Fixture',
					authors: [{ name: 'Datasworn Community' }],
					date: '2026-01-01',
					url: 'https://example.com',
					license: 'https://opensource.org/licenses/MIT'
				},
				options: []
			}
		},
		worlds: {
			first: {
				name: 'The First World',
				type: 'world',
				_source: {
					title: 'Fixture',
					authors: [{ name: 'Datasworn Community' }],
					date: '2026-01-01',
					url: 'https://example.com',
					license: 'https://opensource.org/licenses/MIT'
				},
				truths: ['truth:fixture/origin', 'truth:fixture/legacy']
			},
			second: {
				name: 'The Second World',
				type: 'world',
				_source: {
					title: 'Fixture',
					authors: [{ name: 'Datasworn Community' }],
					date: '2026-01-01',
					url: 'https://example.com',
					license: 'https://opensource.org/licenses/MIT'
				},
				truths: ['truth:fixture/legacy']
			}
		}
	})

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'ruleset',
			source: sourceDir,
			outDir
		})
		const data = result.data
		if (data.worlds == null) throw new Error('Expected worlds')

		expect(data.worlds.first.name).toBe('The First World')
		expect(data.worlds.first.truths).toEqual([
			'truth:fixture/origin',
			'truth:fixture/legacy'
		])
		expect(data.worlds.second.truths).toEqual(['truth:fixture/legacy'])
		expect(data.worlds.first._id).toBe('world:fixture/first')
		expect(data.worlds.first.type).toBe('world')
		if (data.truths == null) throw new Error('Expected truths')
		expect(data.truths.origin._id).toBe('truth:fixture/origin')
		expect(data.truths.legacy._id).toBe('truth:fixture/legacy')

		const emitted = JSON.parse(
			await readFile(result.outFile, 'utf8')
		) as Datasworn.RulesPackage
		if (emitted.worlds == null) throw new Error('Expected emitted worlds')
		expect(emitted.worlds.first._id).toBe('world:fixture/first')
		expect(emitted.worlds.first.name).toBe('The First World')
		expect(emitted.worlds.first.truths).toEqual([
			'truth:fixture/origin',
			'truth:fixture/legacy'
		])
	})

	test('rejects duplicate truths within a world', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-worlds-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalRuleset(sourceDir, 'fixture', {
			worlds: {
				forge: {
					name: 'The Forge',
					type: 'world',
					_source: {
						title: 'Fixture',
						authors: [{ name: 'Datasworn Community' }],
						date: '2026-01-01',
						url: 'https://example.com',
						license: 'https://opensource.org/licenses/MIT'
					},
					truths: ['truth:fixture/origin', 'truth:fixture/origin']
				}
			}
		})

		expect(
			buildRulesPackage({ id: 'fixture', type: 'ruleset', source: sourceDir })
		).rejects.toThrow('must NOT have duplicate items')
	})

	test('rejects an empty world truth set', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-worlds-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalRuleset(sourceDir, 'fixture', {
			worlds: {
				forge: {
					name: 'The Forge',
					type: 'world',
					_source: {
						title: 'Fixture',
						authors: [{ name: 'Datasworn Community' }],
						date: '2026-01-01',
						url: 'https://example.com',
						license: 'https://opensource.org/licenses/MIT'
					},
					truths: []
				}
			}
		})

		expect(
			buildRulesPackage({ id: 'fixture', type: 'ruleset', source: sourceDir })
		).rejects.toThrow('must NOT have fewer than 1 items')
	})

	test('rejects a world without a name', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-worlds-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalRuleset(sourceDir, 'fixture', {
			worlds: {
				forge: {
					type: 'world',
					_source: {
						title: 'Fixture',
						authors: [{ name: 'Datasworn Community' }],
						date: '2026-01-01',
						url: 'https://example.com',
						license: 'https://opensource.org/licenses/MIT'
					},
					truths: ['truth:fixture/origin']
				}
			}
		})

		expect(
			buildRulesPackage({ id: 'fixture', type: 'ruleset', source: sourceDir })
		).rejects.toThrow("must have required property 'name'")
	})

	test('resolves world truths from a declared dependency', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-worlds-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalRuleset(sourceDir, 'fixture', {
			worlds: {
				forge: {
					name: 'The Forge',
					type: 'world',
					_source: {
						title: 'Fixture',
						authors: [{ name: 'Datasworn Community' }],
						date: '2026-01-01',
						url: 'https://example.com',
						license: 'https://opensource.org/licenses/MIT'
					},
					truths: ['truth:base/origin']
				}
			}
		})
		const dependency = {
			_id: 'base',
			truths: { origin: { _id: 'truth:base/origin' } }
		} as unknown as Datasworn.RulesPackage

		const result = await buildRulesPackage(
			{
				id: 'fixture',
				type: 'ruleset',
				source: sourceDir,
				outDir: path.join(workDir, 'out')
			},
			{ dependencies: [dependency] }
		)

		expect(result.idRefs.valid).toContain('truth:base/origin')
	})

	test('rejects an unresolved world truth reference', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-worlds-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalRuleset(sourceDir, 'fixture', {
			worlds: {
				forge: {
					name: 'The Forge',
					type: 'world',
					_source: {
						title: 'Fixture',
						authors: [{ name: 'Datasworn Community' }],
						date: '2026-01-01',
						url: 'https://example.com',
						license: 'https://opensource.org/licenses/MIT'
					},
					truths: ['truth:fixture/missing']
				}
			}
		})

		expect(
			buildRulesPackage({ id: 'fixture', type: 'ruleset', source: sourceDir })
		).rejects.toThrow('truth:fixture/missing')
	})

	test('rejects a source package ID that differs from the build config', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalRuleset(sourceDir, 'source_id')

		await expect(
			buildRulesPackage({
				id: 'config_id',
				type: 'ruleset',
				source: sourceDir,
				outDir: path.join(workDir, 'out')
			})
		).rejects.toThrow(
			'package _id source_id does not match configured id config_id'
		)
	})

	test('rejects a source package type that differs from the build config', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalExpansion(sourceDir, 'fixture', 'base')

		await expect(
			buildRulesPackage({
				id: 'fixture',
				type: 'ruleset',
				source: sourceDir,
				outDir: path.join(workDir, 'out')
			})
		).rejects.toThrow(
			'package type expansion does not match configured type ruleset'
		)
	})

	test('normalizes YAML merges, schema version, and source defaults', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-yaml-'))
		const sourceDir = path.join(workDir, 'source')
		const outDir = path.join(workDir, 'out')
		await mkdir(sourceDir, { recursive: true })

		await writeFile(
			path.join(sourceDir, 'ruleset.yaml'),
			`_id: fixture
type: ruleset
datasworn_version: "0.1.0"
<<: &Source
  title: Fixture
  authors:
    - name: Datasworn Community
  date: 2026-01-01
  url: https://example.com
  license: https://opensource.org/licenses/MIT
rules:
  stats: {}
  condition_meters: {}
  impacts: {}
  special_tracks: {}
  position:
    label: initiative
    states:
      reactive:
        label: Your foe has initiative
      proactive:
        label: You have initiative
    order: [reactive, proactive]
  momentum: {}
  tags: {}
`
		)

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'ruleset',
			source: sourceDir,
			outDir
		})
		const output = JSON.parse(await readFile(result.outFile, 'utf8')) as {
			datasworn_version: string
			oracles: Record<string, unknown>
			moves: Record<string, unknown>
			assets: Record<string, unknown>
			truths: Record<string, unknown>
		}

		expect(output.datasworn_version).toBe(DATASWORN_SCHEMA_VERSION)
		expect(output.oracles).toEqual({})
		expect(output.moves).toEqual({})
		expect(output.assets).toEqual({})
		expect(output.truths).toEqual({})
	})

	test('materializes YAML aliases before assigning IDs', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-yaml-'))
		const sourceDir = path.join(workDir, 'source')
		const outDir = path.join(workDir, 'out')
		await mkdir(sourceDir, { recursive: true })

		await writeFile(
			path.join(sourceDir, 'ruleset.yaml'),
			`_id: fixture
type: ruleset
datasworn_version: "0.1.0"
title: Fixture
authors:
  - name: Datasworn Community
date: 2026-01-01
url: https://example.com
license: https://opensource.org/licenses/MIT
rules:
  stats: {}
  condition_meters: {}
  impacts: {}
  special_tracks: {}
  position:
    label: initiative
    states:
      reactive:
        label: Your foe has initiative
      proactive:
        label: You have initiative
    order: [reactive, proactive]
  momentum: {}
  tags: {}
oracles:
  fixture:
    name: Fixture Oracles
    type: oracle_collection
    oracle_type: tables
    _source: &Source
      authors:
        - name: Datasworn Community
      title: Fixture
      license: https://opensource.org/licenses/MIT
      url: https://example.com
      date: 2026-01-01
    contents:
      first:
        name: First
        type: oracle_rollable
        oracle_type: table_text
        # 1d1 so the single shared row covers the whole range. This fixture
        # is about YAML alias materialization, not roll ranges; with the
        # default 1d100 a lone 1-1 row leaves 2..100 unreachable.
        dice: '1d1'
        _source: *Source
        rows:
          - &SharedRow
            roll: { min: 1, max: 1 }
            text: Shared
      second:
        name: Second
        type: oracle_rollable
        oracle_type: table_text
        # 1d1 so the single shared row covers the whole range. This fixture
        # is about YAML alias materialization, not roll ranges; with the
        # default 1d100 a lone 1-1 row leaves 2..100 unreachable.
        dice: '1d1'
        _source: *Source
        rows:
          - *SharedRow
`
		)

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'ruleset',
			source: sourceDir,
			outDir
		})
		const output = JSON.parse(
			await readFile(result.outFile, 'utf8')
		) as Datasworn.RulesPackage
		const fixtureOracles = output.oracles.fixture
		if (fixtureOracles.type !== 'oracle_collection')
			throw new Error('Expected oracle collection')
		const first = fixtureOracles.contents.first
		const second = fixtureOracles.contents.second
		if (first.type !== 'oracle_rollable' || second.type !== 'oracle_rollable')
			throw new Error('Expected rollable oracles')

		expect(first.rows[0]._id).toBe('oracle_rollable.row:fixture/fixture/first.0')
		expect(second.rows[0]._id).toBe('oracle_rollable.row:fixture/fixture/second.0')
	})
})

async function writeMinimalRuleset(
	sourceDir: string,
	id: string,
	extra: Record<string, unknown> = {}
) {
	await mkdir(sourceDir, { recursive: true })
	await writeFile(
		path.join(sourceDir, 'ruleset.json'),
		`${JSON.stringify({
			_id: id,
			type: 'ruleset',
			datasworn_version: DATASWORN_SCHEMA_VERSION,
			title: id,
			authors: [
				{
					name: 'Datasworn Community'
				}
			],
			date: '2026-01-01',
			url: 'https://example.com',
			license: 'https://opensource.org/licenses/MIT',
			oracles: {},
			moves: {},
			assets: {},
			truths: {},
			rules: {
				stats: {},
				condition_meters: {},
				impacts: {},
				special_tracks: {},
				position: {
					label: 'initiative',
					states: {
						reactive: { label: 'Your foe has initiative' },
						proactive: { label: 'You have initiative' }
					},
					order: ['reactive', 'proactive']
				},
				momentum: {},
				tags: {}
			},
			...extra
		})}\n`
	)
}

const sourceInfo = {
	title: 'Fixture',
	authors: [{ name: 'Datasworn Community' }],
	date: '2026-01-01',
	url: 'https://example.com',
	license: 'https://opensource.org/licenses/MIT'
}

function inMemoryRuleset(
	extra: Record<string, unknown> = {}
): DataswornSource.RulesPackage {
	return {
		_id: 'fixture',
		type: 'ruleset',
		datasworn_version: DATASWORN_SCHEMA_VERSION,
		...sourceInfo,
		oracles: {},
		moves: {},
		assets: {},
		truths: {},
		rules: {
			stats: {},
			condition_meters: {},
			impacts: {},
			special_tracks: {},
			position: {
				label: 'initiative',
				states: {
					reactive: { label: 'Your foe has initiative' },
					proactive: { label: 'You have initiative' }
				},
				order: ['reactive', 'proactive']
			},
			momentum: {},
			tags: {}
		},
		...extra
	} as DataswornSource.RulesPackage
}

async function writeMinimalExpansion(
	sourceDir: string,
	id: string,
	ruleset: string,
	extra: Record<string, unknown> = {}
) {
	await mkdir(sourceDir, { recursive: true })
	await writeFile(
		path.join(sourceDir, 'expansion.json'),
		`${JSON.stringify({
			_id: id,
			type: 'expansion',
			ruleset,
			datasworn_version: DATASWORN_SCHEMA_VERSION,
			title: id,
			authors: [
				{
					name: 'Datasworn Community'
				}
			],
			date: '2026-01-01',
			url: 'https://example.com',
			license: 'https://opensource.org/licenses/MIT',
			oracles: {},
			moves: {},
			assets: {},
			truths: {},
			...extra
		})}\n`
	)
}

describe('buildContentPackages', () => {
	test('rejects a config ID that is not a Datasworn package ID', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-content-'))
		const sourceDir = path.join(workDir, 'source', 'base')
		await writeMinimalRuleset(sourceDir, 'base')

		await expect(
			buildContentPackages({
				outDir: path.join(workDir, 'datasworn'),
				packageOutDir: path.join(workDir, 'packages'),
				repository,
				packages: [
					{
						id: 'base-invalid',
						type: 'ruleset',
						source: sourceDir,
						packageName: '@datasworn-community/base',
						schemaLine
					}
				]
			})
		).rejects.toThrow(
			'base-invalid: package ID must match /^[a-z][a-z0-9_]*$/'
		)
	})

	test('generates typed ruleset exports using the Datasworn package ID', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-content-'))
		const sourceDir = path.join(workDir, 'source', 'base')
		const packageOutDir = path.join(workDir, 'packages')
		await writeMinimalRuleset(sourceDir, 'base')

		await buildContentPackages({
			outDir: path.join(workDir, 'datasworn'),
			packageOutDir,
			repository,
			packages: [
				{
					id: 'base',
					type: 'ruleset',
					source: sourceDir,
					packageName: '@datasworn-community/base',
					schemaLine
				}
			]
		})

		const packageDir = path.join(packageOutDir, 'base')
		expect({
			indexJs: await readFile(path.join(packageDir, 'index.js'), 'utf8'),
			declaration: await readFile(path.join(packageDir, 'index.d.ts'), 'utf8')
		}).toEqual({
			indexJs:
				"import data from './json/base.json' with { type: 'json' }\n\nexport { data, data as base }\nexport default data\n",
			declaration:
				"import type { Datasworn } from '@datasworn-community/core'\n\ndeclare const data: Datasworn.Ruleset\nexport { data, data as base }\nexport default data\n"
		})
	})

	test('generates typed expansion exports using the Datasworn package ID', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-content-'))
		const baseSource = path.join(workDir, 'source', 'base')
		const expansionSource = path.join(workDir, 'source', 'sundered_isles')
		const packageOutDir = path.join(workDir, 'packages')
		await writeMinimalRuleset(baseSource, 'base')
		await writeMinimalExpansion(expansionSource, 'sundered_isles', 'base')

		await buildContentPackages({
			outDir: path.join(workDir, 'datasworn'),
			packageOutDir,
			repository,
			packages: [
				{
					id: 'base',
					type: 'ruleset',
					source: baseSource,
					packageName: '@datasworn-community/base',
					schemaLine
				},
				{
					id: 'sundered_isles',
					type: 'expansion',
					source: expansionSource,
					packageName: '@datasworn-community/sundered-isles',
					schemaLine,
					dependencies: ['base']
				}
			]
		})

		const packageDir = path.join(packageOutDir, 'sundered_isles')
		expect({
			indexJs: await readFile(path.join(packageDir, 'index.js'), 'utf8'),
			declaration: await readFile(path.join(packageDir, 'index.d.ts'), 'utf8')
		}).toEqual({
			indexJs:
				"import data from './json/sundered_isles.json' with { type: 'json' }\n\nexport { data, data as sundered_isles }\nexport default data\n",
			declaration:
				"import type { Datasworn } from '@datasworn-community/core'\n\ndeclare const data: Datasworn.Expansion\nexport { data, data as sundered_isles }\nexport default data\n"
		})
	})

	test('builds packages in dependency order and writes publishable artifacts', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-content-'))
		const baseSource = path.join(workDir, 'source', 'base')
		const expansionSource = path.join(workDir, 'source', 'expansion')
		const assetSource = path.join(workDir, 'assets', 'icons')
		const migrationSource = path.join(workDir, 'migration', 'expansion')
		const outDir = path.join(workDir, 'datasworn')
		const publicJsonOutDir = path.join(workDir, 'generated-datasworn')
		const packageOutDir = path.join(workDir, 'packages')
		await writeMinimalRuleset(baseSource, 'base')
		await writeMinimalRuleset(expansionSource, 'expansion')
		await mkdir(assetSource, { recursive: true })
		await mkdir(path.join(migrationSource, '0.1.0'), { recursive: true })
		await writeFile(path.join(assetSource, 'icon.svg'), '<svg />\n')
		await writeFile(
			path.join(migrationSource, '0.1.0', 'id_map.json'),
			'{"old/id":"new:id"}\n'
		)

		const result = await buildContentPackages({
			outDir,
			publicJsonOutDir,
			packageOutDir,
			repository,
			packages: [
				{
					id: 'expansion',
					type: 'ruleset',
					source: expansionSource,
					packageName: '@datasworn-community/expansion',
					schemaLine,
					version: `${schemaLine}.4`,
					dependencies: ['base'],
					assets: [assetSource],
					migration: [migrationSource]
				},
				{
					id: 'base',
					type: 'ruleset',
					source: baseSource,
					packageName: '@datasworn-community/base',
					schemaLine,
					version: `${schemaLine}.3`
				}
			]
		})

		expect(result.buildOrder).toEqual(['base', 'expansion'])

		const expansionPackage = JSON.parse(
			await readFile(
				path.join(packageOutDir, 'expansion', 'package.json'),
				'utf8'
			)
		) as {
			version: string
			dependencies: Record<string, string>
			exports: Record<string, unknown>
			files: string[]
			repository: typeof repository
		}
		const expansionIndex = await readFile(
			path.join(packageOutDir, 'expansion', 'index.js'),
			'utf8'
		)
		const expansionAsset = await readFile(
			path.join(packageOutDir, 'expansion', 'icons', 'icon.svg'),
			'utf8'
		)
		const expansionMigrationMap = await readFile(
			path.join(
				packageOutDir,
				'expansion',
				'migration',
				'0.1.0',
				'id_map.json'
			),
			'utf8'
		)
		const generatedExpansion = JSON.parse(
			await readFile(path.join(publicJsonOutDir, 'expansion.json'), 'utf8')
		) as Datasworn.RulesPackage
		const generatedManifest = JSON.parse(
			await readFile(path.join(publicJsonOutDir, 'manifest.json'), 'utf8')
		) as {
			datasworn_version: string
			packages: Record<
				string,
				{
					schemaLine: string
					packageName: string
					path: string
					dependencies?: string[]
				}
			>
		}
		const generatedReadme = await readFile(
			path.join(publicJsonOutDir, 'README.md'),
			'utf8'
		)

		expect(expansionPackage.version).toBe(`${schemaLine}.4`)
		expect(expansionPackage.dependencies).toMatchObject({
			'@datasworn-community/base': `^${schemaLine}.0`,
			'@datasworn-community/core': `^${schemaLine}.0`
		})
		expect(expansionPackage.files).toContain('icons')
		expect(expansionPackage.files).toContain('migration')
		expect(expansionPackage.exports).toMatchObject({
			'./icons/*': './icons/*',
			'./migration/*': './migration/*'
		})
		expect(expansionPackage.repository).toEqual(repository)
		expect(expansionIndex).toContain("./json/expansion.json")
		expect(expansionAsset).toBe('<svg />\n')
		expect(expansionMigrationMap).toBe('{"old/id":"new:id"}\n')
		expect(generatedExpansion._id).toBe('expansion')
		expect(generatedManifest.datasworn_version).toBe(DATASWORN_SCHEMA_VERSION)
		expect(Object.keys(generatedManifest.packages)).toEqual(['base', 'expansion'])
		expect(generatedManifest.packages.expansion).toMatchObject({
			schemaLine,
			packageName: '@datasworn-community/expansion',
			path: 'expansion.json',
			dependencies: ['base']
		})
		expect(generatedReadme).toContain('Do not edit these files by hand.')
	})

	test('writes the fields that list a ruleset to metadata.json', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-content-'))
		const sourceDir = path.join(workDir, 'source', 'base')
		const packageOutDir = path.join(workDir, 'packages')
		await writeMinimalRuleset(sourceDir, 'base', {
			title: 'Base: The Long Title',
			short_title: 'Base',
			truths: {
				origin: {
					name: 'Origin',
					type: 'truth',
					dice: '1d100',
					_source: sourceInfo,
					options: []
				}
			},
			worlds: {
				first: {
					name: 'The First World',
					type: 'world',
					_source: sourceInfo,
					truths: ['truth:base/origin']
				}
			}
		})

		await buildContentPackages({
			outDir: path.join(workDir, 'datasworn'),
			packageOutDir,
			repository,
			packages: [
				{
					id: 'base',
					type: 'ruleset',
					source: sourceDir,
					packageName: '@datasworn-community/base',
					schemaLine,
					optionalDependencies: ['extra'],
					publishDependencies: [
						{
							id: 'extra',
							packageName: '@datasworn-community/extra',
							schemaLine
						}
					]
				}
			]
		})

		const metadataText = await readFile(
			path.join(packageOutDir, 'base', 'metadata.json'),
			'utf8'
		)
		const metadata = JSON.parse(metadataText) as PackageMetadata

		expect(metadata).toEqual({
			_id: 'base',
			type: 'ruleset',
			datasworn_version: DATASWORN_SCHEMA_VERSION,
			title: 'Base: The Long Title',
			short_title: 'Base',
			authors: [{ name: 'Datasworn Community' }],
			license: 'https://opensource.org/licenses/MIT',
			url: 'https://example.com',
			date: '2026-01-01',
			expansion_dependencies: { optional: ['extra'] },
			worlds: {
				first: { _id: 'world:base/first', name: 'The First World' }
			}
		})
		expect(Object.keys(metadata)).toEqual([
			'_id',
			'type',
			'datasworn_version',
			'title',
			'short_title',
			'authors',
			'license',
			'url',
			'date',
			'expansion_dependencies',
			'worlds'
		])
		expect(metadataText.endsWith('}\n')).toBe(true)
	})

	test('names the ruleset in an expansion\'s metadata.json and leaves out fields the package lacks', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-content-'))
		const baseSource = path.join(workDir, 'source', 'base')
		const expansionSource = path.join(workDir, 'source', 'addon')
		const packageOutDir = path.join(workDir, 'packages')
		await writeMinimalRuleset(baseSource, 'base')
		await writeMinimalExpansion(expansionSource, 'addon', 'base')

		await buildContentPackages({
			outDir: path.join(workDir, 'datasworn'),
			packageOutDir,
			repository,
			packages: [
				{
					id: 'base',
					type: 'ruleset',
					source: baseSource,
					packageName: '@datasworn-community/base',
					schemaLine
				},
				{
					id: 'addon',
					type: 'expansion',
					source: expansionSource,
					packageName: '@datasworn-community/addon',
					schemaLine,
					dependencies: ['base']
				}
			]
		})

		const metadata = JSON.parse(
			await readFile(path.join(packageOutDir, 'addon', 'metadata.json'), 'utf8')
		) as PackageMetadata

		expect(metadata).toEqual({
			_id: 'addon',
			type: 'expansion',
			ruleset: 'base',
			datasworn_version: DATASWORN_SCHEMA_VERSION,
			title: 'addon',
			authors: [{ name: 'Datasworn Community' }],
			license: 'https://opensource.org/licenses/MIT',
			url: 'https://example.com',
			date: '2026-01-01'
		})
	})

	test('takes the metadata.json license from the package JSON, not the build config', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-content-'))
		const sourceDir = path.join(workDir, 'source', 'base')
		const packageOutDir = path.join(workDir, 'packages')
		await writeMinimalRuleset(sourceDir, 'base', {
			license: 'https://creativecommons.org/licenses/by/4.0'
		})

		await buildContentPackages({
			outDir: path.join(workDir, 'datasworn'),
			packageOutDir,
			repository,
			packages: [
				{
					id: 'base',
					type: 'ruleset',
					source: sourceDir,
					packageName: '@datasworn-community/base',
					schemaLine,
					license: 'CC-BY-NC-SA-4.0'
				}
			]
		})

		const packageDir = path.join(packageOutDir, 'base')
		const metadata = JSON.parse(
			await readFile(path.join(packageDir, 'metadata.json'), 'utf8')
		) as PackageMetadata
		const builtPackage = JSON.parse(
			await readFile(path.join(packageDir, 'json', 'base.json'), 'utf8')
		) as Datasworn.RulesPackage

		expect(metadata.license).toBe('https://creativecommons.org/licenses/by/4.0')
		expect(metadata.license).toBe(builtPackage.license)
	})

	test('exports the metadata as a typed ./metadata module and as ./metadata.json', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-content-'))
		const baseSource = path.join(workDir, 'source', 'base')
		const expansionSource = path.join(workDir, 'source', 'addon')
		const packageOutDir = path.join(workDir, 'packages')
		await writeMinimalRuleset(baseSource, 'base')
		await writeMinimalExpansion(expansionSource, 'addon', 'base')

		await buildContentPackages({
			outDir: path.join(workDir, 'datasworn'),
			packageOutDir,
			repository,
			packages: [
				{
					id: 'base',
					type: 'ruleset',
					source: baseSource,
					packageName: '@datasworn-community/base',
					schemaLine
				},
				{
					id: 'addon',
					type: 'expansion',
					source: expansionSource,
					packageName: '@datasworn-community/addon',
					schemaLine,
					dependencies: ['base']
				}
			]
		})

		const packageJson = JSON.parse(
			await readFile(path.join(packageOutDir, 'base', 'package.json'), 'utf8')
		) as { exports: Record<string, unknown>; files: string[] }

		const metadataModule = (await import(
			path.join(packageOutDir, 'addon', 'metadata.js')
		)) as { default: PackageMetadata; metadata: PackageMetadata }
		const metadataJson = JSON.parse(
			await readFile(path.join(packageOutDir, 'addon', 'metadata.json'), 'utf8')
		) as PackageMetadata

		expect(packageJson.exports['./metadata']).toEqual({
			types: './metadata.d.ts',
			default: './metadata.js'
		})
		expect(packageJson.exports['./metadata.json']).toBe('./metadata.json')
		expect(packageJson.files).toEqual(
			expect.arrayContaining(['metadata.js', 'metadata.d.ts', 'metadata.json'])
		)
		expect(metadataModule.default).toEqual(metadataJson)
		expect(metadataModule.metadata).toBe(metadataModule.default)
		expect({
			ruleset: await readFile(
				path.join(packageOutDir, 'base', 'metadata.d.ts'),
				'utf8'
			),
			expansion: await readFile(
				path.join(packageOutDir, 'addon', 'metadata.d.ts'),
				'utf8'
			)
		}).toEqual({
			ruleset:
				"import type { RulesetMetadata } from '@datasworn-community/core'\n\ndeclare const metadata: RulesetMetadata\nexport { metadata }\nexport default metadata\n",
			expansion:
				"import type { ExpansionMetadata } from '@datasworn-community/core'\n\ndeclare const metadata: ExpansionMetadata\nexport { metadata }\nexport default metadata\n"
		})
	})

	test('requires repository metadata for generated package manifests', async () => {
		await expect(
			buildContentPackages({
				packages: []
			} as any)
		).rejects.toThrow('Multi-package content build config requires repository')
	})

	test('validates optional in-repo references against the full package tree', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-content-'))
		const baseSource = path.join(workDir, 'source', 'base')
		const expansionSource = path.join(workDir, 'source', 'expansion')

		await writeMinimalRuleset(baseSource, 'base', {
			description: 'Optional reference to [the relic](datasworn:rarity:expansion/relic).'
		})
		await writeMinimalRuleset(expansionSource, 'expansion', {
			assets: {
				path: {
					name: 'Path Assets',
					type: 'asset_collection',
					_source: {
						title: 'Fixture',
						authors: [{ name: 'Datasworn Community' }],
						date: '2026-01-01',
						url: 'https://example.com',
						license: 'https://opensource.org/licenses/MIT'
					},
					contents: {
						relic_bearer: {
							name: 'Relic Bearer',
							type: 'asset',
							category: 'Path',
							_source: {
								title: 'Fixture',
								authors: [{ name: 'Datasworn Community' }],
								date: '2026-01-01',
								url: 'https://example.com',
								license: 'https://opensource.org/licenses/MIT'
							},
							abilities: [
								{
									text: 'You carry a relic.'
								}
							]
						}
					}
				},
			},
			rarities: {
				relic: {
					name: 'Relic',
					type: 'rarity',
					_source: {
						title: 'Fixture',
						authors: [{ name: 'Datasworn Community' }],
						date: '2026-01-01',
						url: 'https://example.com',
						license: 'https://opensource.org/licenses/MIT'
					},
					asset: 'asset:expansion/path/relic_bearer',
					description: 'A relic.'
				}
			}
		})

		const result = await buildContentPackages({
			outDir: path.join(workDir, 'datasworn'),
			packageOutDir: path.join(workDir, 'packages'),
			repository,
			packages: [
				{
					id: 'expansion',
					type: 'ruleset',
					source: expansionSource,
					packageName: '@datasworn-community/expansion',
					schemaLine,
					dependencies: ['base']
				},
				{
					id: 'base',
					type: 'ruleset',
					source: baseSource,
					packageName: '@datasworn-community/base',
					schemaLine
				}
			]
		})

		expect(result.buildOrder).toEqual(['base', 'expansion'])
	})
})

describe('combineIdMaps', () => {
	test('chains a rename through later maps', () => {
		expect(
			combineIdMaps([{ a: 'b' }, { b: 'c' }, { c: 'd' }])
		).toEqual({ a: 'd', b: 'd', c: 'd' })
	})

	test('keeps entries that later maps do not touch', () => {
		expect(combineIdMaps([{ a: 'b' }, { x: 'y' }])).toEqual({ a: 'b', x: 'y' })
	})

	test('maps an ID to null when a later map removes its target', () => {
		expect(combineIdMaps([{ a: 'b', gone: null }, { b: null }])).toEqual({
			a: null,
			gone: null,
			b: null
		})
	})

	test('uses the later map when two maps have the same old ID', () => {
		expect(combineIdMaps([{ a: 'b' }, { a: 'c' }])).toEqual({ a: 'c' })
	})

	test('returns an empty map when there are no maps', () => {
		expect(combineIdMaps([])).toEqual({})
	})
})

describe('buildContentPackages migration module', () => {
	async function buildWithMigrations(
		idMaps: Record<string, Record<string, string | null>>
	) {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-content-'))
		const sourceDir = path.join(workDir, 'source', 'base')
		const migrationSource = path.join(workDir, 'migration', 'base')
		const packageOutDir = path.join(workDir, 'packages')
		await writeMinimalRuleset(sourceDir, 'base')
		for (const [version, idMap] of Object.entries(idMaps)) {
			await mkdir(path.join(migrationSource, version), { recursive: true })
			await writeFile(
				path.join(migrationSource, version, 'id_map.json'),
				JSON.stringify(idMap)
			)
		}

		await buildContentPackages({
			outDir: path.join(workDir, 'datasworn'),
			packageOutDir,
			repository,
			packages: [
				{
					id: 'base',
					type: 'ruleset',
					source: sourceDir,
					packageName: '@datasworn-community/base',
					schemaLine,
					...(Object.keys(idMaps).length > 0
						? { migration: [migrationSource] }
						: {})
				}
			]
		})

		return path.join(packageOutDir, 'base')
	}

	async function importIdMap(packageDir: string) {
		return (await import(path.join(packageDir, 'migration', 'index.js'))) as {
			default: Record<string, string | null>
			idMap: Record<string, string | null>
		}
	}

	test('combines the ID maps of every version, oldest first', async () => {
		const packageDir = await buildWithMigrations({
			'0.10.0': { 'move:base/second': 'move:base/third' },
			'0.2.0': { 'base/moves/first': 'move:base/second', 'base/old': null }
		})

		const { default: idMap } = await importIdMap(packageDir)

		expect(idMap).toEqual({
			'base/moves/first': 'move:base/third',
			'base/old': null,
			'move:base/second': 'move:base/third'
		})
	})

	test('exports the combined map as a typed ./migration module and as JSON', async () => {
		const packageDir = await buildWithMigrations({
			'0.1.0': { 'base/moves/first': 'move:base/first' }
		})

		const packageJson = JSON.parse(
			await readFile(path.join(packageDir, 'package.json'), 'utf8')
		) as { exports: Record<string, unknown>; files: string[] }
		const idMapModule = await importIdMap(packageDir)

		expect(packageJson.exports['./migration']).toEqual({
			types: './migration/index.d.ts',
			default: './migration/index.js'
		})
		expect(packageJson.exports['./migration/*']).toBe('./migration/*')
		expect(packageJson.files).toContain('migration')
		expect(idMapModule.idMap).toBe(idMapModule.default)
		expect(
			JSON.parse(
				await readFile(path.join(packageDir, 'migration', 'id_map.json'), 'utf8')
			)
		).toEqual(idMapModule.default)
		expect(
			await readFile(path.join(packageDir, 'migration', 'index.d.ts'), 'utf8')
		).toBe(
			"import type { Migrations } from '@datasworn-community/core'\n\ndeclare const idMap: Migrations.ReplacementMapData\nexport { idMap }\nexport default idMap\n"
		)
	})

	test('keeps each version\'s own ID map beside the combined one', async () => {
		const packageDir = await buildWithMigrations({
			'0.1.0': { 'base/moves/first': 'move:base/first' }
		})

		expect(
			JSON.parse(
				await readFile(
					path.join(packageDir, 'migration', '0.1.0', 'id_map.json'),
					'utf8'
				)
			)
		).toEqual({ 'base/moves/first': 'move:base/first' })
	})

	test('exports an empty map from a package with no migration directories', async () => {
		const packageDir = await buildWithMigrations({})

		const packageJson = JSON.parse(
			await readFile(path.join(packageDir, 'package.json'), 'utf8')
		) as { exports: Record<string, unknown>; files: string[] }
		const { default: idMap } = await importIdMap(packageDir)

		expect(idMap).toEqual({})
		expect(packageJson.exports['./migration']).toEqual({
			types: './migration/index.d.ts',
			default: './migration/index.js'
		})
		expect(packageJson.files).toContain('migration')
	})
})

describe('extractIdRefs', () => {
	test('collects ID references from reference fields', () => {
		const refs = extractIdRefs({
			oracle: 'oracle_rollable:classic/action',
			nested: { enhances: ['move:delve/secret_of_the_site'] }
		})

		expect([...refs].sort()).toEqual([
			'move:delve/secret_of_the_site',
			'oracle_rollable:classic/action'
		])
	})

	test('extracts IDs embedded in markdown links and macros', () => {
		const refs = extractIdRefs({
			text: 'Roll [the action oracle](datasworn:oracle_rollable:classic/action) then {{table>oracle_rollable:classic/theme}}.'
		})

		expect(refs.has('oracle_rollable:classic/action')).toBe(true)
		expect(refs.has('oracle_rollable:classic/theme')).toBe(true)
	})

	test('ignores own _id, plain-text/url fields, and non-ID strings', () => {
		const refs = extractIdRefs({
			_id: 'oracle_rollable:classic/action',
			name: 'oracle_rollable:classic/action',
			url: 'https://example.com/a:b/c',
			label: 'Pick one',
			summary: 'No identifiers here.'
		})

		expect(refs.size).toBe(0)
	})
})

describe('validateIdRefs (cross-package preloading)', () => {
	// A minimal traversable tree: a `rarity` is a non-collectable node at
	// `rarities.<key>`, addressable as `rarity:base/relic`.
	const dependency = {
		_id: 'base',
		type: 'ruleset',
		rarities: { relic: { _id: 'rarity:base/relic' } }
	} as unknown as Datasworn.RulesPackage
	const referencing = {
		description: 'See [the relic](datasworn:rarity:base/relic).'
	}

	test('references resolve when the dependency package is in the tree', () => {
		const report = validateIdRefs(referencing, { base: dependency })

		expect([...report.valid]).toEqual(['rarity:base/relic'])
		expect(report.unreachable.size).toBe(0)
		expect(report.invalid.size).toBe(0)
	})

	test('references are unreachable without the dependency', () => {
		const report = validateIdRefs(referencing, {})

		expect(report.unreachable.has('rarity:base/relic')).toBe(true)
		expect(report.valid.size).toBe(0)
	})
})

describe('expansion_dependencies schema', () => {
	test('keeps an expansion\'s required and optional expansions in the built package', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalExpansion(sourceDir, 'fixture', 'base', {
			expansion_dependencies: { required: ['delve'], optional: ['lodestar'] }
		})

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'expansion',
			source: sourceDir,
			outDir: path.join(workDir, 'out')
		})

		expect(result.data.expansion_dependencies).toEqual({
			required: ['delve'],
			optional: ['lodestar']
		})
	})

	test('accepts an empty expansion_dependencies object', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalExpansion(sourceDir, 'fixture', 'base', {
			expansion_dependencies: {}
		})

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'expansion',
			source: sourceDir,
			outDir: path.join(workDir, 'out')
		})

		expect(result.data.expansion_dependencies).toEqual({})
	})

	test('leaves expansion_dependencies out when the source omits it', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalExpansion(sourceDir, 'fixture', 'base')

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'expansion',
			source: sourceDir,
			outDir: path.join(workDir, 'out')
		})

		expect(result.data).not.toHaveProperty('expansion_dependencies')
	})

	test('keeps a ruleset\'s optional expansions in the built package', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalRuleset(sourceDir, 'fixture', {
			expansion_dependencies: { optional: ['delve'] }
		})

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'ruleset',
			source: sourceDir,
			outDir: path.join(workDir, 'out')
		})

		expect(result.data.expansion_dependencies).toEqual({ optional: ['delve'] })
	})

	test('rejects required expansions on a ruleset', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalRuleset(sourceDir, 'fixture', {
			expansion_dependencies: { required: ['delve'] }
		})

		await expect(
			buildRulesPackage({
				id: 'fixture',
				type: 'ruleset',
				source: sourceDir,
				outDir: path.join(workDir, 'out')
			})
		).rejects.toThrow('source validation failed')
	})

	test('rejects an unknown key in expansion_dependencies', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalExpansion(sourceDir, 'fixture', 'base', {
			expansion_dependencies: { requires: ['delve'] }
		})

		await expect(
			buildRulesPackage({
				id: 'fixture',
				type: 'expansion',
				source: sourceDir,
				outDir: path.join(workDir, 'out')
			})
		).rejects.toThrow('source validation failed')
	})

	test('rejects a listed expansion that is not a package ID', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalExpansion(sourceDir, 'fixture', 'base', {
			expansion_dependencies: { optional: ['Not An Id'] }
		})

		await expect(
			buildRulesPackage({
				id: 'fixture',
				type: 'expansion',
				source: sourceDir,
				outDir: path.join(workDir, 'out')
			})
		).rejects.toThrow('source validation failed')
	})

	test('rejects the same expansion listed twice', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalExpansion(sourceDir, 'fixture', 'base', {
			expansion_dependencies: { required: ['delve', 'delve'] }
		})

		await expect(
			buildRulesPackage({
				id: 'fixture',
				type: 'expansion',
				source: sourceDir,
				outDir: path.join(workDir, 'out')
			})
		).rejects.toThrow('source validation failed')
	})
})

describe('short_title schema', () => {
	test('keeps a ruleset\'s short_title in the built package', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalRuleset(sourceDir, 'fixture', { short_title: 'Fixture' })

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'ruleset',
			source: sourceDir,
			outDir: path.join(workDir, 'out')
		})

		expect(result.data.short_title).toBe('Fixture')
	})

	test('keeps an expansion\'s short_title in the built package', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalExpansion(sourceDir, 'fixture', 'base', {
			short_title: 'Fixture'
		})

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'expansion',
			source: sourceDir,
			outDir: path.join(workDir, 'out')
		})

		expect(result.data.short_title).toBe('Fixture')
	})

	test('leaves short_title out when the source omits it', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalRuleset(sourceDir, 'fixture')

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'ruleset',
			source: sourceDir,
			outDir: path.join(workDir, 'out')
		})

		expect('short_title' in result.data).toBe(false)
	})

	test('rejects a short_title that is not a string', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalRuleset(sourceDir, 'fixture', { short_title: 5 })

		await expect(
			buildRulesPackage({
				id: 'fixture',
				type: 'ruleset',
				source: sourceDir,
				outDir: path.join(workDir, 'out')
			})
		).rejects.toThrow()
	})
})

describe('expansion_dependencies from build config', () => {
	test('fills required with an expansion\'s dependencies other than its ruleset', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalExpansion(sourceDir, 'fixture', 'base')

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'expansion',
			source: sourceDir,
			outDir: path.join(workDir, 'out'),
			dependencies: ['base', 'delve']
		})

		expect(result.data.expansion_dependencies).toEqual({ required: ['delve'] })
	})

	test('fills optional from optionalDependencies', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalExpansion(sourceDir, 'fixture', 'base')

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'expansion',
			source: sourceDir,
			outDir: path.join(workDir, 'out'),
			dependencies: ['base'],
			optionalDependencies: ['lodestar']
		})

		expect(result.data.expansion_dependencies).toEqual({ optional: ['lodestar'] })
	})

	test('leaves the field out when an expansion depends only on its ruleset', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalExpansion(sourceDir, 'fixture', 'base')

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'expansion',
			source: sourceDir,
			outDir: path.join(workDir, 'out'),
			dependencies: ['base']
		})

		expect(result.data).not.toHaveProperty('expansion_dependencies')
	})

	test('does not turn a ruleset\'s dependencies into required expansions', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalRuleset(sourceDir, 'fixture')

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'ruleset',
			source: sourceDir,
			outDir: path.join(workDir, 'out'),
			dependencies: ['base'],
			optionalDependencies: ['delve']
		})

		expect(result.data.expansion_dependencies).toEqual({ optional: ['delve'] })
	})

	test('adds config dependencies to the lists the source declares', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalExpansion(sourceDir, 'fixture', 'base', {
			expansion_dependencies: { required: ['delve'], optional: ['lodestar'] }
		})

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'expansion',
			source: sourceDir,
			outDir: path.join(workDir, 'out'),
			dependencies: ['base', 'delve', 'giveaways'],
			optionalDependencies: ['lodestar', 'ironsmith']
		})

		expect(result.data.expansion_dependencies).toEqual({
			required: ['delve', 'giveaways'],
			optional: ['lodestar', 'ironsmith']
		})
	})

	test('rejects an expansion listed as both required and optional', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalExpansion(sourceDir, 'fixture', 'base')

		await expect(
			buildRulesPackage({
				id: 'fixture',
				type: 'expansion',
				source: sourceDir,
				outDir: path.join(workDir, 'out'),
				dependencies: ['base', 'delve'],
				optionalDependencies: ['delve']
			})
		).rejects.toThrow(
			'fixture: delve listed as both a required and an optional expansion dependency'
		)
	})

	test('publishes optional dependencies as optional peer dependencies', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-content-'))
		const baseSource = path.join(workDir, 'source', 'base')
		const delveSource = path.join(workDir, 'source', 'delve')
		const publicJsonOutDir = path.join(workDir, 'generated-datasworn')
		const packageOutDir = path.join(workDir, 'packages')
		await writeMinimalRuleset(baseSource, 'base')
		await writeMinimalExpansion(delveSource, 'delve', 'base')

		await buildContentPackages({
			outDir: path.join(workDir, 'datasworn'),
			publicJsonOutDir,
			packageOutDir,
			repository,
			packages: [
				{
					id: 'base',
					type: 'ruleset',
					source: baseSource,
					packageName: '@datasworn-community/base',
					schemaLine,
					optionalDependencies: ['delve']
				},
				{
					id: 'delve',
					type: 'expansion',
					source: delveSource,
					packageName: '@datasworn-community/delve',
					schemaLine,
					dependencies: ['base']
				}
			]
		})

		const basePackage = JSON.parse(
			await readFile(path.join(packageOutDir, 'base', 'package.json'), 'utf8')
		) as Record<string, unknown>
		const baseJson = JSON.parse(
			await readFile(path.join(publicJsonOutDir, 'base.json'), 'utf8')
		) as Datasworn.Ruleset
		const manifest = JSON.parse(
			await readFile(path.join(publicJsonOutDir, 'manifest.json'), 'utf8')
		) as { packages: Record<string, { optionalDependencies?: string[] }> }

		expect(basePackage.dependencies).toEqual({
			'@datasworn-community/core': `^${schemaLine}.0`
		})
		expect(basePackage.peerDependencies).toEqual({
			'@datasworn-community/delve': `^${schemaLine}.0`
		})
		expect(basePackage.peerDependenciesMeta).toEqual({
			'@datasworn-community/delve': { optional: true }
		})
		expect(baseJson.expansion_dependencies).toEqual({ optional: ['delve'] })
		expect(manifest.packages.base?.optionalDependencies).toEqual(['delve'])
	})

	test('builds when an optional dependency outside the repo is not installed', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-content-'))
		const baseSource = path.join(workDir, 'source', 'base')
		const packageOutDir = path.join(workDir, 'packages')
		await writeMinimalRuleset(baseSource, 'base')

		await buildContentPackages({
			outDir: path.join(workDir, 'datasworn'),
			packageOutDir,
			repository,
			packages: [
				{
					id: 'base',
					type: 'ruleset',
					source: baseSource,
					packageName: '@datasworn-community/base',
					schemaLine,
					optionalDependencies: ['not_installed'],
					publishDependencies: [
						{
							id: 'not_installed',
							packageName: '@datasworn-community/not-installed',
							schemaLine
						}
					]
				}
			]
		})

		const basePackage = JSON.parse(
			await readFile(path.join(packageOutDir, 'base', 'package.json'), 'utf8')
		) as Record<string, unknown>

		expect(basePackage.peerDependenciesMeta).toEqual({
			'@datasworn-community/not-installed': { optional: true }
		})
	})

	test('rejects an optional dependency with no package metadata', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-content-'))
		const baseSource = path.join(workDir, 'source', 'base')
		await writeMinimalRuleset(baseSource, 'base')

		await expect(
			buildContentPackages({
				outDir: path.join(workDir, 'datasworn'),
				packageOutDir: path.join(workDir, 'packages'),
				repository,
				packages: [
					{
						id: 'base',
						type: 'ruleset',
						source: baseSource,
						packageName: '@datasworn-community/base',
						schemaLine,
						optionalDependencies: ['unknown']
					}
				]
			})
		).rejects.toThrow(
			'base: dependency unknown is neither built in this repo nor listed in publishDependencies'
		)
	})
})

function pathAssets(): Record<string, unknown> {
	return {
		path: {
			name: 'Path Assets',
			type: 'asset_collection',
			_source: sourceInfo,
			contents: {
				wayfinder: {
					name: 'Wayfinder',
					type: 'asset',
					category: 'Path',
					_source: sourceInfo,
					abilities: [{ text: 'You find the way.' }]
				}
			}
		}
	}
}

function linkTo(id: string): Record<string, unknown> {
	return { description: `See [the target](datasworn:${id}).` }
}

interface DependencyFixture {
	id: string
	type: 'ruleset' | 'expansion'
	ruleset?: string
	extra?: Record<string, unknown>
	dependencies?: string[]
	optionalDependencies?: string[]
}

async function buildDependencyFixtures(fixtures: DependencyFixture[]) {
	const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-content-'))
	const packages = []
	for (const fixture of fixtures) {
		const source = path.join(workDir, 'source', fixture.id)
		if (fixture.type === 'ruleset')
			await writeMinimalRuleset(source, fixture.id, fixture.extra)
		else
			await writeMinimalExpansion(
				source,
				fixture.id,
				fixture.ruleset ?? 'base',
				fixture.extra
			)
		packages.push({
			id: fixture.id,
			type: fixture.type,
			source,
			packageName: `@datasworn-community/${fixture.id.replaceAll('_', '-')}`,
			schemaLine,
			dependencies: fixture.dependencies,
			optionalDependencies: fixture.optionalDependencies
		})
	}

	return buildContentPackages({
		outDir: path.join(workDir, 'datasworn'),
		packageOutDir: path.join(workDir, 'packages'),
		repository,
		packages
	})
}

const baseRuleset: DependencyFixture = { id: 'base', type: 'ruleset' }
const delveExpansion: DependencyFixture = {
	id: 'delve',
	type: 'expansion',
	extra: { assets: pathAssets() },
	dependencies: ['base']
}

describe('expansion_dependencies checks', () => {
	test('builds when references point into a required expansion', async () => {
		const result = await buildDependencyFixtures([
			baseRuleset,
			delveExpansion,
			{
				id: 'ironsmith',
				type: 'expansion',
				extra: linkTo('asset:delve/path/wayfinder'),
				dependencies: ['base', 'delve']
			}
		])

		const ironsmith = result.results.find(({ config }) => config.id === 'ironsmith')
		expect(ironsmith?.data.expansion_dependencies).toEqual({ required: ['delve'] })
		expect(ironsmith?.warnings).toEqual([])
	})

	test('rejects a reference into an expansion that expansion_dependencies does not list', async () => {
		await expect(
			buildDependencyFixtures([
				baseRuleset,
				delveExpansion,
				{ id: 'lodestar', type: 'expansion', dependencies: ['base'] },
				{
					id: 'ironsmith',
					type: 'expansion',
					extra: linkTo('asset:delve/path/wayfinder'),
					dependencies: ['base', 'lodestar']
				}
			])
		).rejects.toThrow(
			"ironsmith: references delve, which expansion_dependencies doesn't list:\n  asset:delve/path/wayfinder"
		)
	})

	test('allows a wildcard package ID in a reference', async () => {
		const result = await buildDependencyFixtures([
			baseRuleset,
			delveExpansion,
			{ id: 'lodestar', type: 'expansion', dependencies: ['base'] },
			{
				id: 'ironsmith',
				type: 'expansion',
				extra: linkTo('asset:*/path/wayfinder'),
				dependencies: ['base', 'lodestar']
			}
		])

		expect(result.buildOrder).toContain('ironsmith')
	})

	test('warns, without failing, when a package without the field references another expansion', async () => {
		const result = await buildDependencyFixtures([
			baseRuleset,
			delveExpansion,
			{
				id: 'ironsmith',
				type: 'expansion',
				extra: linkTo('asset:delve/path/wayfinder'),
				dependencies: ['base']
			}
		])

		const ironsmith = result.results.find(({ config }) => config.id === 'ironsmith')
		expect(ironsmith?.data).not.toHaveProperty('expansion_dependencies')
		expect(ironsmith?.warnings).toEqual([
			'ironsmith: references delve without listing it in expansion_dependencies'
		])
	})

	test('builds a ruleset that lists an expansion it references as optional', async () => {
		const result = await buildDependencyFixtures([
			{
				id: 'base',
				type: 'ruleset',
				extra: linkTo('asset:delve/path/wayfinder'),
				optionalDependencies: ['delve']
			},
			delveExpansion
		])

		const base = result.results.find(({ config }) => config.id === 'base')
		expect(base?.data.expansion_dependencies).toEqual({ optional: ['delve'] })
		expect(base?.warnings).toEqual([])
	})

	test('rejects a listed package that is a ruleset', async () => {
		await expect(
			buildDependencyFixtures([
				baseRuleset,
				{ id: 'other', type: 'ruleset' },
				{
					id: 'ironsmith',
					type: 'expansion',
					dependencies: ['base', 'other']
				}
			])
		).rejects.toThrow(
			'ironsmith: expansion_dependencies lists other, which is a ruleset, not an expansion'
		)
	})

	test('rejects a listed expansion of another ruleset', async () => {
		await expect(
			buildDependencyFixtures([
				baseRuleset,
				{ id: 'starforged', type: 'ruleset' },
				{
					id: 'sundered_isles',
					type: 'expansion',
					ruleset: 'starforged',
					dependencies: ['starforged']
				},
				{
					id: 'ironsmith',
					type: 'expansion',
					dependencies: ['base', 'sundered_isles']
				}
			])
		).rejects.toThrow(
			'ironsmith: expansion_dependencies lists sundered_isles, which is an expansion of starforged, not of base'
		)
	})

	test('rejects a package that lists itself', async () => {
		await expect(
			buildDependencyFixtures([
				baseRuleset,
				{
					id: 'ironsmith',
					type: 'expansion',
					extra: { expansion_dependencies: { optional: ['ironsmith'] } },
					dependencies: ['base']
				}
			])
		).rejects.toThrow('ironsmith: expansion_dependencies lists the package itself')
	})

	test('allows a reference into an optional expansion that is not loaded', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalExpansion(sourceDir, 'ironsmith', 'base', {
			...linkTo('asset:lodestar/path/wayfinder'),
			expansion_dependencies: { optional: ['lodestar'] }
		})

		const result = await buildRulesPackage({
			id: 'ironsmith',
			type: 'expansion',
			source: sourceDir,
			outDir: path.join(workDir, 'out')
		})

		expect(result.idRefs.unreachable).toEqual(
			new Set(['asset:lodestar/path/wayfinder'])
		)
		expect(result.warnings).toEqual([])
	})

	test('rejects a reference that matches nothing in a loaded optional expansion', async () => {
		await expect(
			buildDependencyFixtures([
				baseRuleset,
				delveExpansion,
				{
					id: 'ironsmith',
					type: 'expansion',
					extra: linkTo('asset:delve/path/missing'),
					dependencies: ['base'],
					optionalDependencies: ['delve']
				}
			])
		).rejects.toThrow(
			'ironsmith: 1 unresolved ID reference(s):\n  asset:delve/path/missing'
		)
	})

	test('rejects a reference into a required expansion that is not loaded', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalExpansion(sourceDir, 'ironsmith', 'base', {
			...linkTo('asset:delve/path/wayfinder'),
			expansion_dependencies: { required: ['delve'] }
		})

		await expect(
			buildRulesPackage({
				id: 'ironsmith',
				type: 'expansion',
				source: sourceDir,
				outDir: path.join(workDir, 'out')
			})
		).rejects.toThrow(
			'ironsmith: 1 unresolved ID reference(s):\n  asset:delve/path/wayfinder'
		)
	})

	test('reports problems through the portable validator export', () => {
		const data = {
			_id: 'ironsmith',
			type: 'expansion',
			ruleset: 'base',
			description: 'See [the target](datasworn:asset:delve/path/wayfinder).',
			expansion_dependencies: { optional: ['lodestar'] }
		} as unknown as Datasworn.Expansion

		expect(validateExpansionDependencies(data, {})).toEqual({
			errors: [
				"ironsmith: references delve, which expansion_dependencies doesn't list:\n  asset:delve/path/wayfinder"
			],
			warnings: []
		})
	})
})

describe('ruleset rules schema', () => {
	const position = {
		label: 'position',
		states: {
			reactive: { label: 'In a Bad Spot' },
			proactive: { label: 'In Control' }
		},
		order: ['reactive', 'proactive']
	}
	const baseRules = {
		stats: {},
		condition_meters: {},
		impacts: {},
		special_tracks: {},
		position,
		momentum: {},
		tags: {}
	}

	async function buildRuleset(rules: Record<string, unknown>) {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalRuleset(sourceDir, 'fixture', { rules })

		return await buildRulesPackage({
			id: 'fixture',
			type: 'ruleset',
			source: sourceDir,
			outDir: path.join(workDir, 'out')
		})
	}

	test('fills the standard values that a momentum rule omits', async () => {
		const result = await buildRuleset(baseRules)

		expect(result.data.rules?.momentum).toEqual({
			label: 'momentum',
			min: -6,
			max: 10,
			default_reset: 2,
			starting_value: 2,
			impact_max_penalty: 1,
			impact_reset_penalty: 1
		})
	})

	test('keeps the momentum values a ruleset declares', async () => {
		const result = await buildRuleset({
			...baseRules,
			momentum: { label: 'focus', min: -4, max: 8, impact_reset_penalty: 2 }
		})

		expect(result.data.rules?.momentum).toEqual({
			label: 'focus',
			min: -4,
			max: 8,
			default_reset: 2,
			starting_value: 2,
			impact_max_penalty: 1,
			impact_reset_penalty: 2
		})
	})

	test('gives a ruleset empty tracks and challenge ranks when the source omits them', async () => {
		const result = await buildRuleset(baseRules)

		expect(result.data.rules?.tracks).toEqual({})
		expect(result.data.rules?.challenge_ranks).toEqual({})
	})

	test('keeps a progress track type', async () => {
		const vow = { label: 'vow', track_kind: 'progress' as const }
		const result = await buildRuleset({ ...baseRules, tracks: { vow } })

		expect(result.data.rules?.tracks).toEqual({ vow })
	})

	test('keeps the segment options of a clock', async () => {
		const clock = {
			label: 'clock',
			track_kind: 'clock' as const,
			clock: { segment_options: [4, 6, 8, 10] }
		}
		const result = await buildRuleset({ ...baseRules, tracks: { clock } })

		expect(result.data.rules?.tracks).toEqual({ clock })
	})

	test('keeps the clock settings of a hybrid track type', async () => {
		const scene_challenge = {
			label: 'scene challenge',
			track_kind: 'hybrid' as const,
			clock: { segment_options: [4] }
		}
		const result = await buildRuleset({
			...baseRules,
			tracks: { scene_challenge }
		})

		expect(result.data.rules?.tracks).toEqual({ scene_challenge })
	})

	test('rejects a track kind other than progress, clock or hybrid', async () => {
		await expect(
			buildRuleset({
				...baseRules,
				tracks: { vow: { label: 'vow', track_kind: 'legacy' } }
			})
		).rejects.toThrow('source validation failed')
	})

	test('rejects clock settings on a progress track type', async () => {
		await expect(
			buildRuleset({
				...baseRules,
				tracks: {
					vow: {
						label: 'vow',
						track_kind: 'progress',
						clock: { segment_options: [4] }
					}
				}
			})
		).rejects.toThrow('source validation failed')
	})

	test('rejects a clock without segment options', async () => {
		await expect(
			buildRuleset({
				...baseRules,
				tracks: {
					clock: {
						label: 'clock',
						track_kind: 'clock',
						clock: { segment_options: [] }
					}
				}
			})
		).rejects.toThrow('source validation failed')
	})

	test('rejects a hybrid track type without a clock', async () => {
		await expect(
			buildRuleset({
				...baseRules,
				tracks: {
					scene_challenge: {
						label: 'scene challenge',
						track_kind: 'hybrid'
					}
				}
			})
		).rejects.toThrow('source validation failed')
	})

	test('keeps challenge ranks keyed by rank', async () => {
		const challenge_ranks = {
			troublesome: { label: 'troublesome', progress_ticks: 12 },
			epic: { label: 'epic', progress_ticks: 1 }
		}
		const result = await buildRuleset({ ...baseRules, challenge_ranks })

		expect(result.data.rules?.challenge_ranks).toEqual(challenge_ranks)
	})

	test('rejects a challenge rank without progress ticks', async () => {
		await expect(
			buildRuleset({
				...baseRules,
				challenge_ranks: { troublesome: { label: 'troublesome' } }
			})
		).rejects.toThrow('source validation failed')
	})

	test('keeps the position states and order a ruleset declares', async () => {
		const threeStates = {
			label: 'position',
			states: {
				reactive: {
					label: 'Desperate',
					description: 'You are reacting rather than acting on your own terms.'
				},
				neutral: { label: 'Pressured' },
				proactive: { label: 'Favored' }
			},
			order: ['reactive', 'neutral', 'proactive'],
			starting_state: 'neutral'
		}
		const result = await buildRuleset({ ...baseRules, position: threeStates })

		expect(result.data.rules?.position).toEqual(threeStates)
	})

	test('leaves starting_state out when a ruleset has none', async () => {
		const result = await buildRuleset(baseRules)

		expect(result.data.rules?.position).toEqual(position)
	})

	test('accepts state keys outside the shared convention', async () => {
		const result = await buildRuleset({
			...baseRules,
			position: {
				label: 'footing',
				states: {
					cornered: { label: 'Cornered' },
					steady: { label: 'Steady' },
					dominant: { label: 'Dominant' },
					unstoppable: { label: 'Unstoppable' }
				},
				order: ['cornered', 'steady', 'dominant', 'unstoppable']
			}
		})

		expect(result.data.rules?.position?.order).toEqual([
			'cornered',
			'steady',
			'dominant',
			'unstoppable'
		])
	})

	test('builds a ruleset without position', async () => {
		const { position: _position, ...rules } = baseRules
		const result = await buildRuleset(rules)

		expect(result.data.rules).not.toHaveProperty('position')
	})

	test('rejects position without states', async () => {
		await expect(
			buildRuleset({
				...baseRules,
				position: { label: 'position', states: {}, order: ['reactive'] }
			})
		).rejects.toThrow('source validation failed')
	})

	test('rejects position without an order', async () => {
		const { order: _order, ...unordered } = position

		await expect(
			buildRuleset({ ...baseRules, position: unordered })
		).rejects.toThrow('source validation failed')
	})

	test('rejects an order that lists a state twice', async () => {
		await expect(
			buildRuleset({
				...baseRules,
				position: { ...position, order: ['reactive', 'proactive', 'reactive'] }
			})
		).rejects.toThrow('source validation failed')
	})

	test('rejects an order that leaves out a state', async () => {
		await expect(
			buildRuleset({ ...baseRules, position: { ...position, order: ['reactive'] } })
		).rejects.toThrow(
			'position.order leaves out proactive, which position.states declares'
		)
	})

	test('rejects an order that names an undeclared state', async () => {
		await expect(
			buildRuleset({
				...baseRules,
				position: { ...position, order: ['reactive', 'neutral', 'proactive'] }
			})
		).rejects.toThrow(
			"position.order lists neutral, which position.states doesn't declare"
		)
	})

	test('rejects a starting state that is not declared', async () => {
		await expect(
			buildRuleset({
				...baseRules,
				position: { ...position, starting_state: 'neutral' }
			})
		).rejects.toThrow(
			"position.starting_state is neutral, which position.states doesn't declare"
		)
	})

	test('rejects challenge ranks that share a progress_ticks value', async () => {
		await expect(
			buildRuleset({
				...baseRules,
				challenge_ranks: {
					troublesome: { label: 'troublesome', progress_ticks: 12 },
					dangerous: { label: 'dangerous', progress_ticks: 12 }
				}
			})
		).rejects.toThrow(
			"challenge_ranks.troublesome and challenge_ranks.dangerous both have 12 progress_ticks, so they can't be ordered"
		)
	})

	test('builds a ruleset without momentum', async () => {
		const { momentum: _momentum, ...rules } = baseRules
		const result = await buildRuleset(rules)

		expect(result.data.rules).not.toHaveProperty('momentum')
	})

	test('fills the settings a special track omits', async () => {
		const result = await buildRuleset({
			...baseRules,
			special_tracks: {
				bonds: {
					label: 'bonds',
					description: 'Bonds with people and communities.',
					progress: {}
				}
			}
		})
		const bonds = result.data.rules?.special_tracks?.bonds

		expect(bonds).toMatchObject({
			track_kind: 'progress',
			progress: { experience_per_box: 0 }
		})
		expect(bonds?.progress).not.toHaveProperty('rollover')
	})

	test('keeps a special track that rolls over and earns experience', async () => {
		const quests = {
			label: 'quests',
			description: 'Swearing and fulfilling vows.',
			progress: {
				experience_per_box: 2,
				rollover: { experience_per_box: 1 }
			}
		}
		const result = await buildRuleset({
			...baseRules,
			special_tracks: { quests_legacy: quests }
		})

		expect(result.data.rules?.special_tracks?.quests_legacy).toMatchObject({
			...quests,
			track_kind: 'progress'
		})
	})

	test('rejects a progress special track without progress settings', async () => {
		await expect(
			buildRuleset({
				...baseRules,
				special_tracks: {
					bonds: {
						label: 'bonds',
						description: 'Bonds with people and communities.'
					}
				}
			})
		).rejects.toThrow('source validation failed')
	})

	test('lets an expansion add a track type without declaring the other rules', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalExpansion(sourceDir, 'fixture', 'base', {
			rules: {
				tracks: {
					scene_challenge: {
						label: 'scene challenge',
						track_kind: 'hybrid',
						clock: { segment_options: [4] }
					}
				}
			}
		})

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'expansion',
			source: sourceDir,
			outDir: path.join(workDir, 'out')
		})

		expect(result.data.rules?.tracks).toEqual({
			scene_challenge: {
				label: 'scene challenge',
				track_kind: 'hybrid',
				clock: { segment_options: [4] }
			}
		})
		expect(result.data.rules).not.toHaveProperty('position')
		expect(result.data.rules).not.toHaveProperty('momentum')
	})
})

describe('challenge_rank references', () => {
	const ranks = {
		troublesome: { label: 'troublesome', progress_ticks: 12 },
		epic: { label: 'epic', progress_ticks: 1 }
	}
	const npcs = (challenge_rank: string) => ({
		foes: {
			_id: 'npc_collection:fixture/foes',
			type: 'npc_collection',
			name: 'Foes',
			_source: sourceInfo,
			collections: {},
			contents: {
				wolf: {
					_id: 'npc:fixture/foes/wolf',
					type: 'npc',
					name: 'Wolf',
					_source: sourceInfo,
					rank: 1,
					challenge_rank,
					nature: 'Animal',
					summary: 'A hungry wolf.',
					features: [],
					description: 'A wolf.',
					drives: [],
					tactics: [],
					variants: {}
				}
			}
		}
	})
	const ruleset = {
		_id: 'base',
		type: 'ruleset',
		rules: { challenge_ranks: ranks }
	} as unknown as Datasworn.RulesPackage
	const expansion = (
		challenge_rank: string,
		extra: Record<string, unknown> = {}
	) =>
		({
			_id: 'fixture',
			type: 'expansion',
			ruleset: 'base',
			npcs: npcs(challenge_rank),
			...extra
		}) as unknown as Datasworn.RulesPackage

	test('accepts a rank the package itself declares', () => {
		const data = {
			_id: 'fixture',
			type: 'ruleset',
			rules: { challenge_ranks: ranks },
			npcs: npcs('epic')
		} as unknown as Datasworn.RulesPackage

		expect(validateChallengeRanks(data, { fixture: data })).toEqual({
			errors: [],
			warnings: []
		})
	})

	test('rejects a rank the package does not declare', () => {
		const data = {
			_id: 'fixture',
			type: 'ruleset',
			rules: { challenge_ranks: ranks },
			npcs: npcs('legendary')
		} as unknown as Datasworn.RulesPackage

		expect(validateChallengeRanks(data, { fixture: data }).errors).toEqual([
			'fixture: 1 challenge rank(s) not found in rules.challenge_ranks:\n  npc:fixture/foes/wolf: legendary'
		])
	})

	test("accepts a rank that an expansion's ruleset declares", () => {
		const data = expansion('troublesome')

		expect(validateChallengeRanks(data, { fixture: data, base: ruleset })).toEqual({
			errors: [],
			warnings: []
		})
	})

	test("rejects a rank that an expansion's ruleset does not declare", () => {
		const data = expansion('legendary')

		expect(
			validateChallengeRanks(data, { fixture: data, base: ruleset }).errors
		).toHaveLength(1)
	})

	test('accepts a rank an expansion adds for itself', () => {
		const data = expansion('legendary', {
			rules: {
				challenge_ranks: { legendary: { label: 'legendary', progress_ticks: 1 } }
			}
		})

		expect(
			validateChallengeRanks(data, { fixture: data, base: ruleset }).errors
		).toEqual([])
	})

	test('accepts a rank that a listed expansion declares', () => {
		const data = expansion('legendary', {
			expansion_dependencies: { required: ['more_ranks'] }
		})
		const moreRanks = {
			_id: 'more_ranks',
			type: 'expansion',
			ruleset: 'base',
			rules: {
				challenge_ranks: { legendary: { label: 'legendary', progress_ticks: 1 } }
			}
		} as unknown as Datasworn.RulesPackage

		expect(
			validateChallengeRanks(data, {
				fixture: data,
				base: ruleset,
				more_ranks: moreRanks
			}).errors
		).toEqual([])
	})

	test('ignores ranks declared by an expansion the package does not list', () => {
		const data = expansion('legendary')
		const moreRanks = {
			_id: 'more_ranks',
			type: 'expansion',
			ruleset: 'base',
			rules: {
				challenge_ranks: { legendary: { label: 'legendary', progress_ticks: 1 } }
			}
		} as unknown as Datasworn.RulesPackage

		expect(
			validateChallengeRanks(data, {
				fixture: data,
				base: ruleset,
				more_ranks: moreRanks
			}).errors
		).toHaveLength(1)
	})

	test('warns instead of failing when the ruleset is not loaded', () => {
		const data = expansion('troublesome')
		const report = validateChallengeRanks(data, { fixture: data })

		expect(report.errors).toEqual([])
		expect(report.warnings).toEqual([
			"fixture: can't check 1 challenge rank(s) because the ruleset base isn't loaded:\n  npc:fixture/foes/wolf: troublesome"
		])
	})

	test('builds a ruleset whose NPC uses a declared rank', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalRuleset(sourceDir, 'fixture', {
			rules: { ...inMemoryRuleset().rules, challenge_ranks: ranks },
			npcs: npcs('epic')
		})

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'ruleset',
			source: sourceDir,
			outDir: path.join(workDir, 'out')
		})

		expect(result.data.npcs?.foes?.contents.wolf).toMatchObject({
			rank: 1,
			challenge_rank: 'epic'
		})
	})

	test('fails the build of a ruleset whose NPC uses an undeclared rank', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalRuleset(sourceDir, 'fixture', {
			rules: { ...inMemoryRuleset().rules, challenge_ranks: ranks },
			npcs: npcs('legendary')
		})

		await expect(
			buildRulesPackage({
				id: 'fixture',
				type: 'ruleset',
				source: sourceDir,
				outDir: path.join(workDir, 'out')
			})
		).rejects.toThrow('challenge rank(s) not found in rules.challenge_ranks')
	})

	test('builds an NPC that has no challenge_rank', async () => {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		const foes = npcs('epic')
		const { challenge_rank: _challengeRank, ...wolf } = foes.foes.contents.wolf
		await writeMinimalRuleset(sourceDir, 'fixture', {
			npcs: { foes: { ...foes.foes, contents: { wolf } } }
		})

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'ruleset',
			source: sourceDir,
			outDir: path.join(workDir, 'out')
		})

		expect(result.data.npcs?.foes?.contents.wolf).not.toHaveProperty(
			'challenge_rank'
		)
	})
})

describe('progress move track_type', () => {
	const moves = (move: Record<string, unknown>) => ({
		quest: {
			type: 'move_category',
			name: 'Quest Moves',
			_source: sourceInfo,
			contents: {
				fulfill_your_vow: {
					type: 'move',
					roll_type: 'progress_roll',
					name: 'Fulfill Your Vow',
					_source: sourceInfo,
					trigger: {
						text: 'When you achieve what you believe to be the fulfillment of your vow...',
						conditions: [
							{
								method: 'progress_roll',
								roll_options: [{ using: 'progress_track' }]
							}
						]
					},
					text: 'Roll the challenge dice and compare to your progress.',
					outcomes: {
						strong_hit: { text: 'Your vow is fulfilled.' },
						weak_hit: { text: 'There is more to be done.' },
						miss: { text: 'Your vow is undone.' }
					},
					tracks: { category: 'Vow' },
					...move
				}
			}
		}
	})

	const vowTrack = { vow: { label: 'vow', track_kind: 'progress' } }

	async function buildMove(
		move: Record<string, unknown>,
		tracks: Record<string, unknown> = vowTrack
	) {
		const workDir = await mkdtemp(path.join(tmpdir(), 'datasworn-build-'))
		const sourceDir = path.join(workDir, 'source')
		await writeMinimalRuleset(sourceDir, 'fixture', {
			moves: moves(move),
			rules: {
				stats: {},
				condition_meters: {},
				impacts: {},
				special_tracks: {},
				tracks,
				tags: {}
			}
		})

		const result = await buildRulesPackage({
			id: 'fixture',
			type: 'ruleset',
			source: sourceDir,
			outDir: path.join(workDir, 'out')
		})
		return result.data.moves.quest?.contents.fulfill_your_vow
	}

	test('keeps the track type a progress move names', async () => {
		expect(await buildMove({ track_type: 'vow' })).toMatchObject({
			track_type: 'vow',
			tracks: { category: 'Vow' }
		})
	})

	test('builds a progress move that names no track type', async () => {
		expect(await buildMove({})).not.toHaveProperty('track_type')
	})

	test('rejects a track type that is not a dictionary key', async () => {
		await expect(buildMove({ track_type: 'Iron Vow' })).rejects.toThrow(
			'source validation failed'
		)
	})

	test('rejects a track type the ruleset does not declare', async () => {
		await expect(buildMove({ track_type: 'journey' })).rejects.toThrow(
			'1 track type(s) not found in rules.tracks'
		)
	})

	const expansionMove = {
		_id: 'fixture',
		type: 'expansion',
		ruleset: 'base',
		moves: {
			quest: {
				_id: 'move_category:fixture/quest',
				contents: {
					reach_a_milestone: {
						_id: 'move:fixture/quest/reach_a_milestone',
						track_type: 'vow'
					}
				}
			}
		}
	} as unknown as Datasworn.RulesPackage

	test("accepts a track type that an expansion's ruleset declares", () => {
		const base = {
			_id: 'base',
			type: 'ruleset',
			rules: { tracks: vowTrack }
		} as unknown as Datasworn.RulesPackage

		expect(
			validateTrackTypes(expansionMove, { fixture: expansionMove, base })
		).toEqual({ errors: [], warnings: [] })
	})

	test("warns when an expansion's ruleset isn't loaded", () => {
		const report = validateTrackTypes(expansionMove, { fixture: expansionMove })

		expect(report.errors).toEqual([])
		expect(report.warnings).toEqual([
			"fixture: can't check 1 track type(s) because the ruleset base isn't loaded:\n  move:fixture/quest/reach_a_milestone: vow"
		])
	})
})
