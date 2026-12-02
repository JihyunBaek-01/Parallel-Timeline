#!/usr/bin/env python3
"""Build the restructured GitHub package for the Explore by Work timeline.

Inputs (all local, none of them committed to the public repository):
  source_data/Milestone3_and_4.html   the verified single-file version from Box
  source_data/records_baseline.json   the verified 4,403 baseline records
                                      (row: [type, date, title, description,
                                       archiveUrl, "Work|Work", matchDetail])
  source_data/Chronology_with_URI_and_Title_Final.csv   (Dominic's update)
  source_data/CrossLetters_Verified_updated_final_edit_JB_cleaned_again.csv
  source_data/StuartLetters_with_Files.csv

What the build does:
  1. Splits the single file into index.html + assets/styles.css + assets/app.js.
     No record data remains in the HTML or the JavaScript.
  2. Re-points letter links to the Complete Letters items using only the
     Complete_Item_URI columns of the Cross and Stuart files (961 of 976;
     the one dead Stuart item page is replaced by its scan PDF, as before).
  3. Updates Life Events from Dominic's Chronology: archive links come from
     the Complete Letters URI column only (the Cross column is gone), and
     each linked record also carries the linked letter's Title, which the
     detail window shows. Work mentions for Life Events are recomputed from
     the event text with the same work lexicon as the original build.
  4. Writes the records as small shards: one file per collection per
     five-year period under data/. No single file holds a whole collection or the whole
     dataset, and letter shards hold title/date/recipient and one individual
     archive link only - no letter text anywhere.
  5. Recomputes the work counts and same-period counts from the final
     records and writes them to data/manifest.json (no derived results are
     hard-coded in the JavaScript).

Run:  python3 tools/build_package.py --source-dir source_data --out .
"""
import argparse, csv, json, pathlib, re, sys
from collections import Counter, defaultdict

WORKS = {
    "Scenes of Clerical Life": [r"scenes of clerical life", r"clerical life",
        r"amos barton", r"gilfil", r"janet's repentance", r"janets repentance"],
    "Adam Bede": [r"adam bede"],
    "The Mill on the Floss": [r"mill on the floss"],
    "Silas Marner": [r"silas marner"],
    "Romola": [r"romola\b"],
    "Felix Holt": [r"felix holt"],
    "Middlemarch": [r"middlemarch"],
    "Daniel Deronda": [r"daniel deronda", r"deronda"],
}
WORK_WINDOWS = {"Scenes of Clerical Life": (1856, 1858), "Adam Bede": (1857, 1859),
    "The Mill on the Floss": (1859, 1860), "Silas Marner": (1860, 1861),
    "Romola": (1861, 1863), "Felix Holt": (1865, 1866),
    "Middlemarch": (1869, 1872), "Daniel Deronda": (1874, 1876)}
_pats = {w: [re.compile(r"\b(?:" + t + ")", re.I) for t in terms]
         for w, terms in WORKS.items()}

