# @datasworn-community/core

Runtime types, schema artifacts, ID helpers, and migrations shared by Datasworn
consumers.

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

## Ruleset rules

A ruleset's `rules` describe how the game plays, so an app can read it from the
package instead of knowing each ruleset in advance. Alongside `stats`,
`condition_meters`, `impacts` and `special_tracks`, a ruleset declares:

```json
{
  "rules": {
    "tracks": {
      "vow": { "label": "vow", "track_kind": "progress", "rollable": true },
      "clock": { "label": "clock", "track_kind": "clock", "segment_options": [4, 6, 8, 10] }
    },
    "initiative": {
      "label": "position",
      "states": {
        "has_initiative": { "label": "In Control" },
        "no_initiative": { "label": "In a Bad Spot" },
        "out_of_combat": { "label": "Out of Combat" }
      }
    },
    "momentum": { "min": -6, "max": 10, "default_reset": 2, "starting_value": 2 },
    "challenge_ranks": {
      "troublesome": { "label": "troublesome", "progress_ticks": 12 },
      "epic": { "label": "epic", "progress_ticks": 1 }
    }
  }
}
```

- `tracks` lists the types of track that players create during play. Its
  `track_kind` is `progress`, `clock` or `hybrid` (a progress track paired with
  a clock). `rollable`, `segment_options` and `completion_moves` default to
  `false`, `[]` and `[]`.
- `initiative` names the combat position mechanic and its three states. It
  names them only; it doesn't say which moves depend on a state.
- `momentum` gives momentum's range, its starting and reset values, and how
  much each marked impact lowers its maximum (`impact_max_penalty`) and its
  reset value (`impact_reset_penalty`). Every value defaults to the standard
  Ironsworn one, so a ruleset that plays that way writes `"momentum": {}`.
- `challenge_ranks` is keyed by rank. `progress_ticks` is how many ticks a
  progress track of that rank gains each time progress is marked.

Each special track also says how it is marked and what happens when it fills:
`ticks_per_mark` (default `1`), `on_fill` (`stop` or `rollover`, default
`stop`), `experience_per_box` (default `0`) and
`experience_per_box_after_rollover`, which has no default and is `0` for a
track that doesn't roll over.

A ruleset must declare `initiative` and `momentum`; `tracks` and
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
