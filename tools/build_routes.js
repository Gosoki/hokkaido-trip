// 重算可见方案每天的地图路线（OSRM，按实际停靠点走），写进页面的 ROUTES。隐藏方案的旧路线不动。
// 用法：node tools/build_routes.js hokkaido-loop.html [--write]   不加 --write 只打印里程和路号，用来核对有没有走冬天封的路
// 停靠点写法：'H0' 前一晚酒店、'H' 当晚酒店、NAV_POS 的 id、或者 [纬度, 经度]（用来把路线定在该走的路上）
const fs = require('fs');
const [, , PAGE, FLAG] = process.argv;
let t = fs.readFileSync(PAGE, 'utf8');
const cut = (a, b) => t.slice(t.indexOf(a), t.indexOf(b));
const { PLANS, NAV_POS, PLACES } = new Function('localStorage', cut('const PLACES = ', '/* ---------- 每天的实际道路') + cut('const NAV_POS = ', 'const posName') + 'return { PLANS, NAV_POS, PLACES };')({ getItem() {}, setItem() {} });
const NAKAGAWA = [44.81, 142.075], WAKASAKANAI = [45.078, 141.647], ONBETSU = [42.894, 143.925], GOYOMAI = [43.36456, 145.7917];
const VIA = {
  T0: [
    ['budget', 'H'],
    ['H0', 'otoineppu', NAKAGAWA, 'enbetsu', 'konpira', 'enbetsu', 'teshio', 'otonrui', WAKASAKANAI, 'H'],
    ['H0', 'wakkanaist', 'fukukou', 'noshappu', 'naruto', 'H'],
    ['H0', 'soya', 'esashi', 'monbetsu', 'H'],
    ['H0', 'kangoku', 'kitahama', 'tennimichi', 'H'],
    ['H0', 'iozan', 'sunayu', 'mashueki', 'mashu', 'mashueki', 'nakashibetsu', 'shibetsu', 'notsuke', 'H'],
    ['H0', GOYOMAI, 'nosappu', 'notsukamafu', 'nemurost', 'swan44', 'akkeshi', 'H'],
    ['H0', 'washo', 'rokkaKushiro', 'tancho', 'koitoi', ONBETSU, 'otsu', 'kofuku', 'H'],
    ['H0', 'rokkaGarden', 'tomamu', 'budget'],
  ],
  T1: { 4: ['H0', 'tennimichi', 'sunayu', 'iozan', 'mashueki', 'mashu', 'mashueki', 'nakashibetsu', 'shibetsu', 'rausu', 'H'],
    5: ['H0', 'shibetsu', 'notsuke', 'nemurost', 'nosappu', 'H'], 6: ['H0', 'nosappu', 'swan44', 'H'],
    7: ['H0', 'akkeshi', 'washo', ONBETSU, 'otsu', 'H'], 8: ['H0', 'kofuku', 'rokkatei', 'budget'] },
  T3: { 4: ['H0', 'ryuhyokan', 'kangoku', 'kitahama', 'tennimichi', 'oshinkoshin', 'H'],
    5: ['H0', 'sunayu', 'iozan', 'mashueki', 'mashu', 'mashueki', 'nakashibetsu', 'shibetsu', 'notsuke', 'H'] },
};
const stay = (p, d) => { const id = d.stay[0], h = p.hotels?.[id], q = PLACES[id]; return h ? [h.lat, h.lon] : [q[2], q[1]]; };
// 两处 OSRM 不按计划走，单独处理：
// 1) 12/31 要走道央道（它抄近道走国道 337、234 号），改用 Valhalla 优先高速，经千歳～札幌之间的北行线
// 2) 道東道トマム～占冠：OpenStreetMap 里一条隧道断开，两家都绕到一般道。E38 是用原始数据接好的这一段（断口约 2 km 直连），前后仍用 OSRM
const E38 = JSON.parse(fs.readFileSync(require('path').join(__dirname, 'e38_tomamu_shimukappu.json'), 'utf8'));
const SHIMUKAPPU_W = [42.97768, 142.407292], TOMAMU_136 = [43.056798, 142.615272], TOMAMU_IC = [43.043149, 142.667175], SHIMIZU_W = [43.037489, 142.785867];
const lenKm = g => g.reduce((s, q, i) => i ? s + Math.hypot((q[0] - g[i - 1][0]) * 111.32 * Math.cos(43.3 * Math.PI / 180), (q[1] - g[i - 1][1]) * 110.57) : 0, 0);
const decode = s => { let i = 0, a = 0, o = 0; const r = [], n = () => { let b, h = 0, x = 0; do { b = s.charCodeAt(i++) - 63; x |= (b & 31) << h; h += 5; } while (b >= 32); return x & 1 ? ~(x >> 1) : x >> 1; }; while (i < s.length) { a += n(); o += n(); r.push([o / 1e6, a / 1e6]); } return r; };
async function valhalla(pts) {
  const locations = pts.map((q, i) => ({ lat: q[0], lon: q[1], type: i && i < pts.length - 1 ? 'through' : 'break' }));
  const j = await (await fetch('https://valhalla1.openstreetmap.de/route', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ locations, costing: 'auto', costing_options: { auto: { use_highways: 1, use_tolls: 1 } }, units: 'km' }), signal: AbortSignal.timeout(30000) })).json();
  return j.trip.legs.flatMap(l => decode(l.shape));
}
// Douglas-Peucker，误差 15 m
function thin(g, tol = 0.015) {
  const xy = g.map(([lon, lat]) => [lon * 111.32 * Math.cos(43.8 * Math.PI / 180), lat * 110.57]), keep = new Uint8Array(g.length), st = [[0, g.length - 1]];
  keep[0] = keep[g.length - 1] = 1;
  while (st.length) {
    const [a, b] = st.pop(), [ax, ay] = xy[a], dx = xy[b][0] - ax, dy = xy[b][1] - ay, L = dx * dx + dy * dy; let m = 0, k = -1;
    for (let i = a + 1; i < b; i++) { const u = L ? Math.max(0, Math.min(1, ((xy[i][0] - ax) * dx + (xy[i][1] - ay) * dy) / L)) : 0, e = Math.hypot(xy[i][0] - ax - u * dx, xy[i][1] - ay - u * dy); if (e > m) { m = e; k = i; } }
    if (m > tol) { keep[k] = 1; st.push([a, k], [k, b]); }
  }
  return g.filter((_, i) => keep[i]).map(([lon, lat]) => [+lat.toFixed(5), +lon.toFixed(5)]);
}
const osrm = async pts => {
  const j = await (await fetch(`https://router.project-osrm.org/route/v1/driving/${pts.map(q => q[1] + ',' + q[0]).join(';')}?overview=full&geometries=geojson&steps=true&continue_straight=false`, { signal: AbortSignal.timeout(30000) })).json();
  if (j.code !== 'Ok') throw new Error(j.code);
  return j;
};
(async () => {
  const out = {};
  for (const [pid, days] of Object.entries(VIA)) {
    const p = PLANS.find(x => x.id === pid);
    for (const [i, via] of Object.entries(days)) {
      const d = p.days[i], pts = via.map(v => Array.isArray(v) ? v : v === 'H' ? stay(p, d) : v === 'H0' ? stay(p, p.days[i - 1]) : NAV_POS[v]);
      if (i === '0' || i === '8') {
        const line = async p => (await osrm(p)).routes[0].geometry.coordinates, e = k => E38[k].map(([a, b]) => [b, a]);
        const g = i === '0' ? await valhalla([pts[0], [42.911797, 141.5494], pts[1]])
          : pid === 'T0' ? [...await line([...pts.slice(0, 3), TOMAMU_136]), ...e('fromTomamu'), ...await line([SHIMUKAPPU_W, pts[3]])]
          : [...await line([...pts.slice(0, 3), SHIMIZU_W, TOMAMU_IC]), ...e('fromE38'), ...await line([SHIMUKAPPU_W, pts[3]])];
        out[d.route.join(',')] = thin(g);
        console.log(`${pid} ${d.date} 拼接 ${lenKm(g).toFixed(0)} km，页面写 ${d.km.match(/\d+/)[0]}，${thin(g).length} 点`);
        continue;
      }
      const j = await osrm(pts);
      const r = j.routes[0], g = thin(r.geometry.coordinates);
      out[d.route.join(',')] = g;
      console.log(`${pid} ${d.date} 算出 ${(r.distance / 1000).toFixed(0)} km，页面写 ${d.km.match(/\d+/)[0]}，${g.length} 点，离路 ${j.waypoints.map(w => Math.round(w.distance)).join('/')} m`);
      r.legs.forEach((l, k) => { const s = []; l.steps.forEach(x => { const n = x.ref || x.name; if (n && x.distance > 1500 && s[s.length - 1] !== n) s.push(n); }); console.log(`   ${via[k]}→${via[k + 1]} ${(l.distance / 1000).toFixed(1)}: ${s.join(' ')}`); });
      await new Promise(f => setTimeout(f, 300));
    }
  }
  if (FLAG !== '--write') return;
  t = t.replace(/const ROUTES = (\{.*?\});(?=\r?\n)/, (_, old) => 'const ROUTES = ' + JSON.stringify({ ...JSON.parse(old), ...out }) + ';');
  fs.writeFileSync(PAGE, t);
})();
