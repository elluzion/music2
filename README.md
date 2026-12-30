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
[`src/lib/data/content.yaml`](src/lib/data/content.yaml). Edit that file or use
the private admin panel at `/admin`; the public site still requires no
database or environment variables.

### Admin panel (`/admin`)

Set two server-only environment variables to unlock the admin:

```bash
# prints an ADMIN_PASSWORD_HASH value for the password you pass
bun run hash-password "your-password"
# any long random string, e.g.
openssl rand -hex 32
```

```bash
ADMIN_PASSWORD_HASH="scrypt$..." SESSION_SECRET="..." bun run dev
```

If either variable is missing or malformed, `/admin` stays locked with a setup
message while the public site keeps working. The panel edits
`src/lib/data/content.yaml`, can replace preview MP3s under
`static/tracks/<permalink>.mp3`, and includes "Find links" to auto-discover
streaming links server-side (Songlink expansion works when `SONG_LINK_API_KEY`
is set; Spotify/SoundCloud search when `SPOTIFY_CLIENT_ID`/
`SPOTIFY_CLIENT_SECRET` or `SOUNDCLOUD_CLIENT_ID` are set).

Writes need a persistent filesystem (single-node deploy or a local/git flow);
on a read-only/serverless host the panel cannot persist files — content edits
still go through `content.yaml` and a deploy.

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
