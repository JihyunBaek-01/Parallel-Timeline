# Explore by Work — Interactive Timeline

**Live page:** https://jihyunbaek-01.github.io/Parallel-Timeline/

A comparative timeline of George Eliot's life events, reading, and letters
that can be filtered by one of eight major works (Scenes of Clerical Life,
Adam Bede, The Mill on the Floss, Silas Marner, Romola, Felix Holt,
Middlemarch, Daniel Deronda). Selecting a work shows the records that
mention it, centred on its publication years. An optional toggle,
"Show same-period records too", adds records from the work's
writing-to-publication period that do not mention it; those records are
labelled "Same period" in their record window, not presented as mentions.

This is the single-data-file variant of the restructured edition of
the earlier single-file web page: the page, the styles, the application
logic, and the data are separate files, and all records are loaded
from one data file at run time. It is the simplest form for handover
and further development. A second variant separates the runtime
data into smaller files by collection and five-year period, which
gives a more granular organization for deployment and maintenance;
it does not prevent users from downloading and recombining the
distributed records, and public deployment of either variant
requires the relevant approval. This variant's one data file holds
every record's metadata in a single download (it still holds no
letter text and no source CSV). No record data is hard-coded in the HTML or the JavaScript, and
no derived counts are hard-coded either — the work counts shown by the
interface are read from `data/manifest.json`, which the build script
recomputes from the records.

## Major features

- Search, zoom/scroll, reset, and per-record detail windows. When a
  search or work selection leaves the current period with no matching
  records, the view moves to the first matching record on its own.
  Search covers all three collections, including Letters.
- The chart area is tall enough (440px) to show all three lanes and
  the date axis beneath them together, without scrolling.
- Work buttons filter all three collections at once; the timeline
  re-centres on the selected work's publication years.
- Same-period toggle (default off), with honest "Same period" labelling.
- Three small unlabelled colour dots switch the background theme
  (warm cream, neutral white, soft sage green). They sit on the search
  row, right after the collection checkboxes. The page contains no
  explanatory text of its own: explanation belongs to the surrounding
  page, outside the embed.
- Record windows show date, collection, and description, plus the
  original archive link. Life Events records that cite a letter also
  show that letter's title ("Linked letter") next to its archive link.
  Record windows do not show "WHY IT MATCHED" or "WORKS MENTIONED".
- Record windows can be minimized, restored, closed, sorted, and
  hidden or shown as a group, and opening an already-open record
  reuses its window. On desktop a window can be dragged by its
  heading, or moved with the arrow keys when its heading is focused.
  Window positions and states are kept for the current session only.
- One header comment per function; every comment in the code explains
  the code only.

## Accessibility and responsive design

- Each collection has its own colour and shape — circles for Life
  Events, squares for Reading, diamonds for Letters — so the
  collections differ by shape as well as colour.
- Three background themes (warm cream, neutral white, soft sage
  green) support different viewing preferences.
- Controls are keyboard-accessible with visible focus indicators
  and accessible names; search results and record counts are
  announced through live status regions.
- Record windows can be moved with the arrow keys on desktop and
  return to a stacked layout on smaller screens.
- Reduced-motion and forced-colours preferences are respected.

These features are intended to improve accessibility. Formal WCAG
conformance and comprehensive assistive-technology testing have
not been established.

## File structure

- `index.html` — page markup only. It loads the stylesheet and the
  script below and contains no record data.
- `assets/styles.css` — all styles.
- `assets/app.js` — the timeline logic. It fetches `data/manifest.json`,
  then the record shards the manifest lists, and renders the timeline
  from them.
- `data/manifest.json` — the shard list, the per-work mention counts and
  same-period counts recomputed at build time, and the record totals.
- `data/records.json` — all 4,403 records in one file, in the shard
  row format the build script documents. There is no downloadable
  copy of any source CSV in this repository.
