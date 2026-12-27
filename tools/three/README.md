# three.js bundle

`web/vendor/three.pagae.min.mjs` is three.js 0.188.0 (MIT) with only the parts the `.pagae` 3D pages use (see `entry.js`).
Rebuild: `npm i three@0.188.0 esbuild@0.28.2`, then
`npx esbuild entry.js --bundle --minify --format=esm --target=chrome90 --legal-comments=eof --outfile=../../web/vendor/three.pagae.min.mjs`
