# Kent identity review

Compared the saved Kent abbreviation list (kent/kentreme.htm) with the complete
Boericke index headings (boericke/remedies.htm). Labels are lowercased with
spacing normalized. The kent- prefix distinguishes local IDs with a code collision.

**Decision for all 20 pairs** — retain separate records pending review.
The 20309 links below count Kent associations. Shared counts rubrics listing
both candidate codes. Combining each pair would collapse 59 associations.
These figures describe the parsed candidate and make no claim of equivalence.

| Kent ID | Kent heading | Boericke ID | Boericke heading | Links | Shared | Evidence |
|---|---|---|---|---:|---:|---|
| kent-puls | pulsatilla nigricans | puls | pulsatilla pratensis (pulsatilla) | 6094 | 0 | Different full headings |
| kent-merc | mercurius vivus | merc | mercurius solubilis (mercurius - hydrargyrum) | 5562 | 0 | Different second word |
| kent-camph | camphora officinarum | camph | camphora | 1674 | 0 | Added qualifier |
| nat-a | natrum arsenicatum | nat-ar | natrium arsenicosum (natrum arsenicum) | 1292 | 0 | Different endings |
| kent-squil | squilla hispanica | squil | squilla maritima | 972 | 0 | Different second word |
| kent-lyss | lyssin (hydrophobinum) | lyss | lyssinum (hydrophobinum) | 953 | 0 | Shared parenthetical label |
| kent-podo | podophyllum peltatum | podo | podophyllinum (podophyllum) | 893 | 0 | Added qualifier on alias |
| aur-m | aurum muriaticum | aur-m-n | aurum muriaticum natronatum | 828 | 59 | Separate Kent codes |
| kent-manc | mancinella (hippomanes) | manc | mancinella | 643 | 0 | Added parenthetical label |
| kent-hura | hura braziliensis | hura | hura brasiliensis | 597 | 0 | Spelling |
| kent-gran | granatum punica | gran | granatum | 268 | 0 | Added qualifier |
| kent-meli | melilotus alba | meli | melilotus officinalis (melilotus) | 160 | 0 | Different second word |
| kent-still | stillingia sylvatica | still | stillingia silvatica (stillingia) | 151 | 0 | Spelling |
| kent-thea | thea sinensis | thea | thea chinensis (thea) | 145 | 0 | Different second word |
| ant-s | antimonium sulph. auratum | ant-saur | antimonium sulphuratum auratum | 44 | 0 | Abbreviated middle word |
| ars-s-r | arsenicum sulphuratum rubrum | ars-s-f | arsenicum sulphuratum flavum (arsenic trisulph.) | 13 | 0 | Separate Kent codes |
| kent-pin-s | pinus sylvestris | pin-s | pinus silvestris | 12 | 0 | Spelling |
| kent-nit-m-ac | nitro muriatic acid | nit-m-ac | nitromuriaticum acidum (nitro-muriatic acid) | 4 | 0 | Hyphenated alias in Boericke |
| sang-n | sanguinaria nitrica | sangin-n | sanguinarinum nitricum (sanguinarina nitrica) | 3 | 0 | Similar alias with different ending |
| kent-sal-n | salix niger | sal-n | salix nigra | 1 | 0 | Different endings |

Prioritize the largest link counts when checking printed editions. Keep explicit
Kent distinctions intact. For possible aliases, record both edition and page
before changing a mapping. Spelling alone does not establish identity.

Run **npx tsx scripts/books/reviewIdentities.ts** to verify this snapshot.
Use **--write** to regenerate after reviewing changes. This command reads local
files only and never imports data.