def tag_works(text):
    hits, detail = [], []
    for w, pats in _pats.items():
        found = [t.replace(r"\b", "") for t, p in zip(WORKS[w], pats) if p.search(text)]
        if found:
            hits.append(w)
            detail.append(f"{w}: Mentioned ({', '.join(found)})")
    return hits, " | ".join(detail)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--source-dir", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--single-file", action="store_true",
                    help="write all records as one data/records.json instead of shards")
    args = ap.parse_args()
    src = pathlib.Path(args.source_dir)
    out = pathlib.Path(args.out)
    (out / "assets").mkdir(parents=True, exist_ok=True)
    (out / "data").mkdir(parents=True, exist_ok=True)

    # ---------- 1. records: baseline + Dominic updates ----------
    records = json.loads((src / "records_baseline.json").read_text(encoding="utf-8"))
    assert len(records) == 4403, len(records)

    # Letter link map: Cross/Stuart item URI -> Complete item URI.
    complete = {}
    with open(src / "CrossLetters_Verified_updated_final_edit_JB_cleaned_again.csv",
              encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            if (r.get("Complete_Item_URI") or "").strip():
                complete[r["Item URI"].strip()] = r["Complete_Item_URI"].strip()
    stuart_file = {}
    with open(src / "StuartLetters_with_Files.csv",
              encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            if (r.get("Complete_Item_URI") or "").strip():
                complete[r["Stuart_Item_URI"].strip()] = r["Complete_Item_URI"].strip()
            if (r.get("file") or "").strip():
                stuart_file[r["Stuart_Item_URI"].strip()] = r["file"].strip()
    repointed = kept = 0
    for a in records:
        a.extend([""] * (8 - len(a)))  # a[7] = linked letter title (Life Events)
        if a[0] != 2:
            continue
        if a[4] in complete:
            a[4] = complete[a[4]]
            repointed += 1
        else:
            kept += 1
    assert repointed == 961 and kept == 15, (repointed, kept)
    dead = "https://georgeeliotarchive.org/items/show/3647"
    pdf_url = stuart_file[dead]
    assert pdf_url.endswith(".pdf"), pdf_url
    fixed = 0
    for a in records:
        if a[0] == 2 and a[4] == dead:
            a[4] = pdf_url
            fixed += 1
    assert fixed == 1, fixed

    # Life Events from Dominic's Chronology (skip its extra title line).
    with open(src / "Chronology_with_URI_and_Title_Final.csv",
              encoding="utf-8-sig", newline="") as f:
        first = f.readline()
        assert first.strip() == "Chronology_with_URI_and_Title", first
        chron = list(csv.DictReader(f))
    assert len(chron) == 2506, len(chron)
    by_key = {(r["Date"], r["Event"].strip()): r for r in chron}
    life_linked = 0
    for a in records:
        if a[0] != 0:
            continue
        row = by_key.get((a[1], a[3].strip()))
        assert row is not None, (a[1], a[3][:80])
        a[3] = row["Event"].strip()
        a[2] = a[3] if len(a[3]) <= 85 else a[3][:82].rsplit(" ", 1)[0] + "…"
        urls = [u.strip() for u in (row.get("Complete Letters URI") or "").split(";")
                if u.strip()]
        a[4] = ";".join(urls)
        titles = [t.strip() for t in (row.get("Title") or "").split(";") if t.strip()]
        a[7] = "; ".join(titles)
        if urls:
            life_linked += 1
        hits, detail = tag_works(a[3])
        a[5], a[6] = "|".join(hits), detail
    print(f"letters: {repointed} re-pointed to Complete, {kept} kept, 1 scan-PDF fix")
    print(f"life events with a Complete Letters link: {life_linked}")

    # Text preparation, applied to the final records after every
    # update above, so no later step can reintroduce unprepared text.
    # The page prints titles and descriptions as plain text, so source
    # markup is removed: <br /> separates two entries inside one
    # record and becomes a space, <em> tags are dropped keeping their
    # text, and &amp; is decoded. Every letter description also ends
    # with the same note about this demo; the note is not record
    # content and is removed.
    demo_tail = (" The letter text is not included in this demo; "
                 "follow the archive link to read it.")

    def clean_text(s):
        if not s:
            return s
        out = s.replace(demo_tail, "")
        out = re.sub(r"\s*<br\s*/?>\s*", " ", out)
        out = re.sub(r"</?em>", "", out)
        out = out.replace("&amp;", "&")
        return out.strip() if out != s else s

    demo_removed = sum(1 for a in records if demo_tail in a[3])
    for a in records:
        a[2] = clean_text(a[2])
        a[3] = clean_text(a[3])
    assert demo_removed == 976, demo_removed

    # ---------- 2. counts recomputed from the final records ----------
    topic_counts = {w: [0, 0, 0] for w in WORKS}
    same_counts = {w: [0, 0, 0] for w in WORKS}
    for a in records:
        topics = a[5].split("|") if a[5] else []
        for w in topics:
            topic_counts[w][a[0]] += 1
        year = int(a[1][:4])
        for w, (y0, y1) in WORK_WINDOWS.items():
            if w not in topics and y0 <= year <= y1:
                same_counts[w][a[0]] += 1
    print("topic counts:", json.dumps(topic_counts, ensure_ascii=False))
    mid = topic_counts["Middlemarch"]
    assert mid == [97, 5, 58], mid  # verified Nov 6 numbers must survive

    # ---------- 3. shards: one file per collection per five-year period ----------
    names = {0: "life", 1: "reading", 2: "letters"}
    shards = defaultdict(list)
    for a in records:
        period_start = int(a[1][:4]) // 5 * 5
        shards[(names[a[0]], period_start)].append(a)
    shard_paths = []
    if args.single_file:
        p = out / "data" / "records.json"
        p.write_text(json.dumps(records, ensure_ascii=False, separators=(",", ":")),
                     encoding="utf-8")
        shard_paths.append("data/records.json")
    else:
        for (coll, period_start), rows in sorted(shards.items()):
            p = out / "data" / f"{coll}-{period_start}.json"
            p.write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")),
                         encoding="utf-8")
            shard_paths.append(f"data/{coll}-{period_start}.json")
    manifest = {"shards": shard_paths, "topicCounts": topic_counts,
                "samePeriodCounts": same_counts,
                "totals": {"life": 2506, "reading": 921, "letters": 976}}
    (out / "data" / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"shards: {len(shard_paths)} files, largest "
          f"{max(len(v) for v in shards.values())} records")

    # ---------- 4. split the verified single file ----------
    html = (src / "Milestone3_and_4.html").read_text(encoding="utf-8")
    style = html[html.index("<style>") + len("<style>"):html.index("</style>")]
    # The work-button row carries two class names in the source page;
    # one of them names this a demo. The other name is kept and the
    # style rules are moved under it, so no demo label remains.
    assert style.count(".demo-searches") == 3
    style = style.replace(".demo-searches", ".topic-searches")
    (out / "assets" / "styles.css").write_text(style.strip() + "\n", encoding="utf-8")
    script = html[html.index("<script>") + len("<script>"):html.index("</script>")]

    def rep(old, new, n=1, where="script"):
        nonlocal script
        assert script.count(old) == n, f"expected {n} of {old[:80]!r}, found {script.count(old)}"
        script = script.replace(old, new)

    # Remove the embedded records; load the shards at run time instead.
    lines = script.split("\n")
    assert any(l.startswith("const RAW_RECORDS=") for l in lines)
    lines = [l for l in lines if not l.startswith("const RAW_RECORDS=")]
    script = "\n".join(lines)
    old_map = next(l for l in lines if l.startswith("const records=RAW_RECORDS.map"))
    rep(old_map,
        "let records=[];\nlet TOPIC_COUNTS={};")
    # TOPIC_COUNTS was defined again on the old mapping line's next line in
    # some builds; drop any remaining hard-coded count objects.
    script = re.sub(r"const TOPIC_COUNTS=\{[^}]*\};", "", script)
    script = re.sub(r"const SAME_PERIOD_COUNTS=\{[^}]*\};",
                    "let SAME_PERIOD_COUNTS={};", script)
    assert "RAW_RECORDS" not in script and 'TOPIC_COUNTS={"' not in script \
        and 'SAME_PERIOD_COUNTS={"' not in script

    # Record windows: show the linked letter's title for Life Events.
    rep("const fields=[['DATE',r.dstr],['COLLECTION',typeOf(r.type).name],['DESCRIPTION',r.description]];",
        "const fields=[['DATE',r.dstr],['COLLECTION',typeOf(r.type).name],['DESCRIPTION',r.description]];\n"
        "   if(r.letterTitle)fields.push(['LINKED LETTER',r.letterTitle]);")

    # Personal-repository presentation: the page and the link label do
    # not name the source archive as the owner of the work. The records
    # themselves (their texts and their item links) are unchanged.
    rep("'View original George Eliot Archive item →'", "'View original item →'")

    # Timeline window: widen the fixed axis from Jan 1820 - Dec 1880 to
    # Jan 1819 - Dec 1886 so every record falls inside it. The month
    # arithmetic is anchored on the start year in three places, the
    # axis labeller in one, and the initial centre moves by the same
    # 12 months so the opening view is unchanged.
    rep("const START=Date.UTC(1820,0,1),END=Date.UTC(1881,0,1),MONTHS=732;",
        "const START=Date.UTC(1819,0,1),END=Date.UTC(1887,0,1),MONTHS=816;")
    rep("function monthDate(i){return new Date(Date.UTC(1820, i, 1))}",
        "function monthDate(i){return new Date(Date.UTC(1819, i, 1))}")
    assert script.count("-1820)*12") == 3
    script = script.replace("-1820)*12", "-1819)*12")
    assert script.count("center=360") == 3
    script = script.replace("center=360", "center=372")
    # The work-button centres are month indexes on the same axis, so
    # they shift by the same 12 months as the axis start.
    rep('"Scenes of Clerical Life":456,"Adam Bede":474,"The Mill on the Floss":486,'
        '"Silas Marner":498,"Romola":516,"Felix Holt":558,"Middlemarch":624,'
        '"Daniel Deronda":678',
        '"Scenes of Clerical Life":468,"Adam Bede":486,"The Mill on the Floss":498,'
        '"Silas Marner":510,"Romola":528,"Felix Holt":570,"Middlemarch":636,'
        '"Daniel Deronda":690')
    rep("// Month index (0 = Nov 1819)", "// Month index (0 = Jan 1819)")

    # Reset view restores the full initial state, including the
    # same-period toggle, which the original handler left untouched.
    rep("activeTopic='';document.querySelectorAll('[data-topic]')",
        "activeTopic='';samePeriod=false;$('samePeriodToggle').checked=false;"
        "document.querySelectorAll('[data-topic]')")

    # The records mapping gains the letterTitle field.
    loader = (
        "// Loads the record shards listed in the data manifest, then draws.\n"
        "// No record data is stored in this file or in the page.\n"
        "async function loadData(){\n"
        " const status=$('searchstatus');\n"
        " try{\n"
        "  const manifest=await(await fetch('data/manifest.json')).json();\n"
        "  TOPIC_COUNTS=manifest.topicCounts;SAME_PERIOD_COUNTS=manifest.samePeriodCounts;\n"
        "  const parts=await Promise.all(manifest.shards.map(async p=>await(await fetch(p)).json()));\n"
        "  const raw=parts.flat();\n"
        "  records=raw.map((a,i)=>({id:'rec-'+i,type:TYPES[a[0]].id,date:new Date(a[1]+'T12:00:00Z'),"
        "dstr:a[1],title:a[2],description:a[3],archiveUrl:a[4],topics:a[5]?a[5].split('|'):[],"
        "matchDetail:a[6],letterTitle:a[7]||''})).filter(r=>!isNaN(r.date));\n"
        "  draw();updateWindowControls();\n"
        " }catch(err){status.textContent='The timeline data could not be loaded. "
        "Serve this folder over HTTP (for example GitHub Pages) and reload.';}\n"
        "}\n")
    # Remove the synchronous first draw; the loader draws after loading.
    rep("\ndraw();\n", "\n")
    script = script.rstrip() + "\n" + loader + "loadData();\n"

    # Comments explain the code only: drop the stale embedded-data notes.
    script = script.replace(
        "// Embedded record data: archival metadata, generated offline.\n", "")
    script = script.replace(
        "// Row: [typeIndex, \"YYYY-MM-DD\", title, description, archiveUrl, "
        "\"Topic|Topic\", \"Topic: Core match (terms) | ...\"]\n",
        "// Shard row: [typeIndex, \"YYYY-MM-DD\", title, description, archiveUrl, "
        "\"Work|Work\", match detail, linked letter title].\n")
    (out / "assets" / "app.js").write_text(script.strip() + "\n", encoding="utf-8")

    # Reuse the verified page as-is: swap the style block for the external
    # stylesheet and the script block for the external script, and replace
    # the old file header (which described a single embedded file).
    index = html
    i, j = index.index("<style>"), index.index("</style>") + len("</style>")
    index = index[:i] + '<link rel="stylesheet" href="assets/styles.css">' + index[j:]
    i, j = index.index("<script>"), index.index("</script>") + len("</script>")
    index = index[:i] + '<script src="assets/app.js"></script>' + index[j:]
    assert index.count("<title>George Eliot Archive — Explore by work</title>") == 1
    index = index.replace("<title>George Eliot Archive — Explore by work</title>",
                          "<title>Explore by Work — Interactive Timeline</title>", 1)
    assert index.count('class="demo-searches topic-searches"') == 1
    index = index.replace('class="demo-searches topic-searches"',
                          'class="topic-searches"', 1)
    old_header = index.split("-->", 1)[0] + "-->"
    new_header = """<!--
Interactive timeline: Life Events, Reading, and Letters on one timeline,
filterable by keyword, by collection, and by one of eight major works.
Selecting a work shows the records that mention it, centred on its
publication years; an optional toggle adds records from the work's
writing-to-publication period, labelled 'Same period' (not mentions).
Data: 4,403 records, loaded at run time from the small per-collection,
per-period files under data/ (Life Events 2,506, Reading 921, Letters 976).
Letters appear as title/date/recipient plus one individual archive link
each; letter links point to the Complete Letters items where a Complete
version exists (961 of 976). No letter text is included.
How to run: serve this folder over HTTP (for example GitHub Pages, or
python3 -m http.server) and open index.html. See README.md.
-->"""
    index = index.replace(old_header, new_header, 1)
    (out / "index.html").write_text(index, encoding="utf-8")

    # ---------- 5. regression checks on the fresh output ----------
    app = (out / "assets" / "app.js").read_text(encoding="utf-8")
    idx = (out / "index.html").read_text(encoding="utf-8")
    assert "RAW_RECORDS" not in app and "RAW_RECORDS" not in idx
    assert "georgeeliotarchive.org/items/show" not in app, "links must live in data only"
    assert "georgeeliotarchive.org/items/show" not in idx
    assert "George Eliot Archive" not in app and "George Eliot Archive" not in idx, \
        "personal-repository presentation must not brand the work as the archive's"
    for banned in ["How to use this timeline", "WHY IT MATCHED", "WORKS MENTIONED",
                   "modehint", "Density view"]:
        assert banned not in idx and banned not in app, banned
    css = (out / "assets" / "styles.css").read_text(encoding="utf-8")
    assert "demo" not in idx.lower() and "demo" not in app.lower() \
        and "demo" not in css.lower(), "demo label left in page, script, or styles"
    total = sum(len(json.loads((out / p).read_text(encoding="utf-8")))
                for p in shard_paths)
    assert total == 4403, total
    letters = [a for p in shard_paths
               for a in json.loads((out / p).read_text(encoding="utf-8"))
               if a[0] == 2]
    assert len(letters) == 976
    comp = sum(1 for a in letters
               if a[4] in set(complete.values()))
    assert comp == 961, comp
    assert sum(1 for a in letters if "/files/" in a[4]) == 1
    for a in letters:  # letter descriptions are address + source only
        assert "this demo" not in a[3], a[2]
        assert a[3].startswith(("Letter to ", "Letter. Source:")), a[3]
    for p in shard_paths:  # no source markup left in titles/descriptions
        for a in json.loads((out / p).read_text(encoding="utf-8")):
            assert "<em" not in a[2] and "<br" not in a[2], a[2]
            assert "<em" not in a[3] and "<br" not in a[3], a[2]
            assert "&amp;" not in a[3], a[2]
    print(f"verified: {total} records in {len(shard_paths)} shards, "
          f"{comp} Complete letter links, no data in HTML/JS")

if __name__ == "__main__":
    main()
