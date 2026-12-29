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

## Ruleset rules

A ruleset's `rules` describe how the game plays, so an app can read it from the
package instead of knowing each ruleset in advance. Alongside `stats`,
`condition_meters`, `impacts` and `special_tracks`, a ruleset declares:

```json
{
  "rules": {
    "tracks": {
      "vow": { "label": "vow", "track_kind": "progress" },
      "clock": {
        "label": "clock",
        "track_kind": "clock",
        "clock": { "segment_options": [4, 6, 8, 10] }
      }
    },
    "position": {
      "label": "position",
      "states": {
        "reactive": { "label": "In a Bad Spot" },
        "proactive": { "label": "In Control" }
      },
      "order": ["reactive", "proactive"]
    },
    "momentum": { "min": -6, "max": 10, "default_reset": 2, "starting_value": 2 },
    "challenge_ranks": {
      "troublesome": { "label": "troublesome", "progress_ticks": 12 },
      "epic": { "label": "epic", "progress_ticks": 1 }
    }
  }
}
```

- `tracks` lists the types of track that players create during play. A track
  type's `track_kind` says which parts it has: `progress` is a progress track,
  `clock` is a clock, and `hybrid` is a progress track paired with a clock,
  like a scene challenge. A type with a clock has a `clock` object, whose
  `segment_options` lists the segment counts a clock may have and needs at
  least one. A progress move names the type it rolls on with `track_type`, a
  key of `tracks` in the package, its ruleset or an expansion it lists in
  `expansion_dependencies`; its inline `tracks` property is deprecated.
- `position` describes how much control a character has over a situation:
  initiative in classic Ironsworn, position in Starforged. `states` is a
  dictionary of the states, each with a `label` and an optional `description`.
  `order` lists every state key from least to most favorable, so gaining
  position moves one state later and losing it one earlier. `starting_state` is
  optional: with it, a character always has a position and begins there; without
  it, a character has a position only while it matters, such as during a fight.
  It names the states only; it doesn't say which moves depend on them.

  A ruleset may use any state keys. By convention rulesets share `reactive`
  (forced to react), `proactive` (acting on your own terms) and, where there is
  one, `neutral`, so that the states of different rulesets line up and can be
  merged by key.
- `momentum` gives what the ruleset calls momentum (`label`, default
  `momentum`), its range, its starting and reset values, and how
  much each marked impact lowers its maximum (`impact_max_penalty`) and its
  reset value (`impact_reset_penalty`). Every value defaults to the standard
  Ironsworn one, so a ruleset that plays that way writes `"momentum": {}`.
- `challenge_ranks` is keyed by rank. `progress_ticks` is how many ticks a
  progress track of that rank gains each time progress is marked. It also
  orders the ranks: the fewer the ticks, the higher the rank, so two ranks of
  a ruleset can't share a value.

Each special track also says which kind of track it is: `track_kind` (always
`progress` today, and the default). Each kind keeps its settings in a property
of the same name, so a `progress` special track must have `progress`:
`experience_per_box` (default `0`) and an optional `rollover`. A track with `rollover` is cleared when it fills and
marking continues, earning `rollover.experience_per_box` for each box from then
on. A track without it stays full. The track doesn't say how much a mark is
worth: that comes from the move or other rule that prompts it. Check `track_kind` before reading
`progress`.

`position` and `momentum` are optional: a ruleset that doesn't use one leaves
it out, and it is then absent from the built rules too. `tracks` and
`challenge_ranks` are empty when omitted. An expansion may declare any of these
to add to its ruleset's rules, and needs none of them.

### Challenge ranks on content

NPCs, NPC variants and delve sites name their rank with `challenge_rank`, a key
of `rules.challenge_ranks`:

```json
{ "name": "Wolf", "rank": 2, "challenge_rank": "dangerous" }
```

The key may come from the package's own rules, its ruleset's, or those of an
expansion it lists in `expansion_dependencies`. `challenge_rank` is optional.
The numeric `rank` (1 to 5) is deprecated but still required.
