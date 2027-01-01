# The books behind the Medicines tab

The Medicines tab is a read-only reference. It does not know which patient is open and never writes
to a visit. The only things it shares with OPD are the list of medicine names (`ref.remedies`) and
how often each has been prescribed.

| Book | Gives | Tables |
| --- | --- | --- |
| Boericke, *Materia Medica* | A page about each of 688 medicines | `ref.materia_medica_sections` |
| Kent, *Repertory* | 65,592 symptoms, the medicines for each, and "See" notes as links | `ref.rubrics`, `ref.rubric_remedies`, `ref.rubric_links` |

Clarke supplies additional index references bundled with the application. See the source review below for coverage.

Kent grades each medicine for a symptom: 3 is strongest, 1 is mildest.

## Loading the text

The text is not in this repository. It comes from homeoint.org (Médi-T), which holds a copyright
notice on its edition. Ask for their permission before giving the text to other clinics.

```
npm run books:fetch   # save the source pages in reference-data/ (slow on purpose; resumes)
npm run books:parse   # turn them into boericke.json and kent.json, with review.json
npm run db:migrate    # add the empty tables
npm run db:books      # fill them; safe to run again
```

`db:books` replaces the book tables in one transaction, so a failure changes nothing. It does not
touch patients, visits or prescriptions. Until it has run, the tab lists medicine names and says the
text has not been loaded. The load prints a line per table. On a computer short of memory it can
take several minutes; restart Nuskha afterwards, since a running copy keeps the old text.

## Searching

Nuskha reads Boericke's text and Kent's symptoms once and keeps them in memory
(`src/services/books.ts`), so a search takes a few milliseconds and does not wait for SQL Server.
The medicines of a symptom are still read from the database.

Only a search waits for that first read. Opening a medicine, body part or symptom before it has
finished reads just that page from the database (`src/services/medicine.service.ts`). The books are
read in small parts, and a part that times out is tried again, because SQL Server is slow to bring
data in when Windows is short of memory. Migration 008 compresses Kent's tables for the same reason.

`src/utils/bookSearch.ts` lets everyday words find the books' older ones, such as "insomnia" for
"sleeplessness". The tab says which words it added. Add a pair there only if both words mean the
same thing.

## What the parser tidies

`scripts/books/parse.ts` changes how the text is set, not what it says: spacing, dashes, joined
letters (æ to ae) and one spelling for each section title. Two scanning mistakes in Boericke are
listed there as corrections. In Kent it puts back 21 lost indents, which had left 111 symptoms under
the wrong heading.

The Windows installer does not carry the text or this loader. An installed copy shows it only if it
uses a database where `db:books` has been run.

## What still needs a homoeopath's eye

`reference-data/review.json` lists what the parser was unsure about:

- abbreviations in Kent that match no known medicine; these are left out, never guessed
- similar names retained separately pending review, such as *Mercurius Vivus* and *Solubilis*
- headings restored from the top of a page because the source page lacked them
- page headings that differ from the symptom the parser had reached
- symptoms that appear twice under one heading; both are kept
- "See" notes with no certain target; these show as plain text, not as links

Kent-only entries open repertory references without a Boericke description. OPD does not suggest them.


## Phase 2 validation

Run `npm run books:parse`, then `npm run books:validate`. Run
`npx tsx --test scripts/books/validation.test.ts` with the local parsed files present.
Validation runs before the parser writes files and before the loader connects to SQL.
The standalone command also records review warnings in `reference-data/validation.json`.
Only structural errors block import. The audit in DATASET-AUDIT.md records the Phase 1 baseline.

The local Phase 2 parse retained all 688 profiles and 65,592 rubric texts and paths.
Nine exact cross-references were recovered, including the Mind spelling variant
Tranquillity / Tranquility. The other 259 unresolved pointers remain plain text.

The 15 previously flagged loose matches and five additional stem-only matches now
have separate Kent records pending source review. The latter are ant-s, ars-s-r,
aur-m, nat-a and sang-n. This affects 20,309 associations. It preserves 59 pairs
previously collapsed within rubrics, for 447,738 total associations. The 838 codes
are source records, not a verified count of distinct substances. Unlinked Boericke
profiles rose from 191 to 209. Of the original 191, ambro, anis, gua, phase and
stach appeared by code in the Kent index without parsed links. Index presence
alone does not justify adding relationships. Review the remaining profiles for
alternate spellings and coverage differences before adding links.

