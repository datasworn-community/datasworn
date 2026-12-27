# @datasworn-community/core

Runtime types, schema artifacts, ID helpers, and migrations shared by Datasworn
consumers.

Changes in each release, including breaking changes and how to migrate, are in
the [changelog](https://github.com/datasworn-community/datasworn/blob/main/CHANGELOG.md).

`DATASWORN_SCHEMA_VERSION` is the data/schema format version used in
`datasworn_version` fields. It is separate from this package's npm version in
`package.json`.

JSON schemas are shipped under `json/`, and migration maps are shipped under
`migration/`.

## Package titles

A rules package's `title` is the title of its source document, such as
`Ironsworn: Delve`. An optional `short_title` gives a shorter display name,
such as `Delve`, for places like a list of packages:

```json
{
  "_id": "delve",
  "type": "expansion",
  "ruleset": "classic",
  "title": "Ironsworn: Delve",
  "short_title": "Delve"
}
```

Use `title` when a package has no `short_title`.

## Package metadata

Content packages built with `@datasworn-community/build-tools` ship their
metadata beside their data, as the `./metadata` module and as
`./metadata.json`. It holds the fields an app needs to list the package, so the
app doesn't have to load the package's full JSON first. `PackageMetadata` types
it. It is a union of
`RulesetMetadata` and `ExpansionMetadata`, told apart by `type`:

```ts
import type { PackageMetadata } from '@datasworn-community/core'

function label(metadata: PackageMetadata): string {
	return metadata.short_title ?? metadata.title
}
```

Its fields are `_id`, `type`, `datasworn_version`, `title`, `short_title`,
`authors`, `license`, `url`, `date`, `expansion_dependencies`, `ruleset` for an
expansion, and `worlds`, which maps each world's key to its `_id` and `name`.
`worlds` is left out when the package has none.

## Expansion dependencies

A rules package can list the other expansions its content depends on, beyond
its ruleset, in an optional `expansion_dependencies` field:

```json
{
  "_id": "ironsmith",
  "type": "expansion",
  "ruleset": "classic",
  "expansion_dependencies": {
    "required": ["delve"],
    "optional": ["lodestar"]
  }
}
```

- `required` lists expansions that must be loaded with this package, because
  its content (such as `replaces`, `enhances` or links) targets them.
- `optional` lists expansions this package has extra content for. Content that
  targets them applies only when they are loaded.

Both lists are optional, and so is the field itself. A package without the
field declares no dependencies. Rulesets stand alone, so a ruleset's
`expansion_dependencies` accepts only `optional`. Every listed ID should be an
expansion of the same ruleset as the package; the schema can't tell expansion
IDs from ruleset IDs, so build tools check this.
