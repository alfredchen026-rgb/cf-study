/* Service Worker：缓存全部静态资源与题库，确保电脑关机时安卓手机/平板也能离线打开学习 */
const CACHE = 'cf-study-v82';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css?v=25',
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
  './js/ai.js?v=30',
  './js/maic.js?v=1',
  './js/app.js?v=52',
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
  const url = new URL(e.request.url);
  // 同步 API 不走缓存
  if (url.pathname.startsWith('/api/')) return;
  if (e.request.method !== 'GET') return;

  // 网络优先，断网/电脑关机时自动回退本地缓存
  e.respondWith(
    fetch(e.request).then(res => {
      if (res && res.status === 200) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('./index.html')))
  );
});
