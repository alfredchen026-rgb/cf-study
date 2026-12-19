/* Service Worker：缓存全部静态资源与合并包，兼容 Cloudflare Pages (308 规范路径) 与 Safari，彻底避免 redirections 报错 */
const CACHE = 'cf-study-v121';
const ASSETS = [
  './manifest.json',
  './css/style.css?v=38',
  './js/bundle.student.js?v=30',
  './assets/delta/op_wolf.jpg',
  './assets/delta/op_hackclaw.jpg',
  './assets/delta/op_stinger.jpg',
  './assets/delta/op_weilong.jpg',
  './assets/delta/banner.jpg',
  './assets/delta/gun_m4a1.jpg',
  './assets/delta/gun_vector.jpg?v=2',
  './assets/delta/gun_m7.jpg?v=2',
  './assets/delta/gun_awm.jpg?v=2',
  './assets/delta/gun_pkm.jpg?v=2',
  './assets/delta/maps/map_dam.jpg',
  './assets/delta/maps/map_valley.jpg',
  './assets/delta/maps/map_space.jpg',
  './assets/delta/maps/map_bakkesh.jpg',
  './assets/sfx/rank_up.mp3',
  './assets/sfx/gun_cock.mp3',
  './assets/sfx/gun_loot.mp3',
  './assets/sfx/hit_confirm.mp3',
  './assets/sfx/extract_win.mp3'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // 页面主文档导航不走 SW 拦截，彻底杜绝 Cloudflare Pages /admin.html -> /admin 308 导致的 Safari "Response served by service worker has redirections" 报错！
  if (e.request.mode === 'navigate') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname.endsWith('.html') || url.pathname === '/' || url.pathname === '/admin') return;

  // 静态资源（合并 JS/CSS/图片/音效）采用本地缓存秒开 + 后台静默更新，严禁缓存带 redirected 标记的响应
  e.respondWith(
    caches.open(CACHE).then(cache =>
      cache.match(e.request).then(cached => {
        const netFetch = fetch(e.request).then(res => {
          if (res && res.status === 200 && !res.redirected) cache.put(e.request, res.clone());
          return res;
        }).catch(() => cached);

        if (cached) {
          e.waitUntil(netFetch.catch(() => {}));
          return cached;
        }
        return netFetch;
      })
    )
  );
});