The saved Kent index lists Gent-c and Gent-l, Ir-fl and Ir-foe, and Cocain-m.
It cannot uniquely establish gent, ir-f or cocaine. The 38 occurrences remain
excluded. Keep the 14 heading discrepancies and 30 repeated headings for review
against printed pages. For example, pages 146 and 147 disagree on siting/sitting.
No text has been rewritten to hide those discrepancies.

Review these source distinctions before deploying. Until a separate db:books
import, the installed SQL library continues to serve its previous data.

## Phase 3 directory

The Medicines tab lists Boericke and any Kent entry with at least one indexed
reference. Counts cover all grades. Boericke profiles retain the grade 3 list.
Kent-only pages show all grades by chapter and mark Phase 2 candidates awaiting
identity review. Book text still resolves abbreviations against Boericke alone.

The directory adds search aliases from the Kent index and existing Boericke
short forms only when no name, abbreviation, common name or stored alias uses
the same normalized spelling. This leaves SQL identifiers and OPD untouched.
Test against the Phase 2 parsed files with `npx tsx --test scripts/books/directory.test.ts`.

## Phase 4 pilot - Clarke

The Medicines tab includes five searchable bibliographic entries and printed-page
citations on 44 existing records. The pilot uses the headings in
[Clarke, Dictionary, vol. I (1900)](https://ccrhindia.ayush.gov.in/sites/default/files/2023-06/J.H%20Clarke.1.pdf#page=9)
and checks labels against the opening list in the
[1904 companion repertory](https://homeoexpress.com/media/2024/05/J.-H-Clarke-Dictionary-of-MM-Clinical_repertory.pdf#page=16).
Printed pages differ from PDF positions. No book text, treatment information,
SQL rows or OPD suggestions are added. Confirm rights for the chosen edition
before distributing text. Volume II's extracted columns mix names and numbers.

Run `npm run books:clarke` after parsing the Phase 2 books. The two local inputs
in `reference-data/raw/clarke/` are JSON arrays transcribed from extracted
index tables. Each tuple is [extraction line number, printed label, value].
For dictionary-1900.json the value is a printed page string, sometimes blank
for redirects. For repertory-1904.json it is an abbreviation. Keep multiple
pairs on one line as separate tuples. These files are excluded from Git and
the existing fetch command does not download them. The app and the standalone
Clarke tests use only the committed citation data.

The local clarke-comparison.json report includes input checksums, candidate codes
and review rows. It compares against the 838 parsed Phase 2 codes before adding
the pilot. The extraction has 486 dictionary rows and 1,070 repertory rows.
83 complicated or redirected rows need review. Of 1,035 normalized labels,
473 matched a preferred name and 143 matched a common name or alias, covering
615 codes. Of 419 remaining labels, 133 occur in both indexes (including the
five pilot entries), 286 only in one. These books share an author. Agreement
does not establish distinct identities. This is a partial OCR inventory.

Use `npx tsx --test scripts/books/clarke.test.ts` to test the directory.

## Phase 4B - Clarke index expansion

The pilot counts above are historical. The current directory includes 193
Clarke index entries and 44 additional page citations on existing profiles.
These are bibliographic references. Never use the combined directory count
as a count of verified substances or complete profiles.

Run `npm run books:clarke` with the previous two inputs and the local
`reference-data/raw/clarke/dictionary-1925-labels.json`. This third file
contains 567 [extraction line, label] tuples from the list of remedies in
[Clarke, 1925 scan](https://ccrhindia.ayush.gov.in/sites/default/files/2023-06/J.H%20Clarke.2.pdf#page=8).
The printed list covers names beyond the range in the title of the volume.
OCR interleaves columns, so only whole labels are compared. No page numbers
are assigned from that scan. Review the output in
`reference-data/clarke-screening.json`. The source files and reports stay local.

Screening examines all 419 unmatched labels. It flags word order, punctuation,
ligatures, spelling variants, short names, partial names, explicit redirects
and edit distances (one edit, or two when both names have 12+ letters).
It never merges identities. Of the 419, 172 require registry review, 35
require comparison with other candidates, and 19 lack a unique source pair.
Of the 193 retained, 85 match the 1900 and 1904 indexes and 108 match the
1925 and 1904 indexes. These are editions by the same author. Corroboration
is limited to labels. Reuse of full book text remains unresolved.

The screen caught two pilot entries. Clarke redirects Kino to Angophora,
and the registry already has Kino. Aconitum Lycoctonum resembles Kent's
Aconitum Lycotonum. Both are held for review. The other three pilot codes
are preserved. New IDs use the name because multiple entries share a page.

The comparison script checks the committed shortlist against the local indexes.
Review any future changes to src/utils/clarkeEntries.json explicitly.
Run `npx tsx --test scripts/books/clarke.test.ts scripts/books/directory.test.ts scripts/books/validation.test.ts`
with the parsed books present. The app only needs the committed metadata.

## Phase 5 - Medicine name search

The Medicines tab precomputes searchable names, abbreviations, aliases and common names
when the directory changes. It folds case, accents, ae/oe ligatures and punctuation.
It compares both joined letters and ordered word prefixes. OPD keeps its own matcher.

| Match | Score |
|---|---:|
| Full name | 100 |
| Abbreviation | 95 |
| Alias or common name | 90 |
| Joined prefix (alias prefix) | 80 (75) |
| Consecutive word prefixes from the start | 70 |
| Consecutive word prefixes further in | 60 |
| One or two character edits | 55 or 45 |

Only the best field per medicine counts. Equal scores use prescription frequency,
then name and code. If no literal name matches, 5 to 64 normalized letters can
trigger suggestions. The first letter must agree. Allow one edit, or two at
10 letters or more. From eight letters, two edits are also allowed when collapsing
repeated letters gives identical spellings. The algorithm keeps two rows of the
Levenshtein matrix and stops when the row minimum exceeds the limit. Abbreviations
are excluded as fuzzy targets. Suggestions require an explicit selection or Enter.

Run `npx tsx scripts/books/benchmarkSearch.ts` with parsed books. This compares
both matchers on the same local directory with zero prescription weights, limiting
results to 60. Each timing is the median of 21 warm calls, excluding database,
book text search and UI. On 1,031 local entries the original ten cases improved
from 6 to 10 correct first results (including the expected no-match). All 20
benchmark cases passed. Run `npx tsx --test scripts/books/*.test.ts` for regression
tests. The audit command retains the old matcher for historical comparisons.

## Phase 6 - Offline symptom vocabulary

The Symptoms search and medicine text search share
`src/utils/symptomVocabulary.json`. Its 234 targets cover 157 symptoms,
57 body or anatomy terms and 20 modifiers. The file includes 341 English
alternatives, 524 Roman Urdu strings and 324 Urdu strings before keyboard
normalization. These counts describe vocabulary, not new rubrics.

The search box follows the writing direction. Try headache, sar dard or سر درد.
Try night cough, raat ko khansi or رات کو کھانسی. The UI shows the English
query used for a translation. The source passages stay in their original language.

The translator normalizes keyboard forms, then looks up the longest available
phrase first. This lets نیند نہ آنا match sleeplessness instead of sleep.
It preserves times and mixed queries such as کھانسی night. Unknown Urdu terms,
unsupported negative phrases and queries over twelve translated terms receive
a message so dropped words cannot silently broaden the result. Latin words
outside the dictionary still use the original prefix search. OPD is unchanged.

This is dictionary lookup. It cannot interpret arbitrary sentences or ensure
that every modifier in a source passage applies to the same symptom. Review
the displayed terms and original context. The vocabulary has automated
coverage tests and still needs human language review.

To extend the vocabulary, add an English search target, group, and lists of
alternative spellings. A normalized phrase can map to only one target.
Run `npx tsx --test scripts/books/symptomSearch.test.ts` with local Kent data.
The tests check every translation, target coverage, and identical result IDs
for nine example groups using the same parent filtering as symptom search.

## Phase 7 - Profile and symptom navigation

Open a medicine and select an available source. All sources is the default.
Clarke entries provide bibliographic information only. In Boericke, use the
profile search to filter sections by heading or text in English, Roman Urdu
or Urdu. Clear or Escape restores the sections. The section picker and wide
screen contents list include the introduction and split modalities when present.
Display labels are mapped in src/utils/profileSections.ts. The original headings
remain visible when renamed, and section IDs use original positions.

Kent references open at grade 3 for Boericke profiles and all grades for Kent
entries. The grade picker can request 1, 2, 3 or all. These are historical
repertory grades. The API accepts an optional grade parameter. Omitting it
preserves the previous source-specific behavior. Selecting a grade resets the
open chapter. In Symptoms, open a rubric to filter its linked medicines by
name, abbreviation and grade. Reset filters restores the list for that rubric.

Run `npx tsx --test scripts/books/profile.test.ts` with the local books.

## Phase 8 - Library statistics

Open Library statistics beside the search box in Medicines or Symptoms. The
dialog reuses the current directory and requests SQL aggregates on first open.
It uses only the reference schema and the bundled Clarke index. Results are
cached for this session like the rest of the library. Restart after importing books.

Directory entries are split by primary source. A Clarke citation on an existing
entry does not add a second record. A profile with text has at least one nonblank
Boericke section, including an introduction. This measures presence, not accuracy.
Rubrics are counted once per chapter. Grade totals count medicine-rubric links.
Chapter bars are relative to the largest chapter. Source and grade bars use
the directory total and total links respectively.

Run `npm run books:stats` to validate the parsed files and generate
`reference-data/dataset-statistics.json`. This offline report includes the bundled
index and compares matching quantities with `backups/books-phase1/dataset-audit.json`
when available. It never imports files into SQL. Unimported changes appear in
this report before they appear in the installed library.

See the [Medicines viva guide](MEDICINES-VIVA.md) for the architecture, regression checks and release checklist.

## Phase 10 import checks

Run `npm run books:validate` before loading a candidate. It checks SQL field
widths including the full chapter and ancestor path, page numbers and medicine
counts. Shorten or correct oversized values at the source after review. The
loader also compares existing Kent codes with incoming names inside the
transaction before replacing book tables. Even a spelling change requires
review. Investigate the original entry before approving a separate correction
migration. Never reuse a prescription-linked code for another medicine.

## Phase 11 identity review

The [Kent review table](KENT-REVIEW.md) records all 20 candidate pairs.
All 59 shared rubrics occur in the Aur-m and Aur-m-n pair. Preserve both
abbreviations and their individual grades. Before staging an installation,
run the review snapshot check, books:validate and checkCompatibility.ts.
See the [release checklist](MEDICINES-VIVA.md#release-checklist)
for the disposable database trial. The snapshot check never runs an import.

## Phase 12 SQL rehearsal

From the app root on Windows, with the local default SQL Server configured,
the reference schema installed and parsed books available, run

```powershell
node_modules/.bin/tsx.cmd scripts/books/trial.ts
node_modules/.bin/tsx.cmd scripts/books/checkCompatibility.ts
```

The first command validates the books and sends a JSON parameter over local
shared memory. SQL reads installed reference column definitions with TOP (0).
All writes use session-local temporary tables, released on disconnect. The test
uses tempdb space for both the loaded books and a snapshot. No patient rows
are copied. The second command separately checks installed identities and
orphan counts in aggregate.

Two committed loads produced 838 registry rows, 6,397 sections, 65,592 rubrics,
447,738 graded associations and 1,728 cross-references. The test checks parent
and link targets, per-rubric counts and Unicode path separators. After clearing
temporary book rows and changing a name, a grade of 4 forces a CHECK constraint
failure. The test rolls back, compares the result against the first load using
EXCEPT in both directions and checks the synthetic Arnica prescription's ID
and name. Both rehearsal runs passed.

This tests a SQL simulation using temporary tables and explicit relationship
checks. It does not run migrations, the production loader's driver and batching,
or actual prescription foreign keys. The configured login lacked database
creation privileges and integrated authentication failed. The disposable
database trial in the viva guide remains open before release.
