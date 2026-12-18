var CACHE = "sapporo2027-v17";
var PRECACHE = [
  "./",
  "./index.html",
  "./sapporo-guide-map.png",
  "./otaru-guide-map.png",
  "./day1-route-map.png",
  "./day2-route-map.png",
  "./day3-route-map.png",
  "./day4-route-map.png",
  "./manifest.webmanifest",
  "./icon-180.png",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", function(e){
  e.waitUntil(
    caches.open(CACHE).then(function(c){
      return Promise.all(PRECACHE.map(function(u){
        return c.add(new Request(u, {cache: "reload"})).catch(function(){ return c.add(u).catch(function(){}); });
      }));
    }).then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.map(function(k){ if(k !== CACHE) return caches.delete(k); }));
    }).then(function(){ return self.clients.claim(); })
  );
});

function putInCache(req, res){
  if(!res) return;
  if(!res.ok && res.type !== "opaque") return;
  try{
    var copy = res.clone();
    caches.open(CACHE).then(function(c){ return c.put(req, copy); }).catch(function(){});
  }catch(err){}
}

self.addEventListener("fetch", function(e){
  var req = e.request;
  if(req.method !== "GET") return;
  var url;
  try{ url = new URL(req.url); }catch(err){ return; }
  if(url.protocol !== "http:" && url.protocol !== "https:") return;

  /* 날씨 API·실시간 동기화(Firebase RTDB)는 캐시하지 않는다 */
  if(url.hostname === "api.open-meteo.com") return;
  if(/(^|\.)firebasedatabase\.app$/i.test(url.hostname)) return;

  var sameOrigin = (url.origin === self.location.origin);

  /* 페이지 이동: 온라인이면 최신본을 받아 캐시에도 넣고, 오프라인이면 캐시된 index.html */
  if(req.mode === "navigate"){
    e.respondWith(
      fetch(req).then(function(res){
        putInCache(req, res);
        return res;
      }).catch(function(){
        var scope = self.registration.scope;
        return caches.match(scope + "index.html").then(function(r){
          return r || caches.match(scope) || caches.match(req, {ignoreSearch: true});
        });
      })
    );
    return;
  }

  if(sameOrigin){
    /* 같은 사이트의 정적 파일(지도 PNG·아이콘·매니페스트 등): 캐시 먼저, 없으면 네트워크 */
    e.respondWith(
      caches.match(req, {ignoreSearch: true}).then(function(hit){
        if(hit) return hit;
        return fetch(req).then(function(res){
          putInCache(req, res);
          return res;
        });
      })
    );
    return;
  }

  /* 외부(GitHub 글꼴 등): 네트워크 먼저, 실패하면 캐시 */
  e.respondWith(
    fetch(req).then(function(res){
      putInCache(req, res);
      return res;
    }).catch(function(){
      return caches.match(req, {ignoreSearch: true}).then(function(hit){
        return hit || Response.error();
      });
    })
  );
});
