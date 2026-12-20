## Developing

```bash
# to install the dependencies
bun i

# for development
bun run dev

# to expose on the host
bun run dev --host

# or start the server and open the app in a new browser tab
bun run dev --open
```

## Content

All releases, streaming/download links and social profiles live in
[`src/lib/data/content.yaml`](src/lib/data/content.yaml). Edit that file to
update the site; no database or environment variables are required.

## Adding a release

```bash
bun run new-release "Song Title" 2027-01-15
```

This inserts a template entry with the next free id. Fill in `genre`,
`artUrl`, `streamLinks` (and `tempo`/`key` when known), then drop the
preview MP3 at the path printed by the script (`static/tracks/<permalink>.mp3`).
The template sets `hiddenBeforeRelease: true`: the release stays hidden
server-side until its `releaseDate`, then goes live automatically — pages are
rendered per request, so no redeploy is needed for the date to take effect
(editing the YAML itself still deploys like any other change). `bun run build` fails on duplicate
ids/permalinks and on previews missing from `static/tracks/`.

## Image sample checks

```bash
# synthetic TIFF and Sony lens correction checks
bun run check:samples

# also verify local HEIC/TIFF fixtures and Sony ARW files
bun run check:samples /path/to/image/samples
```

The script always runs small synthetic TIFF and Sony ARW lens corrections. Any
HEIC, TIFF or recognized ARW files (`a6100-16mm.arw`, `zve10.arw`, `test.arw`)
in the given directories are checked too; missing samples are skipped. Set
`IMAGE_SAMPLES_DIR` (colon-separated) instead of passing paths.

## Building

To create a production version of your app:

```bash
bun run build
```

You can preview the production build with `bun run preview`.
