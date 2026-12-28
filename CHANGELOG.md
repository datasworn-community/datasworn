# Changelog

Notable changes to `@datasworn-community/core` and
`@datasworn-community/build-tools`, newest first. The two packages share one
version, so one entry covers both.

Each release lists its changes as **breaking** or **non-breaking**:

- A breaking change can make existing source data fail to build, or existing
  code fail to compile or misbehave. Each one comes with a migration note.
- A non-breaking change needs no action. Deprecations are listed here, with
  what to use instead.

The schema is on a `0.x` line, which makes no stability promise, so a minor
version such as `0.5` may contain breaking changes.

Releases before 0.5.0 are described in the
[GitHub releases](https://github.com/datasworn-community/datasworn/releases).

## 0.5.0 (unreleased)

Schema version `0.5.0`.

### Breaking changes

#### Rulesets describe position, momentum and special track behavior ([#64](https://github.com/datasworn-community/datasworn/pull/64))

`rules` has four new fields: `tracks`, `position`, `momentum` and
`challenge_ranks`. Each special track also says which kind of track it is
(`track_kind`), what happens when it fills (`on_fill`), and how its progress
track is marked and rewarded (`progress`).

This is breaking in two places:

- **Source data.** Each special track must have a `progress` block, which may
  be empty. This applies to rulesets and to expansions that declare special
  tracks.
- **Built data and types.** `Datasworn.Rules` has the new required properties
  `tracks` and `challenge_ranks`, and `Datasworn.SpecialTrackRule` has
  `track_kind`, `on_fill` and `progress`. Code that only reads rules is
  unaffected. Code that creates these objects by hand, such as test fixtures,
  no longer compiles until it supplies them.

**Migration**

Add `progress` to each special track. `position` and `momentum` are optional:
a ruleset that doesn't use one leaves it out, and it is then absent from the
built rules as well, so check for it before reading. `momentum` may be empty,
which gives the standard Ironsworn values (minimum -6, maximum 10, reset 2,
starting value 2, and a penalty of 1 per impact to the maximum and to the
reset):

```yaml
rules:
  position:
    label: initiative
    states:
      reactive: { label: Your foe has initiative }
      proactive: { label: You have initiative }
    order: [reactive, proactive]
  momentum: {}
  special_tracks:
    quests_legacy:
      # ...existing fields
      on_fill: rollover
      progress:
        experience_per_box: 2
        experience_per_box_after_rollover: 1
```

`position` describes how much control a character has over a situation
(initiative in classic Ironsworn, position in Starforged). `order` lists every
state key from least to most favorable. Add `starting_state` if a character
always has a position. Any state keys are valid; using `reactive`, `proactive`
and, where there is one, `neutral` lets the states of different rulesets line
up. The build fails if `order` doesn't name each state exactly once, or if
`starting_state` isn't one of them.

Challenge ranks are ordered by `progress_ticks`: the fewer ticks a rank marks,
the higher it is. The build fails if two ranks of a ruleset have the same
value.

`tracks` and `challenge_ranks` default to `{}`, and the other special track
fields have defaults (`track_kind: progress`, `on_fill: stop`,
`progress.ticks_per_mark: 1`, `progress.experience_per_box: 0`), so a ruleset
can add those when it is ready. `progress.experience_per_box_after_rollover`
has no default: a track that doesn't roll over leaves it out.

`track_kind` is always `progress` today. Read a special track's `progress`
settings only after checking it, so that code keeps working if other kinds of
special track are added.

For hand-built `Rules` objects, add `tracks: {}` and `challenge_ranks: {}`,
and add `track_kind`, `on_fill` and `progress` to each special track.

#### Content packages must be rebuilt for the 0.5 schema line

`datasworn_version` is now `0.5.0`. Packages built for 0.4 don't validate
against the 0.5 schema, and a 0.4 build config doesn't build with 0.5
build-tools.

**Migration**

- In a content repository, update `@datasworn-community/core` and
  `@datasworn-community/build-tools` to `0.5`, set each package's `schemaLine`
  to `"0.5"` in the build config, and rebuild.
- In an app, update core and every content package to their `0.5` versions
  together.

No IDs changed in this release, so stored IDs need no migration. The `0.5.0`
ID map is empty.

### Non-breaking changes

#### Track types in rules ([#64](https://github.com/datasworn-community/datasworn/pull/64), [#66](https://github.com/datasworn-community/datasworn/pull/66))

`rules.tracks` lists a ruleset's track types. Each has a `label` and a
`track_kind` of `progress`, `clock` or `hybrid`, which decides its settings:
`progress` (`rollable`, `completion_moves`) for progress and hybrid tracks, and
`clock` (`segment_options`) for clock and hybrid tracks.

```yaml
rules:
  tracks:
    vow:
      label: vow
      track_kind: progress
      progress:
        rollable: true
        completion_moves: [move:classic/quest/fulfill_your_vow]
    clock:
      label: clock
      track_kind: clock
      clock: { segment_options: [4, 6, 8, 10] }
```

#### Progress moves name their track type ([#66](https://github.com/datasworn-community/datasworn/pull/66))

A progress move can name its track type with `track_type`, a key of
`rules.tracks`.

**Deprecated:** the move's inline `tracks` description and
`ProgressTrackTypeInfo`. Use `track_type` instead. Both are still present.

#### Challenge ranks in rules ([#64](https://github.com/datasworn-community/datasworn/pull/64), [#65](https://github.com/datasworn-community/datasworn/pull/65))

`rules.challenge_ranks` lists a ruleset's challenge ranks, each with a `label`
and its `progress_ticks` per mark. A rank is identified by its key. NPCs, NPC
variants and delve sites can name their rank with `challenge_rank`:

```yaml
wolf:
  name: Wolf
  rank: 2
  challenge_rank: dangerous
```

Builds fail when a `challenge_rank` is not a key of `rules.challenge_ranks` in
the package, its ruleset or an expansion it lists in `expansion_dependencies`.
`validateChallengeRanks` in build-tools runs the same check on its own.

**Deprecated:** the numeric `rank` on NPCs, NPC variants and delve sites, and
the `ChallengeRank` type. Use `challenge_rank` instead. `rank` is still
required.

#### Short package titles ([#67](https://github.com/datasworn-community/datasworn/pull/67))

Rulesets and expansions have an optional `short_title`: a short display name,
such as `Delve` for `Ironsworn: Delve`.

#### Package metadata ([#67](https://github.com/datasworn-community/datasworn/pull/67))

Each content package exports `./metadata`, a typed module with the fields an
app needs to list the package without loading its data, and the same object as
`./metadata.json`. Core exports the `PackageMetadata` type, and build-tools
exports `packageMetadata`.

```ts
import metadata from '@datasworn-community/ironsworn-classic-delve/metadata'
```

#### Combined ID maps ([#68](https://github.com/datasworn-community/datasworn/pull/68))

Each content package exports `./migration`, a typed module with one map from
every old ID to its current ID, combined from the ID maps of all its versions.
Each version's own `migration/<version>/id_map.json` is still shipped.
build-tools exports `combineIdMaps`.

```ts
import idMap from '@datasworn-community/ironsworn-classic/migration'
```
