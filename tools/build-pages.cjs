// Cloudflare Pages 및 정적 배포용 공개 번들(_site) 생성기.
// 저장소의 문서·테스트·도구·DB SQL은 제외하고, 화면 실행에 필요한 정적 파일만 복사한다.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, '_site');

const PUBLIC_FILES = [
  'index.html',
  'app.js',
  'pet-registration-core.js',
  'messaging-core.js',
  'qr-code.js',
  'ad-core.js',
  'ad-api.js',
  'ad-google-view.js',
  'ad-kakao-core.js',
  'ad-kakao-view.js',
  'ad-balances.js',
  'ad-comparison.js',
  'ad-view.js',
  'styles.css',
  'structure-map.css',
  'config.js'
];

function copyDirFiltered(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === 'real' || entry.name === 'raw') continue;
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDirFiltered(s, d);
    else if (entry.isFile()) fs.copyFileSync(s, d);
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

for (const file of PUBLIC_FILES) {
  const src = path.join(ROOT, file);
  if (!fs.existsSync(src)) throw new Error(`필수 공개 파일이 없습니다: ${file}`);
  fs.copyFileSync(src, path.join(OUT, file));
}
copyDirFiltered(path.join(ROOT, 'data'), path.join(OUT, 'data'));

fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
fs.writeFileSync(path.join(OUT, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
fs.writeFileSync(
  path.join(OUT, '_headers'),
  [
    '/*',
    '  X-Robots-Tag: noindex, nofollow',
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: same-origin',
    '  X-Frame-Options: DENY',
    '',
    '/',
    '  Cache-Control: no-cache',
    '',
    '/index.html',
    '  Cache-Control: no-cache',
    ''
  ].join('\n')
);

console.log(`build-pages: ${PUBLIC_FILES.length}개 공개 파일 및 _headers/robots.txt 준비 완료 -> _site`);