- `tools/build_package.py` — the build script that regenerates
  everything above from the source data (see "Updating the data").
- `source_data/` — where the build script expects the source files.
  This folder is listed in `.gitignore` and is not part of the
  repository: the source spreadsheets stay in the project file store.

## How to run

The page loads its data files with `fetch`, so it must be served over
HTTP. Do not open `index.html` by double-clicking it: as a local file
(`file://`) it cannot load its data and renders without styling or
records.

- GitHub Pages: publish this repository (Settings → Pages → deploy from
  the main branch) and open the Pages address.
- Locally: run a local server in this folder and open the address it
  prints — on Windows `py -m http.server 8000`, on macOS or Linux
  `python3 -m http.server 8000`, then open `http://localhost:8000/`.
  Keep the terminal running while using the page, stop the server
  with Ctrl+C, and pick another port (for example 8001) if 8000 is
  already in use.

For use on a web page, embed `index.html` as an iframe and put the
explanation text in the page itself, outside the iframe.

## Data and the letter-link rule

- 4,403 records: Life Events 2,506, Reading 921, Letters 976.
- Reading descriptions are the archive evidence notes in full,
  unshortened.
- Letters appear as title, date, and recipient plus one individual
  archive link each. No letter text is included in any file in this
  repository, and no complete letters dataset is included: each letter
  can only be reached through its own archive link, one at a time.
- Letter links point to the **Complete Letters** items where a Complete
  version exists: 961 of 976 letters. Of the remaining 15, which have
  no Complete version, 14 keep their existing link (8 Cross letters
  without a Complete match, 4 Stuart letters with no Complete version,
  and 2 Stuart non-letter rows). The Charlotte Brontë letter of
  1850-11-23 (Stuart item 3647) links to the letter's scan PDF in the
  archive instead, because its item page no longer exists there.
- Life Events links follow the same rule: they come from the
  chronology's Complete Letters URI column only (453 records), and the
  linked letter's title from the chronology's Title column is shown in
  the record window. No Cross links are used.
- Work mentions were computed offline by searching record texts for
  each work's title and its component story titles; a mention is a
  computational match, not proof that a record is about the work.

### Data protection and distribution

The distributed letter records contain metadata and individual
source links rather than full letter transcriptions. The Complete
Letters texts remain under copyright, so this repository contains
no letter text at all, and neither the original Complete Letters
source dataset nor any other source CSV file is included; the
distributed letter records are metadata and individual source
links only.

This variant keeps all record metadata in one data file for ease
of handover. That arrangement is not an access-control mechanism:
a static page must send the records it displays to the browser,
so all client-side data remains accessible to users through
their browsers, and this variant's single file can be downloaded
as one file. Where a public static page must not offer the
records as a single download, the split variant of this package
(one small file per collection per five-year period, with no
single file holding a whole collection) is the appropriate one
to use.

Full-text letter search and restricted data access would require
a server-side implementation. On the archive's own site, features
that search inside letter texts run on a server that checks an
access key and returns only a capped number of matched results,
so the complete CSV is never sent to the browser. Any public
deployment of this version should be subject to approval from
the relevant data owners. Permission to access source materials
does not by itself establish permission to redistribute them.

## Updating the data

The application code does not need to change when the data changes.

1. Put the current source files in `source_data/` under these exact
   names (the build stops with a file-not-found error otherwise):
   - `Milestone3_and_4.html` — the verified single-file version
   - `records_baseline.json` — the verified baseline records
   - `Chronology_with_URI_and_Title_Final.csv` — the chronology with
     its Complete Letters URI and Title columns
   - `CrossLetters_Verified_updated_final_edit_JB_cleaned_again.csv`
   - `StuartLetters_with_Files.csv`
