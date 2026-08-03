# Disney slideshow

The public slideshow is available at `/`. Photo uploads and the album library are available at `/admin/`.

## Local setup

1. Copy `disney-slideshow/.env.example` to `disney-slideshow/.env`.
2. Fill in your Cloudinary cloud name and unsigned upload preset.
3. Run `node disney-slideshow/build-config.js` from the repository root.
4. Serve the `disney-slideshow` directory with any static web server.

## Netlify setup

Add these variables under **Site configuration → Environment variables**:

- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_UPLOAD_PRESET`
- `CLOUDINARY_ALBUM_TAG` (optional; defaults to `disney-trip`)

The checked-in `netlify.toml` generates the browser configuration during each deploy.

The upload preset must be an **unsigned** Cloudinary preset, and Cloudinary's **Resource list** restricted media type must be disabled so the slideshow can list tagged photos. Cloud names and unsigned upload presets are necessarily visible to browsers; environment variables remove the setup form and centralize configuration, but they are not private credentials.
