/** Regenerate the PNG app icons from public/icons/icon.svg (needs `npm i -D sharp`). */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const dir = path.join(__dirname, '../public/icons');
const svg = fs.readFileSync(path.join(dir, 'icon.svg'));
// Maskable icons need a full-bleed background with the artwork inside the middle 80%.
const maskable = Buffer.from(
  svg.toString()
    .replace('rx="112"', 'rx="0"')
    .replace('translate(128 96)', 'translate(153 128) scale(0.8)'),
);

(async () => {
  await sharp(svg).resize(192, 192).png().toFile(path.join(dir, 'icon-192.png'));
  await sharp(svg).resize(512, 512).png().toFile(path.join(dir, 'icon-512.png'));
  await sharp(maskable).resize(512, 512).png().toFile(path.join(dir, 'maskable-512.png'));
  console.log('icons written');
})();
