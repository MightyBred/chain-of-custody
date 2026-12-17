(function () {
  'use strict';
  var K = window.Kit, P = window.Puzzle;
  var NS = 'http://www.w3.org/2000/svg';
  var MIDDLE = ['First officer', 'Evidence bag', 'Patrol car', 'Intake desk', 'Evidence locker',
    'Courier', 'Crime lab', 'Analyst', 'Lab vault', 'Prosecutor'];

  var game = K.start({
    key: 'custody',
    name: 'Chain of Custody',
    help: '<p>Carry the evidence from the <b>crime scene</b> (1) to the <b>courtroom</b> (the last number).</p>' +
      '<p>• Draw one unbroken line that fills <b>every square</b><br>• Pass the numbered stops <b>in order</b><br>• Walls can’t be crossed</p>' +
      '<p>Drag from the end of your line, or tap the next square. Tap anywhere on the line to rewind to it.</p>' +
      '<p class="muted">Each puzzle has exactly one solution.</p>'
  });
  var state = game.state;
  var p = P.generate(game.day, K.rng);
  var n = p.n, size = n * n, adj = P.neighbors(n);
  var walls = {};
  p.walls.forEach(function (w) { walls[w] = true; });

  // Names for the numbered stops, in courtroom order.
  var picked = [];
  for (var s = 0; s < p.stops - 2; s++) picked.push(MIDDLE[Math.floor(s * MIDDLE.length / (p.stops - 2))]);
  var names = ['Crime scene'].concat(picked, ['Courtroom']);
  var start = p.marks.indexOf(1), end = p.marks.indexOf(p.stops);

  if (!state.path || state.path[0] !== start) state.path = [start];
  var path = state.path;

  function svg(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(e);
    return e;
  }
  function cx(i) { return i % n + 0.5; }
  function cy(i) { return ((i / n) | 0) + 0.5; }

  var app = K.$('app');
  var nextNode = K.el('span', { class: 'muted', id: 'left' });
  var timeNode = K.el('span');
  app.appendChild(K.el('div', { class: 'meta' }, [nextNode, timeNode]));

  var board = svg('svg', { id: 'board', viewBox: '-0.04 -0.04 ' + (n + 0.08) + ' ' + (n + 0.08), tabindex: 0,
    role: 'application', 'aria-label': n + ' by ' + n + ' grid. Arrow keys draw the line, Backspace steps back.' });
  app.appendChild(board);
  var fills = [];
  for (var i = 0; i < size; i++) fills.push(svg('rect', { x: i % n, y: (i / n) | 0, width: 1, height: 1, class: 'sq', 'data-i': i }, board));
  var line = svg('polyline', { class: 'trail' }, board);
  var tip = svg('circle', { r: 0.2, class: 'tip' }, board);
  p.walls.forEach(function (w) {
    var ab = w.split('-').map(Number), a = ab[0], b = ab[1];
    var x = a % n, y = (a / n) | 0;
    var at = b === a + 1 ? { x1: x + 1, y1: y, x2: x + 1, y2: y + 1 } : { x1: x, y1: y + 1, x2: x + 1, y2: y + 1 };
    at.class = 'wall';
    svg('line', at, board);
  });
  svg('rect', { x: 0, y: 0, width: n, height: n, class: 'frame' }, board);
  var dots = {};
  p.marks.forEach(function (m, i) {
    if (!m) return;
    var g = svg('g', { class: 'stop' }, board);
    svg('circle', { cx: cx(i), cy: cy(i), r: 0.32 }, g);
    var t = svg('text', { x: cx(i), y: cy(i), dy: '0.35em' }, g);
    t.textContent = m;
    svg('title', {}, g).textContent = names[m - 1];
    dots[i] = g;
  });

  var back = K.el('button', { class: 'btn', text: 'Step back', onclick: stepBack });
  var controls = K.el('div', { class: 'row' }, [back,
    K.el('button', { class: 'btn', text: 'Reset', onclick: reset }),
    K.el('button', { class: 'btn', text: 'Hint', onclick: hint })]);
  app.appendChild(controls);
  var legend = K.el('ol', { id: 'legend' }, names.map(function (nm) { return K.el('li', { text: nm }); }));
  app.appendChild(legend);
  var timer = K.timer(timeNode);

  function nextStop() {
    var k = 1;
    path.forEach(function (c) { if (p.marks[c] === k) k++; });
    return k;
  }

  function paint() {
    var inPath = {};
    path.forEach(function (c) { inPath[c] = true; });
    fills.forEach(function (r, i) { r.classList.toggle('on', !!inPath[i]); });
    line.setAttribute('points', path.map(function (c) { return cx(c) + ',' + cy(c); }).join(' '));
    var head = path[path.length - 1];
    tip.setAttribute('cx', cx(head));
    tip.setAttribute('cy', cy(head));
    tip.style.display = p.marks[head] ? 'none' : '';
    var k = nextStop();
    Object.keys(dots).forEach(function (i) {
      dots[i].classList.toggle('done', !!inPath[i]);
      dots[i].classList.toggle('next', p.marks[i] === k);
    });
    [].forEach.call(legend.children, function (li, i) {
      li.classList.toggle('done', i < k - 1);
      li.classList.toggle('next', i === k - 1);
    });
    nextNode.textContent = state.done ? 'Chain intact' : (size - path.length) + ' squares left';
    back.disabled = path.length < 2;
    controls.hidden = !!state.done;
    if (state.done) showResult();
  }

  function showResult() {
    var hints = state.hints || 0;
    var text = n + '×' + n + ' in ' + K.clock(state.seconds || 0) + (hints ? ' · ' + hints + (hints === 1 ? ' hint' : ' hints') : ' · no hints');
    K.result({ title: 'Evidence admitted', detail: text, share: ['🔗 ' + text] });
  }

  function commit() {
    timer.start();
    if (path.length === size && path[size - 1] === end) {
      K.finish(true);
    } else if (path.length === size) {
      K.toast('The line has to finish at the courtroom.');
    }
    K.persist();
    paint();
  }

  // Try to add square c to the line. Returns true if it was added.
  function extend(c, quiet) {
    var head = path[path.length - 1];
    if (state.done || adj[head].indexOf(c) < 0 || path.indexOf(c) >= 0) return false;
    if (walls[P.edge(head, c)]) return false;
    if (head === end) { if (!quiet) K.toast('The courtroom is the last stop. Fill every square before it.'); return false; }
    var k = nextStop();
    if (p.marks[c] && p.marks[c] !== k) {
      if (!quiet) K.toast('Stop ' + k + ' comes first: ' + names[k - 1] + '.');
      return false;
    }
    path.push(c);
    return true;
  }

  function rewind(c) {
    var at = path.indexOf(c);
    if (at < 0 || at === path.length - 1) return false;
    path.length = at + 1;
    return true;
  }

  function stepBack() {
    if (state.done || path.length < 2) return;
    path.pop();
    commit();
  }

  function reset() {
    if (state.done) return;
    path.length = 1;
    commit();
  }

  function hint() {
    if (state.done) return;
    var good = 1;
    while (good < path.length && path[good] === p.solution[good]) good++;
    state.hints = (state.hints || 0) + 1;
    if (good < path.length) {
      path.length = good;
      K.toast('Backed up to where the line went wrong.');
    } else {
      for (var i = 0; i < 2 && path.length < size; i++) path.push(p.solution[path.length]);
      K.toast('Two steps added.');
    }
    commit();
  }

  // Which square is under the pointer? While dragging, ignore the outer rim so corners aren't clipped.
  function cellAt(ev, loose) {
    var m = board.getScreenCTM();
    if (!m) return -1;
    var x = (ev.clientX - m.e) / m.a, y = (ev.clientY - m.f) / m.d;
    if (x < 0 || y < 0 || x >= n || y >= n) return -1;
    var fx = x % 1, fy = y % 1;
    if (!loose && (fx < 0.12 || fx > 0.88 || fy < 0.12 || fy > 0.88)) return -1;
    return Math.floor(y) * n + Math.floor(x);
  }

  var dragging = false, last = -1;
  board.addEventListener('pointerdown', function (ev) {
    if (state.done) return;
    var c = cellAt(ev, true);
    if (c < 0) return;
    ev.preventDefault();
    dragging = true;
    last = c;
    try { board.setPointerCapture(ev.pointerId); } catch (e) { /* not supported */ }
    if (rewind(c) || extend(c)) commit();
  });
  board.addEventListener('pointermove', function (ev) {
    if (!dragging || state.done) return;
    var c = cellAt(ev, false);
    if (c < 0 || c === last) return;
    last = c;
    var changed = false;
    if (c === path[path.length - 2]) { path.pop(); changed = true; }
    else {
      // A fast drag can jump squares in a straight line; fill them in one at a time.
      var head = path[path.length - 1];
      var step = ((c / n) | 0) === ((head / n) | 0) ? (c > head ? 1 : -1) : c % n === head % n ? (c > head ? n : -n) : 0;
      if (step) {
        for (var at = head + step; extend(at, at !== c); at += step) {
          changed = true;
          if (at === c) break;
        }
      }
    }
    if (changed) commit();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (name) {
    board.addEventListener(name, function () { dragging = false; });
  });

  document.addEventListener('keydown', function (ev) {
    if (state.done || K.$('dlg').open || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var d = { ArrowUp: -n, ArrowDown: n, ArrowLeft: -1, ArrowRight: 1 }[ev.key];
    if (ev.key === 'Backspace') { ev.preventDefault(); stepBack(); return; }
    if (!d) return;
    ev.preventDefault();
    var head = path[path.length - 1], c = head + d;
    if (c < 0 || c >= size || adj[head].indexOf(c) < 0) return;
    if (c === path[path.length - 2]) { path.pop(); commit(); }
    else if (extend(c)) commit();
  });

  paint();
})();
