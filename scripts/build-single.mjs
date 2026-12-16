/**
 * Bundles index.html + styles.css + src/*.js + assets/face.png into a single
 * compact self-contained HTML file (`dist/hyuksudoku.html`) with the face image
 * embedded only ONCE (reused across board, indicators, and rule icons).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(rootDir, 'styles.css'), 'utf8');
const faceB64 = fs.readFileSync(path.join(rootDir, 'assets/face.png')).toString('base64');
const smartTapB64 = fs.readFileSync(path.join(rootDir, 'assets/smarttap.jpg')).toString('base64');
const jaduB64 = fs.readFileSync(path.join(rootDir, 'assets/jadu.png')).toString('base64');
const boriB64 = fs.readFileSync(path.join(rootDir, 'assets/bori.png')).toString('base64');
const faceDataUrl = `data:image/png;base64,${faceB64}`;
const smartTapDataUrl = `data:image/jpeg;base64,${smartTapB64}`;
const jaduDataUrl = `data:image/png;base64,${jaduB64}`;
const boriDataUrl = `data:image/png;base64,${boriB64}`;

const scriptFiles = [
  'src/palette.js',
  'src/avatar.js',
  'src/sound.js',
  'src/storage.js',
  'src/puzzleEngine.js',
  'src/app.js',
];

const hydrateRuleImagesSnippet = `
;(function () {
  var src = window.HyukAvatar && window.HyukAvatar.DEFAULT_FACE_IMAGE_URL;
  if (!src) return;
  document.querySelectorAll('.rm-face-img').forEach(function (img) { img.src = src; });
})();
`;

const combinedJs =
  scriptFiles
    .map((rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8'))
    .join('\n')
    .replaceAll('./assets/face.png', faceDataUrl) + hydrateRuleImagesSnippet;

const bundled = html
  .replace(/<meta\s+property="og:image"[^>]*>\s*/i, '')
  .replace(/<link\s+rel="(?:manifest|icon|apple-touch-icon)"[^>]*>\s*/gi, '')
  .replaceAll('src="./assets/face.png"', 'src=""')
  .replaceAll('./assets/smarttap.jpg', smartTapDataUrl)
  .replaceAll('./assets/jadu.png', jaduDataUrl)
  .replaceAll('./assets/bori.png', boriDataUrl)
  .replace(/<link\s+rel="stylesheet"\s+href="\.\/styles\.css"\s*\/?>/i, `<style>\n${css}\n</style>`)
  .replace(
    /<!-- Scripts -->[\s\S]*?<\/body>/i,
    `<script>\n${combinedJs}\n</script>\n  </body>`
  );

fs.mkdirSync(distDir, { recursive: true });
const outPath = path.join(distDir, 'hyuksudoku.html');
fs.writeFileSync(outPath, bundled, 'utf8');

const sizeKb = (Buffer.byteLength(bundled, 'utf8') / 1024).toFixed(1);
console.log(`Built single-file game: dist/hyuksudoku.html (${sizeKb} KB)`);
