# @datasworn-community/build-tools

Build and migration tools for Datasworn source packages.

`datasworn-build` reads JSON/YAML Datasworn source files, validates them against
the schemas shipped by `@datasworn-community/core`, assigns Datasworn IDs, merges
the files, validates the built package, and writes distribution JSON.

`datasworn-migrate` applies Datasworn ID replacement maps to JSON files.

Changes in each release, including breaking changes and how to migrate, are in
the [changelog](https://github.com/datasworn-community/datasworn/blob/main/CHANGELOG.md).

## Entry points

Despite the package name, most of what this package exports is portable. It has
two entry points, split by whether the code touches the filesystem:

| Import | Contains | Safe to bundle for browsers |
| --- | --- | --- |
| `@datasworn-community/build-tools` | `RulesPackageBuilder`, `createDataswornValidator`, semantic validators, ID-reference helpers | Yes |
| `@datasworn-community/build-tools/node` | `buildRulesPackage`, `buildContentPackages`, schema loading from disk, `createDataswornValidators` | No — imports Node builtins |

Nothing reachable from the package root imports a Node builtin, so embedded
consumers such as Iron Vault can bundle it for browsers, Obsidian plugins, and
web workers. This matters more than tree shaking suggests: esbuild resolves every
import during its scan pass, before tree shaking runs, so a single unreachable
`node:fs` import anywhere in the root's module graph is a hard build error for
those consumers. `sideEffects: false` does not change that.

The CLI binaries use the `/node` entry, so nothing about this split affects
`datasworn-build` or `datasworn-migrate`.

The `/node` entry resolves core's shipped schemas at runtime through
`@datasworn-community/core/json/*`, so consumers should install matching versions
of `@datasworn-community/core` and `@datasworn-community/build-tools`. Consumers
that cannot read from disk should import those JSON files themselves and compile
them with `createDataswornValidator` from the package root.

Multi-package content builds can also write a checked-in, GitHub-friendly raw
JSON directory by setting `publicJsonOutDir`:

```yaml
outDir: datasworn
publicJsonOutDir: generated-datasworn
packageOutDir: dist/packages
```

This writes flat `<package-id>.json` files, `manifest.json`, and `README.md`.
Do not edit those generated files by hand.

## Content package layout

`buildContentPackages` writes one publishable npm package per content package,
under `packageOutDir`:

| File | Export | Contains |
| --- | --- | --- |
| `index.js`, `index.d.ts` | `.` | The package's data, typed as `Datasworn.Ruleset` or `Datasworn.Expansion` |
| `json/<package-id>.json` | `./json/*` | The built package JSON |
| `metadata.js`, `metadata.d.ts` | `./metadata` | The fields that list the package, typed as `RulesetMetadata` or `ExpansionMetadata` from core |
| `metadata.json` | `./metadata.json` | The same fields as plain JSON |
| `package.json` | `./package.json` | The npm manifest |
| Asset directories, such as `icons/` | `./<directory>/*` | Copies of the config's `assets` directories |
| `migration/` | `./migration/*` | Copies of the config's `migration` directories |

### Package metadata

The metadata lets an app list a package, for example in a package picker,
without loading the package's full JSON. `./metadata` is a typed module, and it
needs no JSON import support:

```ts
import metadata from '@datasworn-community/ironsworn-classic-delve/metadata'

metadata.short_title ?? metadata.title
```

The module also exports the object as `metadata`. `./metadata.json` holds the
same object for consumers that read the file without running code, such as a
fetch from a CDN.

Its values are copied from the built package JSON, not from the build config,
so `license` is the package's license URL rather than the npm package's SPDX
identifier. It holds:

- `_id`, `type` and `datasworn_version`
- `ruleset`, for an expansion
- `title`, `short_title`, `authors`, `license`, `url` and `date`
- `expansion_dependencies`
- `worlds`, with each world reduced to its `_id` and `name`

A field the package doesn't have is left out, and so is `worlds` when the
package has none. `packageMetadata(data)` from the package root returns the
same object for a package built in memory.

## Expansion dependencies

Build configs fill each package's `expansion_dependencies` field:

```yaml
packages:
  - id: ironsmith
    type: expansion
    dependencies: [classic, delve]
    optionalDependencies: [lodestar]
```

- For an expansion, every entry in `dependencies` except its ruleset is added
  to `expansion_dependencies.required`. Here that's `delve`. A ruleset can't
  require an expansion, so a ruleset's `dependencies` don't fill the field.
- Every entry in `optionalDependencies` is added to
  `expansion_dependencies.optional`, and the published package lists it as an
  optional peer dependency. Optional dependencies don't change build order. One
  that isn't built in the same repo needs a `publishDependencies` entry, and it
  only joins ID-reference validation when it's installed.
- Lists the source data already declares are kept, and the config's entries are
  added to them. An ID in both lists is a build error.
- When the config adds nothing, the field is left as the source has it, which is
  usually absent.

When a package has the field, the build checks it against the loaded packages:

- Each listed package that is loaded must be an expansion of the same ruleset.
- Every ID reference, including `replaces`, `enhances` and links, must point
  into the package itself, its ruleset or a listed expansion. References with a
  wildcard package ID are allowed.
- A reference into an optional expansion that isn't loaded may match nothing.
  One into a loaded package must still resolve.

A package without the field builds as before. If it references another
expansion, the build result's `warnings` names those packages, and
`datasworn-build` prints them.

## Migration ID maps

A content package's `migration` directories hold one `id_map.json` per version
directory, such as `migration/0.1.0/id_map.json`. Each maps IDs that the
version replaced to their new IDs, or to `null` for an ID that was removed.

`buildContentPackages` copies those directories into the published package and
also writes one combined map, from every old ID to its current ID:

| File | Export | Contains |
| --- | --- | --- |
| `migration/index.js`, `migration/index.d.ts` | `./migration` | The combined map, typed as `Migrations.ReplacementMapData` from core |
| `migration/id_map.json` | `./migration/id_map.json` | The combined map as plain JSON |
| `migration/<version>/id_map.json` | `./migration/<version>/id_map.json` | That version's own map, as written in the source |

```ts
import classicIdMap from '@datasworn-community/ironsworn-classic/migration'
import delveIdMap from '@datasworn-community/ironsworn-classic-delve/migration'

export const idMap = { ...classicIdMap, ...delveIdMap }
```

The import doesn't name a version, so it keeps working when a package adds
one. Every package has the export, and a package with no migration directories
exports an empty map.

The versions are combined oldest first, in version order, and renames are
chained: when `0.1.0` maps `a` to `b` and `0.2.0` maps `b` to `c`, the combined
map sends both `a` and `b` to `c`. An ID whose target a later version removes
maps to `null`. When two versions have the same old ID, the later version's
entry is used. Only directories named as a version, like `0.2.0`, are combined.

`combineIdMaps(maps)` from the package root does the same for maps already in
memory.

## In-memory builds

Embedded consumers such as Iron Vault can compile already-parsed fragments with
`RulesPackageBuilder`. Import it from `@datasworn-community/build-tools`, rather
than from a deep path in core, and initialize it with synchronous schema
validators before constructing a builder:

```ts
import { RulesPackageBuilder } from '@datasworn-community/build-tools'

RulesPackageBuilder.init({ validator, sourceValidator })

const builder = new RulesPackageBuilder('my_ruleset', console)
builder.addFiles(
	{ name: 'package.md', data: packageFragment },
	{ name: 'oracles/characters.md', data: oracleFragment }
)

if (builder.errors.has('oracles/characters.md')) {
	builder.files.delete('oracles/characters.md')
	builder.errors.delete('oracles/characters.md')
}

const data = builder.build().toJSON()
```

`files` and `errors` are keyed by fragment name, so consumers can inspect or
remove individual inputs before rebuilding. Semantic oracle validation runs as
part of `build()`. ID-reference validation remains a separate exported operation:
call `validateIdRefs(data, tree)` when the assembled package and its dependency
tree are available. `validateExpansionDependencies(data, tree)` runs the
`expansion_dependencies` checks the same way, and `withoutMissingOptionalTargets`
drops unreachable references into optional expansions that aren't loaded. `validateChallengeRanks(data, tree)`
checks that every `challenge_rank` is a key of `rules.challenge_ranks` in the
package, its ruleset or an expansion it lists; filesystem builds run it and fail
on an unknown rank. `validateTrackTypes(data, tree)` does the same for every
`track_type` and `rules.tracks`.

The upstream TypeBox schema source is imported under `schema-source/` as source
material for the schema generation work. Runtime validation uses the generated
schemas shipped by core.
