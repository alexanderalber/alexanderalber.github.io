/* Service worker for walking-tour.html, and for nothing else.

   Why it lives here and not in /assets/js/: a service worker's scope cannot
   reach above its own directory unless the server sends Service-Worker-Allowed,
   which GitHub Pages does not. So the file has to sit in the directory it is
   meant to cover. It is registered with an explicitly NARROWER scope than that
   directory (the tool's own URL prefix), so it controls exactly one page and no
   other tool on this site can be affected by a bug in here.

   Two further safety rails, both deliberate:

   - The fetch handler touches only an allowlist of prefixes, and serves and
     refreshes only things already in the cache. Everything else goes to the
     network as usual.
   - Nothing is cached silently. The page has to send a 'cache' message, which
     the user triggers with a visible button. A visit does not quietly freeze a
     copy of the site.

   Online the network wins and refreshes the copy, offline the copy answers. A
   connection that hangs counts as offline after a few seconds. So an edit to
   the tool or its data needs NO new CACHE name. If the name ever has to change,
   activate moves the old copy over instead of deleting it: someone may be on
   the road with it, and without a network there is nothing to replace it with.
*/

var CACHE = 'tour-v3';
var PREFIX = 'tour-';

// How long a request may hang before the copy answers. After one such wait the
// next requests do not wait again for a while, or a page of a dozen files would
// add up the seconds.
var PATIENCE_MS = 4000;
var IMPATIENT_MS = 60000;
// Per file while saving. Generous, because here nothing can stand in for it.
var SAVE_TIMEOUT_MS = 60000;

var impatientUntil = 0;

var ALLOW = [
  '/miscellaneous/tools/walking-tour.html',
  '/miscellaneous/tools/tour-sw.js',
  '/assets/files/tours/',
  '/assets/js/react.production.min.js',
  '/assets/js/react-dom.production.min.js',
  '/assets/js/htm.js',
  '/assets/js/site-nav.js',
  '/assets/js/icons.js',
  '/assets/css/pico.min.css',
  '/assets/css/custom.css',
  '/assets/img/favicon.svg'
];

function allowed(url) {
  if (url.origin !== self.location.origin) return false;
  for (var i = 0; i < ALLOW.length; i++) {
    if (url.pathname.indexOf(ALLOW[i]) === 0) return true;
  }
  return false;
}

self.addEventListener('install', function (e) {
  self.skipWaiting();
});

/* All caches of this tool, the current one first. More than one exists only
   while a move in activate has not succeeded yet. */
function tourCaches() {
  return caches.keys().then(function (keys) {
    var mine = keys.filter(function (k) { return k.indexOf(PREFIX) === 0; });
    mine.sort(function (a, b) { return (b === CACHE) - (a === CACHE); });
    return Promise.all(mine.map(function (k) { return caches.open(k); }));
  });
}

function lookup(path) {
  return tourCaches().then(function (list) {
    return list.reduce(function (p, cache) {
      return p.then(function (found) {
        return found || cache.match(path).then(function (hit) {
          return hit ? { response: hit, cache: cache } : null;
        });
      });
    }, Promise.resolve(null));
  });
}

function storedPaths() {
  return tourCaches().then(function (list) {
    return Promise.all(list.map(function (c) { return c.keys(); }));
  }).then(function (lists) {
    var seen = {};
    lists.forEach(function (keys) {
      keys.forEach(function (r) { seen[new URL(r.url).pathname] = true; });
    });
    return Object.keys(seen);
  });
}

// Copies one old cache into the current one, and drops it only once every file
// has arrived there. Purely local, so it works without a network.
function moveCache(name) {
  return Promise.all([caches.open(name), caches.open(CACHE)]).then(function (pair) {
    var from = pair[0], to = pair[1];
    return from.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return Promise.all([to.match(k), from.match(k)]).then(function (hits) {
          return hits[0] || !hits[1] ? null : to.put(k, hits[1]);
        });
      }));
    });
  }).then(function () { return caches.delete(name); });
}

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.map(function (k) {
          if (k === CACHE || k.indexOf(PREFIX) !== 0) return null;
          // On failure the old cache stays, and lookup still finds it.
          return moveCache(k).catch(function () { return null; });
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

/* Resolves once the whole body has arrived, not at the headers: a connection
   can also die in the middle of a file. The copy is then refreshed. */
function fromNetwork(req, path, cache) {
  return fetch(req).then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    var store = r.clone();
    return r.clone().arrayBuffer().then(function () {
      impatientUntil = 0;
      return cache.put(path, store).catch(function () { return null; });
    }).then(function () { return r; });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (x) { return; }
  if (!allowed(url)) return;

  // Files that are not stored take the plain network path, exactly as they
  // would without a service worker, and are not stored on the way.
  e.respondWith(
    lookup(url.pathname).catch(function () { return null; }).then(function (found) {
      if (!found) return fetch(req);
      var settled = false;
      var net = fromNetwork(req, url.pathname, found.cache).then(function (r) {
        settled = true;
        return r;
      }, function () {
        settled = true;
        return found.response;
      });
      // A late answer still refreshes the copy for the next visit.
      e.waitUntil(net);
      if (Date.now() < impatientUntil) return found.response;
      return Promise.race([net, new Promise(function (resolve) {
        setTimeout(function () {
          if (!settled) impatientUntil = Date.now() + IMPATIENT_MS;
          resolve(found.response);
        }, PATIENCE_MS);
      })]);
    })
  );
});

// Resolves to null on success and to the path on failure. An existing copy of
// the file is only replaced by a complete new one.
function save(cache, path) {
  var ctl = new AbortController();
  var timer = setTimeout(function () { ctl.abort(); }, SAVE_TIMEOUT_MS);
  return fetch(path, { cache: 'reload', signal: ctl.signal })
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return cache.put(path, r);
    })
    .then(function () { return null; }, function () { return path; })
    .then(function (result) { clearTimeout(timer); return result; });
}

self.addEventListener('message', function (e) {
  var msg = e.data || {};
  var reply = function (payload) {
    if (e.source) e.source.postMessage(payload);
  };
  // The page compares paths with what it needs. count alone cannot tell a
  // complete copy from one that lacks a tour.
  var report = function (failed) {
    return storedPaths().then(function (paths) {
      reply({ type: 'cached', count: paths.length, paths: paths, failed: failed });
    });
  };
  var fail = function (err) { reply({ type: 'error', message: String(err) }); };

  if (msg.type === 'cache') {
    var paths = (msg.paths || []).filter(function (p) {
      try { return allowed(new URL(p, self.location.origin)); } catch (x) { return false; }
    });
    e.waitUntil(
      caches.open(CACHE).then(function (c) {
        // One request per path rather than c.addAll, because addAll rejects
        // the whole batch on a single 404 and then nothing is saved at all.
        return Promise.all(paths.map(function (p) { return save(c, p); }));
      })
        .then(function (results) { return report(results.filter(Boolean)); })
        .catch(fail)
    );
    return;
  }

  if (msg.type === 'clear') {
    e.waitUntil(
      caches.keys()
        .then(function (keys) {
          return Promise.all(keys.map(function (k) {
            return k.indexOf(PREFIX) === 0 ? caches.delete(k) : null;
          }));
        })
        .then(function () { return report([]); })
        .catch(fail)
    );
    return;
  }

  if (msg.type === 'status') {
    e.waitUntil(
      report([]).catch(function () { reply({ type: 'cached', count: 0, paths: [], failed: [] }); })
    );
  }
});
