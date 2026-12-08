/* Service Worker：缓存全部静态资源与题库，确保电脑关机时安卓手机/平板也能离线打开学习 */
const CACHE = 'cf-study-v30';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css?v=10',
  './js/store.js?v=17',
  './js/curriculum.js?v=17',
  './js/bank/chinese.js?v=17',
  './js/bank/math.js?v=17',
  './js/bank/english.js?v=17',
  './js/bank/science.js?v=17',
  './js/bank/grades_extra.js?v=17',
  './js/questions.js?v=17',
  './js/points.js?v=17',
  './js/speech.js?v=17',
  './js/ai.js?v=17',
  './js/app.js?v=17',
  './assets/cf/hero_swat.jpg',
  './assets/cf/hero_fox.jpg',
  './assets/cf/banner_bg.svg'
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
