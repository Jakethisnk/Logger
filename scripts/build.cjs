/**
 * Build Logger into dist/ (a static site you can host anywhere, e.g. GitHub Pages).
 *
 *   npm run build            -> dist/
 *   npm run build -- --single -> also dist-single/logger.html, one self-contained file
 *   npm run dev              -> rebuilds on change and serves http://localhost:5173
 */
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');
const args = process.argv.slice(2);
const single = args.includes('--single');
const watch = args.includes('--watch');
const nodePaths = (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean);
const build = new Date().toISOString().replace(/\D/g, '').slice(0, 12);

const options = {
  entryPoints: [path.join(root, 'src/main.tsx')],
  bundle: true,
  outfile: path.join(dist, 'app.js'),
  minify: !watch,
  sourcemap: watch ? 'inline' : false,
  target: ['es2020', 'chrome90', 'safari15', 'firefox90'],
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': watch ? '"development"' : '"production"' },
  loader: { '.svg': 'text' },
  nodePaths,
  logLevel: 'info',
};

function copyPublic() {
  const src = path.join(root, 'public');
  const walk = dir => {
    for (const name of fs.readdirSync(dir)) {
      const from = path.join(dir, name);
      const to = path.join(dist, path.relative(src, from));
      if (fs.statSync(from).isDirectory()) { fs.mkdirSync(to, { recursive: true }); walk(from); continue; }
      if (name === 'sw.js') fs.writeFileSync(to, fs.readFileSync(from, 'utf8').replace('__BUILD__', build));
      else fs.copyFileSync(from, to);
    }
  };
  walk(src);
}

function makeSingle() {
  const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(dist, 'app.css'), 'utf8');
  const js = fs.readFileSync(path.join(dist, 'app.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
  const icon = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(dist, 'icons/icon.svg')).toString('base64');
  const out = html
    .replace(/\s*<link rel="manifest"[^>]*>/, '')
    .replace(/\s*<link rel="apple-touch-icon"[^>]*>/, '')
    .replace(/href="\.\/icons\/icon\.svg"/, `href="${icon}"`)
    .replace(/<link rel="stylesheet" href="\.\/app\.css">/, () => `<style>${css}</style>`)
    .replace(/<script src="\.\/app\.js" defer><\/script>/, () => `<script>${js}</script>`);
  fs.mkdirSync(path.join(root, 'dist-single'), { recursive: true });
  fs.writeFileSync(path.join(root, 'dist-single/logger.html'), out);
  console.log(`  dist-single/logger.html  ${(out.length / 1024).toFixed(0)}kb`);
}

async function main() {
  fs.rmSync(dist, { recursive: true, force: true });
  fs.mkdirSync(dist, { recursive: true });
  copyPublic();
  if (watch) {
    const ctx = await esbuild.context(options);
    await ctx.watch();
    const { port } = await ctx.serve({ servedir: dist, port: 5173 });
    console.log(`Logger dev server: http://localhost:${port}`);
    return;
  }
  await esbuild.build(options);
  if (single) makeSingle();
}

main().catch(err => { console.error(err); process.exit(1); });
