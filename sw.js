// 离线缓存：打开过一次以后，没信号也能看行程、酒店和电话。
// 首页、日历先走网络（4 秒没回来或服务器出错就用存下的），改了行程大家看到的是新的；
// 地图组件、图标、看过的景点照片用存下的。改了 lib/ 或图标要把 CACHE 的版本号加一。
const CACHE = 'hokkaido-v1';
const MAPS = 'hokkaido-map'; // 地图底图，看过的就留着；页面里「存沿途地图」也存在这里，名字要一致
const CORE = ['./', 'lib/leaflet.js', 'manifest.webmanifest', 'icon-192.png', 'trip.ics'];
const HOME = new URL('./', self.registration.scope).pathname;
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== MAPS).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const save = (key, res) => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)); return res; };
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method === 'GET' && url.hostname === 'cyberjapandata.gsi.go.jp') { // 底图：存过就不再下载
    e.respondWith(caches.open(MAPS).then(c => c.match(url.href, { ignoreVary: true }).then(hit => hit || fetch(url.href, { mode: 'cors', credentials: 'omit' }).then(res => { if (res.ok) c.put(url.href, res.clone()).catch(() => {}); return res; }))));
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // 天气不归这里管
  const home = url.pathname === HOME || url.pathname === HOME + 'index.html';
  const key = home ? './' : url.pathname;
  if (home || /\.(ics|webmanifest)$/.test(url.pathname)) {
    const net = fetch(e.request);
    e.waitUntil(net.then(res => res.ok && save(key, res)).catch(() => {}));
    const good = net.then(res => { if (!res.ok) throw 0; return res.clone(); });
    const slow = new Promise((_, no) => setTimeout(no, 4000));
    e.respondWith(Promise.race([good, slow]).catch(() => caches.match(key).then(hit => hit || net)));
  } else if (/\.(js|png|jpe?g|webp)$/.test(url.pathname)) {
    e.respondWith(caches.match(key).then(hit => hit || fetch(e.request).then(res => res.ok ? save(key, res) : res)));
  }
});
