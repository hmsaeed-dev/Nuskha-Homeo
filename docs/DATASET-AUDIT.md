# Medicines dataset audit

Run `npm run books:audit` from Nuskha App. For the default Windows SQL instance over shared memory use `npm run books:audit -- --local-sql`. Local details, hashes and zero-based rubric indexes are in `reference-data/dataset-audit.json`. Keep a copy before regenerating. No clinic records are queried.

## File inventory and SQL reconciliation

Counts derive from migration 002 and parsed JSON. SQL checks compare row counts only. A dash means SQL was unavailable.

| Reference table | Files | Live SQL |
|---|---:|---:|
| remedies | 818 | 818 |
| remedy_aliases | 369 | 369 |
| rubrics | 65592 | 65592 |
| rubric_remedies | 447679 | 447679 |
| rubric_links | 1719 | 1719 |
| materia_medica_sections | 6397 | 6397 |

## Coverage

| Metric | Count |
|---|---:|
| profiles | 688 |
| kentEntries | 130 |
| chapters | 37 |
| withAliases | 336 |
| linked | 627 |
| meanLinksPerCode | 547.28 |
| unknownOccurrences | 38 |

## Integrity and coverage flags

| Metric | Count |
|---|---:|
| errors | 0 |
| duplicateCodes | 0 |
| duplicateProfiles | 0 |
| duplicateNames | 0 |
| missingNames | 0 |
| missingProfile | 0 |
| unknownProfiles | 0 |
| unknownAliases | 0 |
| missingCommon | 8 |
| missingIntro | 2 |
| noSections | 14 |
| emptyProfiles | 0 |
| blankSections | 0 |
| unlinked | 191 |

## Parser review queue

| Metric | Count |
|---|---:|
| boerickePagesMissing | 0 |
| uncertainAbbreviations | 0 |
| looselyMatchedAbbreviations | 15 |
| unknownAbbreviations | 3 |
| restoredFromPageHeadings | 5 |
| headingMismatches | 14 |
| repeatedNames | 30 |
| seeAlsoNotLinked | 268 |

## Historical grades

| Metric | Count |
|---|---:|
| 1 | 292252 |
| 2 | 121667 |
| 3 | 33760 |

## Rubrics by chapter

| Metric | Count |
|---|---:|
| Mind | 4356 |
| Vertigo | 430 |
| Head | 6333 |
| Eye | 1693 |
| Vision | 826 |
| Ear | 1901 |
| Hearing | 145 |
| Nose | 1430 |
| Face | 1987 |
| Mouth | 1518 |
| Teeth | 768 |
| Throat | 982 |
| External Throat | 247 |
| Stomach | 2939 |
| Abdomen | 3275 |
| Rectum | 1203 |
| Stool | 237 |
| Bladder | 714 |
| Kidneys | 246 |
| Prostate Gland | 91 |
| Urethra | 554 |
| Urine | 389 |
| Genitalia Male | 1053 |
| Genitalia Female | 1358 |
| Larynx and Trachea | 667 |
| Respiration | 697 |
| Cough | 1454 |
| Expectoration | 339 |
| Chest | 3163 |
| Back | 3590 |
| Extremities | 15280 |
| Sleep | 990 |
| Chill | 706 |
| Fever | 543 |
| Perspiration | 363 |
| Skin | 1143 |
| Generalities | 1982 |

## Profiles containing each heading

| Metric | Count |
|---|---:|
| Head | 431 |
| Stomach | 296 |
| Female | 257 |
| Fever | 133 |
| Dose | 652 |
| Chest | 47 |
| Back | 104 |
| Sleep | 134 |
| Modalities | 267 |
| Relationship | 541 |
| Eyes | 195 |
| Mind | 189 |
| Face | 144 |
| Abdomen | 199 |
| Respiratory | 255 |
| Extremities | 300 |
| Skin | 275 |
| Mouth | 162 |
| Throat | 137 |
| Urine | 127 |
| Sexual | 5 |
| Heart | 101 |
| Ears | 116 |
| Nose | 151 |
| Rectum | 70 |
| Male | 122 |
| Aconitine | 1 |
| Aconitum Lycotonum | 1 |
| Aconitum Cammarum | 1 |
| Aconitum ferox | 1 |
| Uses | 1 |
| Caution | 1 |
| Urinary | 102 |
| Stool | 93 |
| Back and Extremities | 8 |
| Respiratory Organs | 5 |
| Nose and Throat | 1 |
| Mind and Head | 3 |
| Tongue | 8 |
| Respiration | 3 |
| Tissues | 1 |
| Nerves | 3 |
| Head and Stomach | 1 |
| Non-Homeopathic Uses | 6 |
| Mental | 6 |
| Vitex trifolia | 1 |
| Eyes and Ears | 1 |
| Bones | 2 |
| Nervous System | 2 |
| Stomach and Abdomen | 2 |
| Calc mur | 1 |
| Stool and Anus | 1 |
| Circulatory Organs | 1 |
| Neck and Back | 3 |
| Rectum and Stool | 1 |
| Blood | 1 |
| Spine | 1 |
| Abdomen and Liver | 1 |
| Bowels | 5 |
| Teeth | 2 |
| Urinary Organs | 2 |
| Breast | 1 |
| Kidney | 1 |
| Abdomen and Stool | 1 |
| Gastro-enteric Symptoms | 1 |
| Spleen | 1 |
| Hyosc hydrobrom | 1 |
| Gastro-Intestinal | 2 |
| Gastric | 6 |
| Neck | 1 |
| Physiologic Dosage | 1 |
| Alimentary Canal | 1 |
| Nervous | 1 |
| Non-Homeopathic Preparations and Uses | 1 |
| Genito-urinary | 1 |
| General Symptoms | 1 |
| Antidotes | 1 |
| Cardio-Vascular | 1 |
| Liver | 1 |

## Name search baseline

The Medicines tab uses searchRemedies with common names and aliases. This isolates that function with zero prescription weights and a 60-result limit. Median of 21 warm calls in milliseconds. Excludes UI, book text and SQL. A dash represents no result.

| Query | Target | Actual first | Median ms |
|---|---|---|---:|
| Arn | arn | arn | 0.738 |
| Arnica Montana | arn | arn | 0.678 |
| Arnika | arn | - | 0.69 |
| Nux-v. | nux-v | nux-v | 0.702 |
| nux v | nux-v | nux-v | 0.686 |
| nuxvomica | nux-v | - | 0.727 |
| Nux Vomika | nux-v | - | 0.795 |
| Beladona | bell | - | 0.753 |
| Pinus Canadensis | abies-c | abies-c | 0.819 |
| zzzzzzz | - | - | 0.825 |

## Review order

1. Investigate count differences, invalid references, repeated codes or empty profiles first. The errors list checks parent order, link targets, grades and repeated or unknown codes per rubric.
2. Verify loose and unknown abbreviations against source pages before changing mappings. Inspect heading mismatches and repeated headings in review.json.
3. Review unresolved See pointers and unlinked profiles. Missing sections, introductions or links can reflect book coverage. Counts alone cannot establish transcription accuracy or completeness.
4. Retest spelling and spacing misses after search changes. The parser normalizes headings, the loader assigns one-based rubric IDs, and the directory currently lists only Boericke entries.
