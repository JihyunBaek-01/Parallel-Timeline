# Running this timeline against a key-gated server endpoint

This note describes how the static packages (split-data and
single-data-file variants) can be re-pointed at a server endpoint of
the kind used for the archive's own letter search, where an access
key is checked on the server and the complete letters data is never
sent to the browser. It is a handover note: the server side itself
(the endpoint, the key, and its hosting) belongs to whoever runs the
archive server, and cannot be created from this repository.

## Where the data enters the application

All data loading is isolated in one function, `loadData()` in
`assets/app.js`. It fetches `data/manifest.json`, then the data files
the manifest lists, and converts each row into the record objects the
rest of the code uses. Nothing else in the application knows where
the records came from, so replacing the data source means replacing
only that function.

Record row format (also documented in `tools/build_package.py`):

```
[typeIndex, "YYYY-MM-DD", title, description, archiveUrl,
 "Work|Work", matchDetail, linkedLetterTitle]
```

Letters carry title/date/recipient and one individual archive link
only. No letter text is part of this format.

## What a server variant needs

1. An endpoint (for example a PHP file on the archive server) that
   holds the access key in the server-side file, checks it against
   the key issued by the archive site's plugin, and only then reads
   the source data. The key must never appear in `assets/app.js` or
   in any file a browser can read — a key in browser code is public.
2. A metadata response for drawing the timeline: the endpoint returns
   the record rows above as JSON. Record metadata is not the
   protected material, so the full metadata set may be returned.
3. For any feature that searches *inside letter texts*, a separate
   search response that returns only matched fields and caps the
   number of results (the archive's own search caps at 500), so that
   a match-everything query cannot return the whole collection.
   The complete letters CSV is matched on the server and is never
   downloaded to the front end.

## Client-side change, once the endpoint exists

Replace the body of `loadData()` so it requests the endpoint instead
of `data/manifest.json` and the data files, mapping the response rows
to records in exactly the same way. The manifest's two count objects
(`topicCounts`, `samePeriodCounts`) can be returned by the endpoint
in the same response, or kept in a small static manifest file, since
counts are not protected material either.
