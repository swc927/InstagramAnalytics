# Instagram Analytics by SWC

A privacy friendly Instagram analysis dashboard. Just open index.html, load your official data export JSON files, and explore insights. No cookies and no storage.

## Quick start

1. Download your data from Instagram: https://accountscenter.instagram.com/info_and_permissions/dyi/
2. After the archive arrives, extract it.
3. Open index.html in a modern browser.
4. Click Select your extracted folder or Select one or more JSON files and choose the files from the export.
5. View your insights. Everything runs in your browser.

Tip: Use the Load sample data button to see the interface before you import your own files.

## Supported inputs

This tool tries to handle common export formats. It looks for files named like:

- media.json or posts.json for your posts with timestamps and engagement counts
- likes.json for your actions where you liked content
- comments.json for your actions where you commented
- followers files and following files that contain your relationships. Many exports use string_list_data entries.

It uses best effort matching for varied structures.

## About login with Instagram

If you want live data from Instagram rather than the data export, you need the Instagram Basic Display API or the Graph API. That requires a Meta App ID and a client secret plus a small server to exchange the code for a token. Do not place your secret in client side code.

This project does not set cookies. Third party domains such as Instagram may set their own cookies during authentication which is beyond the control of this page.

## Develop and deploy

- Edit styles.css for the glow look.
- All logic lives in app.js.
- No build steps needed. It is a static site.

### Publish to GitHub Pages

1. Create a new repository on GitHub named instaglow_by_swc.
2. Run these commands in the project folder:

```
git init
git add .
git commit -m "Initial commit for InstaGlow Analytics by SWC"
git branch -M main
git remote add origin https://github.com/<your-username>/instaglow_by_swc.git
git push -u origin main
```

3. In GitHub, open Settings then Pages and choose Deploy from a branch then main and the root folder.
4. Wait for the page to build. Your site will be live on the provided URL.

## License

MIT

## Tool update

Render imported account names as plain text so unusual characters cannot change the table.
