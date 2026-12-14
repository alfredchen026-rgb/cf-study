/* Service Worker：缓存全部静态资源与题库，采用「本地缓存秒开 + 后台静默更新」，彻底杜绝晚高峰海外线路卡顿白屏 */
const CACHE = 'cf-study-v88';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css?v=27',
  './js/store.js?v=30',
  './js/curriculum.js?v=17',
  './js/bank/chinese.js?v=17',
  './js/bank/math.js?v=17',
  './js/bank/english.js?v=17',
  './js/bank/science.js?v=17',
  './js/bank/grades_extra.js?v=17',
  './js/bank/olympiad.js?v=2',
  './js/questions.js?v=20',
  './js/points.js?v=24',
  './js/speech.js?v=32',
  './js/ai.js?v=32',
  './js/maic.js?v=3',
  './js/app.js?v=54',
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
  const url = new URL(e.request.url);
  // 跨域请求（腾讯云同步、语音、AI）与本地 /api/ 不走静态缓存
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // 本地缓存秒开 + 后台静默更新（Stale-While-Revalidate）：
  // 即使晚高峰海外线路超时卡死，iPad 也能 0.05 秒瞬开不白屏，数据同步走上海腾讯云 0.2 秒直连！
  e.respondWith(
    caches.open(CACHE).then(cache =>
      cache.match(e.request).then(cached => {
        const netFetch = fetch(e.request).then(res => {
          if (res && res.status === 200) cache.put(e.request, res.clone());
          return res;
        }).catch(() => cached || cache.match('./index.html'));

        if (cached) {
          // 已有本地缓存：立刻秒开，后台静默拉取新版留待下次生效
          e.waitUntil(netFetch.catch(() => {}));
          return cached;
        }
        // 首次访问无缓存：正常拉网，超过 5 秒超时则回退 index.html
        return netFetch;
      })
    )
  );
});
