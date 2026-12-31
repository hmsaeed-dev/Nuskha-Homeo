# Medicines | Phase 9 viva guide

## How the library works

```mermaid
flowchart LR
  A[Local source files] --> B[Parse and normalize]
  B --> C[Validate JSON and report exceptions]
  C --> D[Review and approve]
  D --> E[Transactional SQL import]
  E --> F[Reference tables]
  F --> G[Server book caches]
  G --> H[Symptoms and book text]
  F --> I[Directory]
  J[Bundled Clarke index] --> I
  I --> K[Name and alias search]
  L[Local language vocabulary] --> H
```

Parsing happens separately from app use. The app can search local data without contacting a book website. It still needs its local services and database. See [book preparation](BOOKS.md) for source requirements and the import procedure.

```mermaid
erDiagram
  REMEDIES ||--o{ REMEDY_ALIASES : identifies
  REMEDIES ||--o{ MATERIA_MEDICA_SECTIONS : contains
  REMEDIES ||--o{ RUBRIC_REMEDIES : appears_in
  RUBRICS ||--o{ RUBRIC_REMEDIES : assigns_grade
  RUBRICS o|--o{ RUBRICS : parent
  REMEDIES o|--o{ PRESCRIPTIONS : optional_reference
```

## Demonstration and viva questions

1. **Why keep aliases?** Search Arn and Arnica Montana. Several spellings can point to one permanent code. SQL IDs keep prescriptions linked even if display text changes.
2. **How are errors handled?** Try Beladona. Exact name, abbreviation and alias score 100, 95 and 90. Prefix matches follow. Only a failed literal search with 5–64 letters can trigger spelling suggestions. Bounded edit distance allows one change, or two for long names or certain doubled letters. A suggestion requires user selection.
3. **Why use a dictionary?** Compare headache, sar dard and سر درد. Curated phrases map to English terms before matching word prefixes in chapter and symptom paths. This is predictable and easy to test. Unlisted translations can fail. Filter by chapter and inspect the parent path.
4. **Why separate books?** Kent connects symptoms to remedies through graded links. Boericke provides sections to read. Clarke adds index references. A citation alone supplies no full profile.
5. **Why cache?** Reusing normalized text saves repeated SQL reads and text processing. Each query still scans the cached collection. Memory use and initial load grow with the books. Measure those costs before adding more infrastructure.
6. **Does a higher count mean better quality?** Open Statistics. A directory entry, a profile and a graded link have different units. Counts measure coverage. They cannot establish clinical effectiveness, translation accuracy or that two historical names represent distinct substances.

## Snapshot and reproducible checks

| Quantity | Installed plus index | Parsed candidate plus index |
| --- | ---: | ---: |
| SQL or candidate registry codes | 818 | 838 |
| Additional Clarke index entries | 193 | 193 |
| Directory entries | 1,011 | 1,031 |
| Boericke profiles | 688 | 688 |
| Kent rubrics | 65,592 | 65,592 |
| Graded links | 447,679 | 447,738 |

The 20 extra codes are pending review. No candidate import was performed. Review parser warnings, unresolved references, ambiguous names and source permissions before distribution.

Run from the app root in PowerShell with dependencies and local parsed books available.

```powershell
npm.cmd run books:validate
npm.cmd run books:stats
node_modules/.bin/tsx.cmd --test scripts/books/*.test.ts
node_modules/.bin/tsx.cmd scripts/books/benchmarkSearch.ts
node_modules/.bin/tsx.cmd scripts/books/benchmarkLibrary.ts
npm.cmd run lint
node_modules/.bin/tsc.cmd --noEmit --incremental false
node_modules/.bin/tsc.cmd -p desktop/tsconfig.json --noEmit
```

All 24 tests passed, including checks for SQL field limits and code reassignment. The sample checks 30 names, 30 abbreviations, 30 aliases, 30 synthetic typos and 20 synthetic negatives. Vocabulary tests check every label for 234 targets including English, Roman Urdu and Urdu, and verify each target can match a Kent path. These are deterministic regression checks. Real user accuracy needs independent examples.

| Local warm check | Observed median, ms | Target, ms |
| --- | ---: | ---: |
| Name, slowest of 20 queries | 0.242 | 100 |
| Kent, slowest of three | 9.259 | 300 |
| Boericke text, slowest of three | 6.407 | 500 |
| Arnica cached profile | 0.002 | 200 |

The name benchmark passed 20/20, including 10/10 original cases compared with 6/10 previously. Index construction took 2.57 ms. Names use 21 timed runs per query. The library benchmark supplies in-memory fixtures to service functions and uses seven runs for sar dard, cough, fever and the profile lookup. Timings exclude startup, SQL, network and rendering.

On a configured default local Windows SQL instance, run
`node_modules/.bin/tsx.cmd scripts/books/checkCompatibility.ts`.
This checks installed identities and orphan counts in aggregate. It stages the registry twice in a temporary table and rolls back a deletion. All 818 installed pairs matched, zero dangling prescription references were found and 838 staged rows remained. This exercises registry constraints only.

## Release checklist

**Status** ? candidate for isolated testing. Keep the installed clinic library unchanged until the open checks pass. Publishing the code alone does not install the parsed books.

### Completed locally

- [x] Compare the [baseline audit](DATASET-AUDIT.md) with the candidate coverage above.
- [x] Run validation, tests, lint, TypeScript and the warm benchmarks. The local parsed books are required and excluded from Git.
- [x] Check all 20 [pending identity pairs](KENT-REVIEW.md) against both saved indexes. Preserve separate IDs. Run `node_modules/.bin/tsx.cmd scripts/books/reviewIdentities.ts` to detect drift.
- [x] Run the [temporary SQL rehearsal](BOOKS.md#phase-12-sql-rehearsal) twice. Each run committed two loads and recovered from a forced grade constraint failure. The synthetic prescription retained its original ID and name.

### Open before installation

- [ ] Confirm the target is a new disposable database. Record its name and the candidate commit. Check source permissions and outstanding identity decisions with the reviewer.
- [ ] Run `npm.cmd run db:migrate` and `npm.cmd run db:books` on that database. Expect 838 registry codes, 6,397 sections, 65,592 rubrics, 447,738 graded links and 1,728 cross-references. Expect 1,031 directory entries including Clarke.
- [ ] Create a synthetic prescription in the test app. Record its ID, medicine ID and name. Repeat the production import, restart the app to clear caches and compare every count and the prescription link.
- [ ] Force a mid-import SQL failure on the disposable copy. Verify all previous rows and the prescription survive. A preflight validation failure alone does not exercise rollback.
- [ ] Run `npm.cmd run desktop:build` on the target machine. The CSS worker connection failed under Turbopack here. An isolated Webpack build with precompiled CSS passed after adjusting the staging location in the test copy.
- [ ] Launch the packaged app offline. Repeat the demonstration, check keyboard navigation and Urdu rendering, reopen a profile after restart and record cold startup time.
- [ ] Verify a backup restores on an isolated instance. Record the restore location and test results before scheduling a clinic update. If any check fails, hold deployment and record the failed step.
