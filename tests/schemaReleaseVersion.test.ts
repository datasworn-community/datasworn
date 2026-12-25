import { describe, expect, test } from 'bun:test'

import { assertSchemaVersionMatchesLabel } from '../scripts/schemaReleaseVersion.js'

describe('assertSchemaVersionMatchesLabel', () => {
	describe('release:major-schema on a 0.x schema line', () => {
		test('accepts a minor advance', () => {
			expect(() =>
				assertSchemaVersionMatchesLabel('release:major-schema', '0.4.0', '0.5.0')
			).not.toThrow()
		})

		test('accepts a major advance', () => {
			expect(() =>
				assertSchemaVersionMatchesLabel('release:major-schema', '0.4.0', '1.0.0')
			).not.toThrow()
		})

		test('rejects a version that does not advance the schema line', () => {
			expect(() =>
				assertSchemaVersionMatchesLabel('release:major-schema', '0.4.0', '0.4.0')
			).toThrow('advance minor or major version beyond 0.4.0')
			expect(() =>
				assertSchemaVersionMatchesLabel('release:major-schema', '0.4.0', '0.3.0')
			).toThrow('advance minor or major version beyond 0.4.0')
		})
	})

	describe('release:major-schema on a stable schema line', () => {
		test('accepts a major advance', () => {
			expect(() =>
				assertSchemaVersionMatchesLabel('release:major-schema', '1.2.0', '2.0.0')
			).not.toThrow()
		})

		test('rejects a minor advance', () => {
			expect(() =>
				assertSchemaVersionMatchesLabel('release:major-schema', '1.2.0', '1.3.0')
			).toThrow('advance major version beyond 1.2.0')
		})
	})

	describe('release:minor-schema', () => {
		test('accepts a minor advance', () => {
			expect(() =>
				assertSchemaVersionMatchesLabel('release:minor-schema', '0.4.0', '0.5.0')
			).not.toThrow()
			expect(() =>
				assertSchemaVersionMatchesLabel('release:minor-schema', '1.2.0', '1.3.0')
			).not.toThrow()
		})

		test('rejects a major advance', () => {
			expect(() =>
				assertSchemaVersionMatchesLabel('release:minor-schema', '0.4.0', '1.0.0')
			).toThrow('advance minor version beyond 0.4.0')
		})

		test('rejects a version that does not advance the minor', () => {
			expect(() =>
				assertSchemaVersionMatchesLabel('release:minor-schema', '0.4.0', '0.4.0')
			).toThrow('advance minor version beyond 0.4.0')
		})
	})

	test('requires a new schema line to start at patch 0', () => {
		expect(() =>
			assertSchemaVersionMatchesLabel('release:major-schema', '0.4.0', '0.5.1')
		).toThrow('must reset patch to 0')
		expect(() =>
			assertSchemaVersionMatchesLabel('release:minor-schema', '1.2.0', '1.3.1')
		).toThrow('must reset patch to 0')
	})
})