2. Run `python3 tools/build_package.py --source-dir source_data --out build_output --single-file`
3. The script re-points the letter links, refreshes the Life Events
   links and linked letter titles from the chronology, cleans the
   final record texts (source markup and the boilerplate demo note
   are removed at this stage, after every update), recomputes the
   work counts, and rewrites the data file and the manifest. The
   build regenerates the frontend files as well as the data, so
   review the generated output in `build_output/` and replace the
   current application files only after checking it, especially if
   the frontend was modified independently. The script stops with
   an error if a verified total (4,403 records, 961 Complete letter
   links, the Middlemarch counts) does not match.

### Build notes

The build script reconstructs the page, styles, and script from the
single-file source in `source_data/` and overwrites `index.html`,
`assets/app.js`, and `assets/styles.css` in the output folder.
Changes made directly to those separated files are not carried back
into the source and are lost on the next build, so generate into a
separate output folder, review the result, and only then replace
the live files. Do not mix data files from different builds: the
manifest must match the data files it lists.

## Data snapshot and updates

This is a snapshot of the archive data as cleaned and verified in
November 2026. The records live in the files under `data/`, so if the
source data changes, the data files must be regenerated with the build
script above; editing the generated files by hand is not the intended
way to update them. No letter text is included, and the repository
does not contain a complete letters dataset.

## Known limitations

- Timeline range: the timeline covers January 1819 to December 1886,
  the full span of the records, so every record can be reached.
- Work tags: eight work tags across seven letters come from the
  editor's narrative text rather than from the letters themselves.
  They are included in this version as computed, and are recorded
  here as a known limitation.
- A static page must receive the records it displays, so this
  variant's single data file can be downloaded from the page
  source; it holds metadata only, and the split variant exists
  for deployments where that is not acceptable (see "Data
  protection and distribution" above).
- Grouped record lists show at most 40 records at a time; zooming
  in or searching narrows a larger group.
- External archive links may change or become unavailable over time.

## Possible future work

- Server-side search of letter texts with access control (see
  `docs/server-integration.md`).
- A standalone data-preparation pipeline that does not depend on
  the single-file source.
- CSS consolidation: the stylesheet carries layered rules from
  successive designs, and consolidating it needs a full visual
  check afterwards.
- Loading-state handling for the work buttons while the data
  loads, and refreshing the match explanation of already-open
  record windows when the work selection changes.
- The baseline validation values in the build script could move
  into a separate test file when the dataset changes.
- Dataset-derived timeline boundaries: the axis range is fixed to
  the current records' span (January 1819 to December 1886) in the
  source; deriving it from the data at build time would ease
  dataset updates.

## Verification

Verified against the restructured build (December 1, 2026), served
over HTTP and driven in a scripted browser test:

- JavaScript syntax check passed; the page loaded the data file
  and rendered 4,403 records (Life Events 2,506 / Reading 921 /
  Letters 976), with 453 Life Events showing a Complete Letters link
  and its linked letter title.
- Middlemarch shows 97 Life Events / 5 Reading / 58 Letters; with the
  same-period toggle on, 335 / 79 / 106 (160 mentioning + 360
  same-period = 520 records); theme dots switch the theme; All works
  resets the view.
- A keyword search started outside a work selection finds Letters
  records (for example "Charles Bray", 79 records in the view it
  jumps to), and the record window for the 1819-11-22 Life Events
  record shows its linked letter title and its Complete Letters link.
- A record carrying two ';'-joined archive URIs renders two separate
  links ("Archive item 1" / "Archive item 2") with no broken combined
  href.
- No record data, archive item links, or `.csv` references appear in
  `index.html` or `assets/app.js`; all record content lives in the
  files under `data/`.

Worth re-checking by hand after any change: search with a matching
and a non-matching keyword, each collection filter on and off, all
eight work buttons with the same-period toggle on and off, Reset
view (the same-period toggle also returns to off), the
record-window controls, the three themes, keyboard navigation, and
a narrow mobile-width layout.

These checks verify application behaviour and source-link
rendering, not the historical accuracy of every source
relationship or the availability of every external link.
