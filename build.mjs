import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const cache = join(homedir(), 'Library/Caches/olgierdwww-build');
const req = createRequire(join(cache, 'index.js'));

let esbuild;
try {
  esbuild = req('esbuild');
} catch {
  mkdirSync(cache, { recursive: true });
  execSync(`npm i esbuild@0.24.0 --silent --no-audit --no-fund --prefix "${cache}"`, { stdio: 'inherit' });
  esbuild = req('esbuild');
}

const pages = ['index.html', 'blog/index.html', 'blog/game-of-probabilities/index.html', 'blog/train-yourself-with-ai/index.html', 'blog/practical-guidelines-for-prompting/index.html', 'privacy.html'];
const js = (code) => esbuild.transformSync(code, { loader: 'js', minify: true, legalComments: 'none', charset: 'utf8' }).code.trim();
const css = (code) => esbuild.transformSync(code, { loader: 'css', minify: true, legalComments: 'none', charset: 'utf8' }).code.trim();

// the visit counter goes right after <body> on every page
const licznik = readFileSync(join(root, 'src', '_licznik.html'), 'utf8');

for (const page of pages) {
  let html = readFileSync(join(root, 'src', page), 'utf8');
  if (!/<body\b[^>]*>/.test(html)) throw new Error(`${page}: no <body> to put the counter after`);
  html = html.replace(/<body\b[^>]*>/, (tag) => `${tag}\n${licznik}`);
  const kept = [];
  const keep = (s) => `\u0000${kept.push(s) - 1}\u0000`;

  html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/g, (whole, attrs, body) => {
    if (/\bsrc=/.test(attrs)) return keep(whole);
    if (/application\/ld\+json/.test(attrs)) return keep(`<script${attrs}>${JSON.stringify(JSON.parse(body))}</script>`);
    if (body.trim().startsWith('window.MOZG=')) {
      mkdirSync(join(root, 'public', 'js'), { recursive: true });
      writeFileSync(join(root, 'public', 'js', 'mozg.js'), body.trim().replace(/;?$/, ';\n'));
      return keep('<script src="js/mozg.js"></script>');
    }
    return keep(`<script${attrs}>${js(body)}</script>`);
  });
  html = html.replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/g, (whole, attrs, body) => keep(`<style${attrs}>${css(body)}</style>`));
  // a claim mark, <!--[s:id]-->, stays in the served page so lint can resolve its citation there
  html = html.replace(/<!--(?!\s*\[[so]:)[\s\S]*?-->/g, '');
  html = html.replace(/\s+/g, ' ').trim();
  html = html.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[Number(i)]);

  mkdirSync(dirname(join(root, 'public', page)), { recursive: true });
  writeFileSync(join(root, 'public', page), html + '\n');
  console.log(`${page}: ${Buffer.byteLength(html)} bytes`);
}
