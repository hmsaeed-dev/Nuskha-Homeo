# Nuskha | Your OPD and your reference books

**Nuskha is an offline Windows workspace for homoeopathic doctors. Review a patient’s history, look up a symptom in the books and write today’s prescription on the same PC.**

## The 30-second pitch

A patient comes back and says, “Sar dard.” You want to see what you wrote last time. You might also want to check how the repertory lists that symptom.

In Nuskha, open the patient’s history in OPD. In Medicines, type *sar dard*, *سر درد* or *headache* to find the English heading in Kent. Check the source, then decide what to record. Your visits, prescriptions and fees stay on the clinic PC. Once the books are loaded, that whole routine works offline.

## Who it serves

A doctor running a single Windows desk in a homoeopathic clinic. A returning patient brings two different questions. What happened at the last visit? What does the reference book say? Nuskha gives each question its own place. The history belongs to the patient. The library is available to search independently.

## Two-minute demonstration

| Time | Show | Say |
| --- | --- | --- |
| 0–25 s | Open a synthetic returning patient in OPD. | “Here are the previous prescription, follow-up and fee. I can read them beside today’s note.” |
| 25–55 s | Open Medicines and search Symptoms for *sar dard*. Filter to Head. Repeat with *سر درد*. | “Both phrases lead to the same English heading in Kent. I can check ‘Pain, headache in general’ on page 132.” |
| 55–85 s | Try *Beladona*, inspect the spelling suggestion, then open the Belladonna profile. | “I choose the entry. I can search within Boericke’s text and inspect related Kent rubrics by grade.” |
| 85–100 s | Show the source labels and library statistics. | “A Clarke index reference points me to a book. A Boericke profile contains text I can read here. The counts keep those separate.” |
| 100–120 s | Return to OPD and enter a synthetic visit. | “The lookup made no changes to this patient. I choose what to record, set the follow-up and record the fee.” |

## What to emphasise

- **For a doctor** — Begin with a follow-up visit. Demonstrate patient search, repeat prescriptions, reusable macros, printing and dues. Then ask which language the doctor would use to look up a symptom.
- **For a viva** — Show how one medicine code can have several aliases and how one symptom can link to many medicines. Explain why a spelling suggestion needs confirmation. The [viva guide](MEDICINES-VIVA.md) includes diagrams and the test results.
- **For a technical reviewer** — Show the [source review](KENT-REVIEW.md). Kent lists Aur-m and Aur-m-n together in 59 rubrics. Keeping both codes preserves information that a name-based merge would lose.

## What the numbers mean

The local test library has **688 Boericke profiles** and **65,592 Kent symptom headings**. Its 818 registry entries plus 193 additional Clarke index entries give 1,011 directory entries. The candidate reaches 1,031 entries with 20 identities held separately for review. Use the installed Statistics screen during a demonstration. These are source records and do not establish the number of distinct substances.

## Release boundaries

The Windows build is in testing. SQL Server and local book preparation are required. Selected English, Urdu and Roman Urdu expressions map to English text. The library provides reference lookup and makes no treatment recommendations. Inventory, case summaries and multi-branch sync remain planned.

See [book setup](BOOKS.md) and the [release checklist](MEDICINES-VIVA.md#release-checklist) before announcing availability.
