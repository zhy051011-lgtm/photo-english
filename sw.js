var CACHE="photo-english-v15";
var ASSETS=["assets/tf.min.js?v=15","assets/coco-ssd.min.js?v=15","assets/model/model.json?v=15",
"assets/model/group1-shard1of5","assets/model/group1-shard2of5","assets/model/group1-shard3of5",
"assets/model/group1-shard4of5","assets/model/group1-shard5of5"];
self.addEventListener("install",function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(ASSETS); }).then(function(){ return self.skipWaiting(); }));
});
self.addEventListener("activate",function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k!==CACHE; }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener("fetch",function(e){
  var url=new URL(e.request.url);
  if(url.pathname.indexOf("/assets/")>-1){
    e.respondWith(caches.match(e.request).then(function(hit){
      return hit || fetch(e.request).then(function(res){
        var copy=res.clone();
        caches.open(CACHE).then(function(c){ c.put(e.request,copy); });
        return res;
      });
    }));
  }
});
