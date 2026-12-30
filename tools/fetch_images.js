// 把 spots_data.json 里每个景点的 Commons 图（file 字段）下载成 img/<hash>.jpg（500px 缩略图），并把 img 改成本地相对路径。可重复运行，已下载的跳过。
// 用法：node tools/fetch_images.js tools/spots_data.json img
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const [, , DATA, DIR] = process.argv;
const spots = JSON.parse(fs.readFileSync(DATA, 'utf8'));
const UA = { 'User-Agent': 'hokkaido-trip-page/1.0 (personal travel page)' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(DIR, { recursive: true });
const commons = (file, w) => {
  const n = file.replace(/ /g, '_'), h = crypto.createHash('md5').update(n).digest('hex'), e = encodeURIComponent(n);
  const base = `https://upload.wikimedia.org/wikipedia/commons/${w ? 'thumb/' : ''}${h[0]}/${h.slice(0, 2)}/${e}`;
  return w ? `${base}/${w}px-${e}` : base;
};
async function get(url) {
  for (let t = 0; t < 6; t++) {
    const r = await fetch(url, { headers: UA });
    if (r.status === 429) { await sleep(8000 * (t + 1)); continue; }
    if (!r.ok) return null;
    return Buffer.from(await r.arrayBuffer());
  }
  return null;
}
(async () => {
  for (const s of spots) {
    if (!s.file) { if (!s.official) s.img = ''; continue; } // official：官网图，已手动放进 img/o-*.jpg
    const out = path.join(DIR, crypto.createHash('md5').update(s.file).digest('hex').slice(0, 12) + '.jpg');
    if (!fs.existsSync(out)) {
      // 原图比 500px 小时缩略图会报错，退回原图
      const buf = (await get(commons(s.file, 500))) || (await get(commons(s.file)));
      if (!buf) { console.log('FAIL', s.name, s.file); continue; }
      fs.writeFileSync(out, buf);
      console.log('ok', (buf.length / 1024 | 0) + 'KB', s.name);
      await sleep(1500);
    }
    s.img = path.basename(DIR) + '/' + path.basename(out);
  }
  fs.writeFileSync(DATA, JSON.stringify(spots, null, 2) + '\n');
  console.log('with img', spots.filter(s => s.img).length, '/', spots.length);
})();
