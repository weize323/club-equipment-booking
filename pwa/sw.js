// 最小化 Service Worker：只讓瀏覽器認得這是可安裝的 App；不做任何快取，
// 所以借用資料永遠都是最新的，不會看到舊資料。
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',()=>{});
