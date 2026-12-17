/* Chain of Custody generator: one path through every square, checkpoints in order, one solution. */
(function (root) {
  'use strict';

  function neighbors(n) {
    var out = [];
    for (var i = 0; i < n * n; i++) {
      var r = (i / n) | 0, c = i % n, list = [];
      if (r > 0) list.push(i - n);
      if (c < n - 1) list.push(i + 1);
      if (r < n - 1) list.push(i + n);
      if (c > 0) list.push(i - 1);
      out.push(list);
    }
    return out;
  }

  function edge(a, b) { return a < b ? a + '-' + b : b + '-' + a; }

  // A random path through every square ("backbite" shuffling of a zig-zag).
  function randomPath(n, adj, rnd) {
    var path = [], r, c;
    for (r = 0; r < n; r++) for (c = 0; c < n; c++) path.push(r * n + (r % 2 ? n - 1 - c : c));
    for (var step = 0; step < n * n * 40; step++) {
      var atHead = rnd() < 0.5;
      var end = atHead ? path[0] : path[path.length - 1];
      var v = adj[end][(rnd() * adj[end].length) | 0];
      var j = path.indexOf(v);
      if (atHead) {
        if (j > 1) path = path.slice(0, j).reverse().concat(path.slice(j));
      } else if (j < path.length - 2) {
        path = path.slice(0, j + 1).concat(path.slice(j + 1).reverse());
      }
    }
    return path;
  }

  // Depth-first search for up to `want` solutions. marks[i] is the checkpoint number on square i (0 = none).
  function solve(n, adj, marks, walls, want, limit) {
    var size = n * n, links = [], i, k = 0, start = -1, end = -1;
    for (i = 0; i < size; i++) {
      links.push(adj[i].filter(function (j) { return !walls[edge(i, j)]; }));
      if (marks[i] > k) k = marks[i];
    }
    for (i = 0; i < size; i++) {
      if (marks[i] === 1) start = i;
      if (marks[i] === k) end = i;
    }
    var used = new Uint8Array(size), seen = new Int32Array(size), stack = new Int32Array(size);
    var path = [start], found = [], nodes = 0, stamp = 0, over = false;
    used[start] = 1;

    function viable(head) {
      var free = size - path.length, u, a, d, m;
      for (u = 0; u < size; u++) {
        if (used[u]) continue;
        d = 0;
        for (a = 0; a < links[u].length; a++) {
          m = links[u][a];
          if (!used[m] || m === head) d++;
        }
        if (d < (u === end ? 1 : 2)) return false; // a dead end
      }
      // Every unvisited square must still be reachable.
      stamp++;
      var top = 0, count = 0;
      stack[top++] = head;
      seen[head] = stamp;
      while (top) {
        u = stack[--top];
        for (a = 0; a < links[u].length; a++) {
          m = links[u][a];
          if (!used[m] && seen[m] !== stamp) { seen[m] = stamp; stack[top++] = m; count++; }
        }
      }
      return count === free;
    }

    function walk(head, next) {
      if (path.length === size) {
        if (head === end) found.push(path.slice());
        return;
      }
      if (++nodes > limit) { over = true; return; }
      for (var a = 0; a < links[head].length; a++) {
        var v = links[head][a];
        if (used[v]) continue;
        var mark = marks[v];
        if (mark && mark !== next) continue;
        if (v === end && path.length !== size - 1) continue;
        used[v] = 1;
        path.push(v);
        if (path.length === size || viable(v)) walk(v, mark ? next + 1 : next);
        path.pop();
        used[v] = 0;
        if (over || found.length >= want) return;
      }
    }
    walk(start, 2);
    return { found: found, over: over, nodes: nodes };
  }

  function sizeFor(day) { return [6, 7, 7, 8, 6, 6, 6][(((day - 1) % 7) + 7) % 7]; }
  var STOPS = { 6: 8, 7: 10, 8: 12 };

  function shuffle(list, rnd) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = (rnd() * (i + 1)) | 0, t = list[i];
      list[i] = list[j];
      list[j] = t;
    }
    return list;
  }

  function attempt(n, adj, rnd) {
    var size = n * n, k = STOPS[n], i;
    var path = randomPath(n, adj, rnd);
    var marks = new Array(size).fill(0);
    var gap = (size - 1) / (k - 1);
    var last = 0;
    marks[path[0]] = 1;
    for (i = 2; i < k; i++) {
      var at = Math.round(gap * (i - 1) + (rnd() - 0.5) * gap * 0.7);
      at = Math.max(last + 2, Math.min(size - 1 - 2 * (k - i), at));
      marks[path[at]] = i;
      last = at;
    }
    marks[path[size - 1]] = k;

    var onPath = {}, spare = [];
    for (i = 1; i < size; i++) onPath[edge(path[i - 1], path[i])] = true;
    for (i = 0; i < size; i++) {
      adj[i].forEach(function (j) { if (i < j && !onPath[edge(i, j)]) spare.push(edge(i, j)); });
    }

    var walls = {}, count = 0, guard = 0;
    var LIMIT = 40000;
    for (;;) {
      if (++guard > 80 || count > n * 3) return null;
      var res = solve(n, adj, marks, walls, 2, LIMIT);
      if (!res.over && res.found.length === 1) break;
      var options = [];
      res.found.forEach(function (alt) {
        for (var a = 1; a < alt.length; a++) {
          var e = edge(alt[a - 1], alt[a]);
          if (!onPath[e] && !walls[e]) options.push(e);
        }
      });
      if (!options.length) options = spare.filter(function (e) { return !walls[e]; });
      if (!options.length) return null;
      walls[options[(rnd() * options.length) | 0]] = true;
      count++;
    }
    // Drop every wall the puzzle doesn't need.
    shuffle(Object.keys(walls), rnd).forEach(function (w) {
      delete walls[w];
      var res = solve(n, adj, marks, walls, 2, LIMIT);
      if (res.over || res.found.length !== 1) walls[w] = true;
    });
    return { n: n, marks: marks, stops: k, walls: Object.keys(walls).sort(), solution: path };
  }

  function generate(day, makeRng) {
    var n = sizeFor(day), adj = neighbors(n);
    for (var t = 0; t < 200; t++) {
      var rnd = makeRng(day * 7919 + t * 104729 + 17);
      var p = attempt(n, adj, rnd);
      if (p) { p.tries = t + 1; return p; }
    }
    throw new Error('no puzzle for day ' + day);
  }

  var api = { generate: generate, solve: solve, neighbors: neighbors, edge: edge, sizeFor: sizeFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Puzzle = api;
})(this);
