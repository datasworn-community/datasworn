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
