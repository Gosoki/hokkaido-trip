/* ---------- 景点：地图标点、弹出卡片、列表 ---------- */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const KIND = { go: '比较稳', luck: '看运气', ski: '滑雪场', skip: '1 月初不建议' };
const gmap = q => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
// 一键导航：不写起点，Google 地图就从当前位置开始
const navUrl = (to, via) => 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + encodeURIComponent(to) + (via ? '&waypoints=' + encodeURIComponent(via) : '');
const gimg = q => 'https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(q);
let showSpots = true, showSki = false; // 滑雪场默认不显示
// 评分 0–3：3 = 一生难忘/这里独有/秘境或有纪念意义，2 = 值得专门绕，1 = 顺路可停，0 = 可跳过。可多选，默认只看 2、3 分
const pickScores = new Set([2, 3]);
const scoreOf = p => p.score || 0;
// 「只看野汤」：勾上后只显示 wild 的景点，不管评分和滑雪场开关
let wildOnly = false;
const shown = p => wildOnly ? !!p.wild : (p.kind === 'ski' ? showSki : showSpots) && (pickScores.has(scoreOf(p)) || !!p.famous);
const stars = n => `<span class="stars s${n}" title="评分 ${n} / 3">${n ? '★'.repeat(n) + '<i>' + '★'.repeat(3 - n) + '</i>' : '可跳过'}</span>`;
// 离当前方案路线多远：景点到每天实际道路折线的最短直线距离（km），换方案时重算。dayDist[第几天][景点]，distOf 取各天里最近的
let spotPlan = null, distPlan = null, distOf = [], dayDist = []; // spotPlan 由页面的 show() 设置（这段代码比 curPlan 的声明先跑）
function updateDist() {
  if (!spotPlan || distPlan === spotPlan.id) return;
  distPlan = spotPlan.id;
  dayDist = spotPlan.days.map(d => {
    const l = routeLine(d), segs = l.slice(1).map((q, k) => [l[k], q]);
    return SPOTS.map(p => distToRoute(p, segs));
  });
  distOf = SPOTS.map((p, i) => Math.min(...dayDist.map(a => a[i])));
}
function distToRoute(p, segs) {
  const kx = 111.32 * Math.cos(p.lat * Math.PI / 180), ky = 110.57, P = [p.lon * kx, p.lat * ky];
  let best = Infinity;
  for (const [[a1, o1], [a2, o2]] of segs) {
    const A = [o1 * kx, a1 * ky], B = [o2 * kx, a2 * ky], dx = B[0] - A[0], dy = B[1] - A[1];
    const t = Math.max(0, Math.min(1, ((P[0] - A[0]) * dx + (P[1] - A[1]) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(P[0] - A[0] - t * dx, P[1] - A[1] - t * dy));
  }
  return best;
}
// 顺路 ≤2 km；稍绕路 ≤15 km；再远就是专门跑一趟
const reachOf = (i, d = distOf[i]) => d == null ? '' : d <= 2 ? 'on' : d <= 15 ? 'near' : 'far';
function reachLine(i) {
  const r = reachOf(i), d = distOf[i];
  if (!r) return '';
  const km = d < 1 ? '1 km 内' : '约 ' + Math.round(d) + ' km';
  const id = spotPlan.id;
  const t = { on: `顺路：离 ${id} 路线 ${km}`, near: `稍绕路：离 ${id} 路线直线${km}，来回多开约 ${Math.round(d * 2.5)} km`, far: `离 ${id} 路线较远：直线${km}` }[r];
  return `<p class="reach ${r}">${t}</p>`;
}
function spotInner(p, i) {
  return `${p.img ? `<img src="${esc(p.img)}" alt="${esc(p.name)}" loading="lazy" referrerpolicy="no-referrer">` : '<div class="noimg">没找到可用的照片，点下面「看照片」</div>'}
  <div class="spot-body"><h4><span class="num ${p.kind}">${i + 1}</span>${esc(p.name)}</h4><p class="kind">${KIND[p.kind]}${p.wild ? '<span class="wild-tag">♨ 野汤</span>' : ''}${stars(scoreOf(p))}</p>${reachLine(i)}<p>${esc(p.what)}</p>
  <p class="when"><b>哪天顺路</b>${esc(p.when)}</p><p class="muted">${esc(p.note)}</p>
  <p class="links">${p.closed ? '<b class="warn">冬天封路，开不进去</b>' : `<a class="go" href="${navUrl(p.nav || `${p.lat},${p.lon}`, p.via)}" target="_blank" rel="noopener">导航过去</a>`}<a href="${gmap(p.mq)}" target="_blank" rel="noopener">Google 地图</a><a href="${gimg(p.iq)}" target="_blank" rel="noopener">看照片</a></p>
  ${p.credit ? `<p class="credit">图：${p.page ? `<a href="${esc(p.page)}" target="_blank" rel="noopener">${esc(p.credit)}</a>` : esc(p.credit)}</p>` : ''}</div>`;
}
// 地图上的标点：景点是菱形，滑雪场是三角，3 分的带金圈；点一下弹出卡片
function renderSpots(layer) {
  layer.clearLayers(); updateDist();
  SPOTS.forEach((p, i) => {
    if (!shown(p) || (farView && !wildOnly && scoreOf(p) < 3 && !p.famous && p.kind !== 'ski')) return;
    const icon = L.divIcon({ className: 'pin-wrap', html: `<div class="pin ${p.kind}${scoreOf(p) === 3 ? ' top' : ''}${p.wild ? ' wild' : ''} r-${reachOf(i)}"><span>${i + 1}</span>${p.wild ? '<i class="wm">♨</i>' : ''}</div>`, iconSize: [22, 22], iconAnchor: [11, 11], popupAnchor: [0, -8] });
    const m = L.marker([p.lat, p.lon], { icon, title: p.name, riseOnHover: true, zIndexOffset: scoreOf(p) * 100 });
    if (matchMedia('(max-width: 700px)').matches) m.on('click', () => sheetSpot(i)); // 手机上地图矮，弹窗装不下，用底部面板
    else m.bindPopup(() => spotInner(p, i), { className: 'spot-popup', maxWidth: 290, minWidth: 260, autoPanPadding: [16, 16] });
    if (p.famous) m.bindTooltip(esc(p.famous), { permanent: true, direction: p.labelLeft ? 'left' : 'right', offset: [p.labelLeft ? -10 : 10, 0], className: 'famous-label' });
    layer.addLayer(m);
  });
  requestAnimationFrame(tidyLabels);
}
// 从行程里点景点名字：地图移过去，弹出同一张卡片
const sheetSpot = i => openSheet(esc(SPOTS[i].name), spotInner(SPOTS[i], i));
function openSpot(i) {
  const p = SPOTS[i];
  if (matchMedia('(max-width: 700px)').matches) { map.setView([p.lat, p.lon], 10, { animate: false }); sheetSpot(i); return; }
  document.getElementById('map').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  map.setView([p.lat, p.lon], Math.max(map.getZoom(), 10), { animate: false });
  L.popup({ className: 'spot-popup', maxWidth: 290, minWidth: 260, autoPanPadding: [16, 16] }).setLatLng([p.lat, p.lon]).setContent(spotInner(p, i)).openOn(map);
}
// 列表：可以只看某一天附近的、按名字搜；离路线近的排前面，每类先显示几个，点「再看」展开
const LIST_STEP = 8;
let spotDay = -1, spotQuery = '', listMax = {};
// 简体字也能搜到日文写法的地名
const HAN = { 钏: '釧', 带: '帯', 广: '広', 网: '網', 鸟: '鳥', 鹤: '鶴', 泽: '沢', 泷: '滝', 丰: '豊', 纹: '紋', 别: '別', 汤: '湯', 温: '温', 钻: '鑽', 纳: '納', 岛: '島', 馆: '館', 监: '監', 狱: '獄', 冰: '氷', 罗: '羅', 见: '見', 龙: '竜', 马: '馬', 场: '場', 黄: '黄', 灯: '灯', 园: '園', 驿: '駅', 站: '駅' };
const han = s => s.toLowerCase().replace(/[\u4e00-\u9fff]/g, ch => HAN[ch] || ch);
function renderSpotLists() {
  updateDist();
  const rank = { on: 0, near: 1, far: 2 }, q = han(spotQuery.trim());
  const dist = i => spotDay < 0 ? distOf[i] : dayDist[spotDay]?.[i];
  document.getElementById('ski-sec').hidden = !(showSki || wildOnly || q);
  document.getElementById('spot-days').innerHTML = spotPlan ? [-1, ...spotPlan.days.keys()].map(k =>
    `<button data-spot-day="${k}" aria-pressed="${k === spotDay}">${k < 0 ? '全部' : spotPlan.days[k].date.replace(/（.）/, '')}</button>`).join('') : '';
  ['go', 'luck', 'ski', 'skip'].forEach(k => {
    const items = SPOTS.map((p, i) => [p, i]).filter(([p, i]) => p.kind === k
      && (q ? han(p.name + p.what).includes(q) : wildOnly ? p.wild : pickScores.has(scoreOf(p)))
      && (q || spotDay < 0 || reachOf(i, dist(i)) !== 'far'))
      .sort((a, b) => (rank[reachOf(a[1], dist(a[1]))] ?? 0) - (rank[reachOf(b[1], dist(b[1]))] ?? 0));
    const max = listMax[k] || LIST_STEP, rest = items.length - max;
    document.getElementById('spots-' + k).innerHTML = items.length
      ? items.slice(0, max).map(([p, i]) => `<article class="card spot" id="spot-${i + 1}">${spotInner(p, i)}</article>`).join('')
        + (rest > 0 ? `<button class="more" data-more="${k}">再看 ${Math.min(rest, 24)} 个（还有 ${rest} 个）</button>` : '')
      : '<p class="muted" style="margin:0">这个条件下没有。</p>';
  });
}
function setSpotDay(k) { spotDay = k; listMax = {}; renderSpotLists(); }
document.addEventListener('click', e => {
  const d = e.target.closest('[data-spot-day]'), m = e.target.closest('[data-more]'), s = e.target.closest('[data-spot]');
  if (d) setSpotDay(+d.dataset.spotDay);
  if (m) { listMax[m.dataset.more] = (listMax[m.dataset.more] || LIST_STEP) + 24; renderSpotLists(); }
  if (s) openSpot(+s.dataset.spot);
});
document.getElementById('spot-q').addEventListener('input', e => { spotQuery = e.target.value; listMax = {}; renderSpotLists(); });
renderSpotLists();
document.getElementById('spot-toggle').addEventListener('change', e => { showSpots = e.target.checked; renderSpots(spotLayer); });
// 滑雪场开关同时管地图上的 ▲ 和下面的滑雪场列表（显示不显示在 renderSpotLists 里）
// 浏览器刷新时可能恢复旧的勾选状态，按默认值重设一遍
document.getElementById('ski-toggle').checked = showSki;
document.querySelectorAll('.score-pick input').forEach(x => x.checked = pickScores.has(+x.value));
document.querySelectorAll('.wild-pick input').forEach(x => x.checked = false);
document.getElementById('ski-toggle').addEventListener('change', e => { showSki = e.target.checked; renderSpots(spotLayer); renderSpotLists(); });
// 评分勾选框：地图上方和景点列表上方各一组，互相同步
document.addEventListener('change', e => {
  const wb = e.target.closest('.wild-pick input');
  if (wb) {
    wildOnly = wb.checked;
    document.querySelectorAll('.wild-pick input').forEach(x => x.checked = wildOnly);
    document.querySelectorAll('.score-pick input').forEach(x => x.disabled = wildOnly);
    renderSpots(spotLayer); renderSpotLists(); return;
  }
  const cb = e.target.closest('.score-pick input');
  if (!cb) return;
  const n = +cb.value;
  cb.checked ? pickScores.add(n) : pickScores.delete(n);
  document.querySelectorAll(`.score-pick input[value="${n}"]`).forEach(x => x.checked = cb.checked);
  renderSpots(spotLayer); renderSpotLists();
});
