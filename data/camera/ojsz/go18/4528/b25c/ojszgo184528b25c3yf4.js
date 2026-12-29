var me = this;
var ME = $('#'+me.UUID)[0];

// camera.dvr on the kit: the picture area (camera.live inside it), the bar
// along its top, and the DVR and Events tabs. On the Camera page
// (DATA.tabs == 'header') the page's header holds the tabs and ⚙ and calls
// me.setTab and me.openSettings; anywhere else (the Peers dashboard tile,
// DATA.peer set) the control draws its own tab row with ⚙ at its end
// (rollout design, call 2).
var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var root = ME.querySelector('.cam-dvr');
var pic = ME.querySelector('.cam-pic');
var barT = ME.querySelector('.cam-bar-t');
var rec = ME.querySelector('.cam-rec');
var playEl = ME.querySelector('.cam-play');
var playV = ME.querySelector('.cam-play-v');
var snapEl = ME.querySelector('.cam-snap');
var snapI = ME.querySelector('.cam-snap-i');
var pDvr = ME.querySelector('.cam-p-dvr');
var pEvents = ME.querySelector('.cam-p-events');
var dvrc = ME.querySelector('.cam-dvrc');
var strip = ME.querySelector('.cam-strip');
var lenR = ME.querySelector('.cam-len-r');
var lenV = ME.querySelector('.cam-len-v');
var dl = ME.querySelector('.cam-dl');
var playB = ME.querySelector('.cam-playb');
var daySel = ME.querySelector('.cam-day-s');
var hSel = ME.querySelector('.cam-h'), mSel = ME.querySelector('.cam-m'), sSel = ME.querySelector('.cam-s');
var pageMode = !!(ME.DATA && ME.DATA.tabs == 'header');
me.tab = 'live';
me.paused = false;

me.ready = function(){
  var ui = document.body.ui;
  if (ui) me.uiReady(ui);
  // a page without the kit (an older Peers): bring app.ui; its ready calls
  // this control's uiReady
  else installControl(ME.querySelector('.cam-uiload'), 'app', 'ui', function(){}, {});
};

me.uiReady = function(ui){
  if (me.ui) return;
  me.ui = ui;
  if (!(ui.version >= 5)) {
    // only reachable as a tile on an older Newbound: the Camera page says so itself
    var d = document.createElement('p');
    d.className = 'cam-tooold';
    d.setAttribute('role', 'alert');
    d.textContent = 'Camera needs a newer Newbound on this device. Update Newbound in Peers.';
    root.hidden = true;
    ME.appendChild(d);
    return;
  }
  if (!ME.DATA.peer) me.prefix = '../';
  else me.prefix = '../peer/remote/' + ME.DATA.peer + '/';
  if (!pageMode) {
    root.classList.add('cam-tile');
    ME.querySelector('.cam-tabs').hidden = false;
    tabKeys();
  }
  else ME.querySelector('.cam-tabs').remove();
  me.build();
};

// ---- the tile's own tab row: click, arrows, Home, End (ARIA tabs) ----
function tabKeys(){
  var tabs = Array.prototype.slice.call(ME.querySelectorAll('.cam-tab'));
  tabs.forEach(function(b, i){
    b.addEventListener('click', function(){ me.setTab(b.dataset.id); });
    b.addEventListener('keydown', function(e){
      var j = e.key == 'ArrowRight' ? i + 1 : e.key == 'ArrowLeft' ? i - 1 : e.key == 'Home' ? 0 : e.key == 'End' ? tabs.length - 1 : null;
      if (j === null) return;
      e.preventDefault();
      var n = tabs[(j + tabs.length) % tabs.length];
      n.focus();
      me.setTab(n.dataset.id);
    });
  });
  ME.querySelector('.cam-gear').addEventListener('click', function(){ me.openSettings(this); });
}

me.build = function(){
  json(me.prefix+'camera/status', null, function(result){
    me.status = result.data || {};
    adjustSizes();
    var d = $.extend({}, result.data || {}, { peer: ME.DATA.peer });
    installControl(ME.querySelector('.cam-live'), 'camera', 'live', function(api){
      me.live = api;
      if (me.wantSettings) { me.live.openSettings(me.wantSettings === true ? null : me.wantSettings); me.wantSettings = null; }
    }, d);
    showRec();
    if (me.tab != 'live') me.setTab(me.tab);
  });
  // "Recording" stays true to what the camera does (a keyframe in the last
  // 4 s, camera/status), so it is asked again now and then
  me.recTimer = setInterval(function(){
    if (!ME.isConnected) { clearInterval(me.recTimer); return; }
    if (document.hidden) return;
    json(me.prefix+'camera/status', null, function(r){ if (r && r.data) { me.status = $.extend(me.status || {}, r.data); showRec(); } });
  }, 15000);
};

function showRec(){
  rec.hidden = !(me.status && me.status.recording);
}

// ---- the bar on the picture: what you are looking at ----
function pad(n){ return (n < 10 ? '0' : '') + n; }
function clock(d){ return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }
function dayName(d){
  var t = new Date(), y = new Date(); y.setDate(t.getDate() - 1);
  var md = MONTHS[d.getMonth()] + ' ' + d.getDate() + (d.getFullYear() != t.getFullYear() ? ', ' + d.getFullYear() : '');
  if (d.toDateString() == t.toDateString()) return 'Today, ' + md;
  if (d.toDateString() == y.toDateString()) return 'Yesterday, ' + md;
  return md;
}
function moment(ms){
  var d = new Date(ms), t = new Date(), y = new Date(); y.setDate(t.getDate() - 1);
  var day = d.toDateString() == t.toDateString() ? 'Today' : d.toDateString() == y.toDateString() ? 'Yesterday' : MONTHS[d.getMonth()] + ' ' + d.getDate();
  return day + ', ' + clock(d);
}
function bar(){
  // nothing to show at all (no camera): no bar, and the box is a panel
  var none = me.empty && !me.shown && !me.paused;
  root.classList.toggle('cam-empty', !!none);
  ME.querySelector('.cam-bar').hidden = !!none;
  if (me.paused) barT.textContent = 'Paused while settings are open';
  else if (me.shown) barT.textContent = me.shown;
  else barT.textContent = 'Live';
}
// shown: null for live, or the words for what the picture holds now
function setShown(words){ me.shown = words; bar(); }

// camera.live tells the tile when the settings open and close, and what it
// can show (a picture, or a message in the picture box)
$(ME).on('camera-paused', function(e, on){ me.paused = !!on; bar(); });
$(ME).on('camera-empty', function(e, on){ me.empty = !!on; bar(); });
$(ME).on('camera-status', function(e, status){
  if (status) me.status = status;
  showRec();
  adjustSizes();
  if (me.tab == 'dvr') renderDvrTab();
  if (me.tab == 'events') renderEvents();
});

// ---- tabs ----
me.setTab = function(id){
  if (['live', 'dvr', 'events'].indexOf(id) < 0) id = 'live';
  me.tab = id;
  ME.querySelectorAll('.cam-tab').forEach(function(b){
    var on = b.dataset.id == id;
    b.setAttribute('aria-selected', on ? 'true' : 'false');
    b.tabIndex = on ? 0 : -1;
  });
  pDvr.hidden = id != 'dvr';
  pEvents.hidden = id != 'events';
  stopClip();
  snapEl.hidden = true;
  markThumb(null);
  // Live and Events show the live picture until a recording is picked
  if (id != 'dvr') {
    if (me.live) me.live.pause = false;
    setShown(null);
  }
  if (id != 'live') {
    // the newest recording and the motion switch as they are now
    json(me.prefix+'camera/status', null, function(r){
      if (me.tab != id) return;
      if (r && r.data) { me.status = r.data; showRec(); }
      if (id == 'dvr') renderDvrTab(); else renderEvents();
    });
  }
  adjustSizes();
};

me.openSettings = function(from){
  if (me.live) me.live.openSettings(from);
  else me.wantSettings = from || true;
};

function stopClip(){
  playV.pause();
  playV.removeAttribute('src');
  playV.load();
  playEl.hidden = true;
  root.classList.remove('cam-playing');
  ME.querySelectorAll('.cam-card.on').forEach(function(c){ c.classList.remove('on'); });
}

// a message in a tab: the words, an optional help line, and Camera settings
// when settings can change it
function say(panel, text, settings){
  var m = panel.querySelector('.cam-msg');
  m.textContent = '';
  if (!text) return;
  var d = document.createElement('div');
  d.className = 'cam-say';
  var p = document.createElement('p');
  p.textContent = text;
  d.appendChild(p);
  if (settings) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'nb-btn secondary';
    b.textContent = 'Camera settings';
    b.addEventListener('click', function(){ me.openSettings(b); });
    d.appendChild(b);
  }
  m.appendChild(d);
}

// ---- the DVR tab: off, empty, or the newest recording (CAM-25, CAM-26) ----
function renderDvrTab(){
  if (!me.status) return;   // drawn once camera/status answers (build)
  if (!me.status.dvr) {
    say(pDvr, 'DVR is off. Turn it on in ⚙ Settings.', true);
    dvrc.hidden = true;
    setShown(null);
    if (me.live) me.live.pause = false;
    return;
  }
  if (!me.status.first || !me.status.last) {
    say(pDvr, 'No recordings yet.', false);
    dvrc.hidden = true;
    dl.removeAttribute('href');
    return;
  }
  say(pDvr, null);
  dvrc.hidden = false;
  buildTimePicker();
}

function options(sel, list, value){
  sel.textContent = '';
  list.forEach(function(x){
    var o = document.createElement('option');
    o.value = x.value;
    o.textContent = x.label;
    if (String(x.value) == String(value)) o.selected = true;
    sel.appendChild(o);
  });
}

// Day, then hour : minute : second, each listing only recorded times
// (call 3); a recording covers about two days
function buildTimePicker(){
  var first = me.status.first, last = me.status.last;
  if (!first || !last) return;
  if (!me.dvrtime) me.dvrtime = last;
  else if (me.dvrtime < first) me.dvrtime = first;
  else if (me.dvrtime > last) me.dvrtime = last;
  var cur = new Date(me.dvrtime);
  var y = cur.getFullYear(), mo = cur.getMonth(), da = cur.getDate(), h = cur.getHours(), mi = cur.getMinutes();
  function inRange(a, b){ return b >= first && a <= last; }

  var days = [], d = new Date(first); d.setHours(0, 0, 0, 0);
  while (d.getTime() <= last) {
    var e = new Date(d); e.setDate(d.getDate() + 1);
    if (inRange(d.getTime(), e.getTime() - 1)) days.unshift({ value: d.getTime(), label: dayName(d) });
    d = e;
  }
  var day0 = new Date(y, mo, da).getTime();
  options(daySel, days, day0);

  var hours = [];
  for (var i = 0; i < 24; i++) if (inRange(new Date(y, mo, da, i).getTime(), new Date(y, mo, da, i + 1).getTime() - 1)) hours.push({ value: i, label: pad(i) });
  options(hSel, hours, h);
  var mins = [];
  for (i = 0; i < 60; i++) if (inRange(new Date(y, mo, da, h, i).getTime(), new Date(y, mo, da, h, i + 1).getTime() - 1)) mins.push({ value: i, label: pad(i) });
  options(mSel, mins, mi);
  var secs = [];
  for (i = 0; i < 60; i++) if (inRange(new Date(y, mo, da, h, mi, i).getTime(), new Date(y, mo, da, h, mi, i + 1).getTime() - 1)) secs.push({ value: i, label: pad(i) });
  options(sSel, secs, cur.getSeconds());

  if (me.live) me.live.pause = true;
  me.loadSnap(me.dvrtime);
  buildThumbs();
  adjustSizes();
}

function pickedTime(){
  var day = new Date(Number(daySel.value));
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), Number(hSel.value), Number(mSel.value), Number(sSel.value)).getTime();
}
[daySel, hSel, mSel, sSel].forEach(function(s){
  s.addEventListener('change', function(){
    // a new day starts at its first recorded second; a new hour or minute keeps the rest when it can
    if (s === daySel) me.dvrtime = Math.max(Number(daySel.value), me.status.first);
    else me.dvrtime = pickedTime();
    buildTimePicker();
  });
});

function parseLen(len){ return parseInt(len / 60) + ':' + pad(len % 60); }
lenR.addEventListener('input', function(){ lenV.textContent = parseLen(parseInt(lenR.value)); });
lenR.addEventListener('change', buildThumbs);

// a small picture for every 2 seconds of the clip (CAM-27)
function buildThumbs(){
  if (!me.dvrtime || isNaN(me.dvrtime)) return;
  var start = me.dvrstart = me.dvrtime;
  var len = parseInt(lenR.value) * 1000;
  lenV.textContent = parseLen(len / 1000);
  var stop = me.dvrstop = start + len;
  strip.textContent = '';
  for (var next = start; next <= stop; next += 2000) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'cam-thumb';
    b.dataset.time = next;
    var c = clock(new Date(next));
    b.setAttribute('aria-label', c);
    b.setAttribute('aria-pressed', 'false');
    var img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    img.onerror = function(){ this.onerror = null; this.src = '../app/asset/camera/no_signal.jpg'; };
    img.src = me.prefix + 'camera/keyframe/kf-' + next + '.jpg?timestamp=' + next;
    var l = document.createElement('span');
    l.className = 'cam-tl';
    l.textContent = c;
    b.appendChild(img);
    b.appendChild(l);
    b.addEventListener('click', function(){ stopClip(); me.loadSnap(Number(this.dataset.time)); });
    strip.appendChild(b);
  }
  dl.href = me.prefix + 'camera/play/' + start + '_' + stop + '.mp4';
  dl.removeAttribute('aria-disabled');
  markThumb(me.snapTime);
}

function markThumb(time){
  ME.querySelectorAll('.cam-thumb').forEach(function(b){
    var on = time != null && Number(b.dataset.time) == time;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

me.loadSnap = function(time){
  if (!time || isNaN(time)) return;
  me.snapTime = time;
  snapI.src = me.prefix + 'camera/keyframe/snap-' + time + '.jpg?timestamp=' + time;
  snapI.alt = 'Recorded picture, ' + moment(time);
  snapEl.hidden = false;
  setShown('Recorded · ' + moment(time));
  markThumb(time);
};
snapI.addEventListener('error', function(){ snapI.src = '../app/asset/camera/no_signal.jpg'; });

// a clip: the recording from start to stop, as an MP4 the server joins
function play(start, stop, words){
  markThumb(null);
  if (me.live) me.live.pause = true;
  stopClip();
  playV.src = me.prefix + 'camera/play/' + start + '_' + stop + '.mp4';
  // the picture shown now stays until the clip can play
  playV.onloadedmetadata = function(){ playEl.hidden = false; snapEl.hidden = true; root.classList.add('cam-playing'); adjustSizes(); };
  playV.play().catch(function(){});
  setShown(words || ('Recorded · ' + moment(start)));
}
playB.addEventListener('click', function(){
  if (!(me.dvrstart > 0)) return;
  play(me.dvrstart, me.dvrstop);
});

// ---- the Events tab: motion events, newest first, by day (CAM-30, call 4) ----
function renderEvents(){
  var box = ME.querySelector('.cam-events');
  if (!me.status) return;   // drawn once camera/status answers (build)
  // with motion detection off, the tab says so, and still shows the events
  // recorded while it was on
  var off = !me.status.motion;
  if (off) say(pEvents, 'Motion detection is off. Turn it on in ⚙ Settings.', true);
  var draw = function(result){
    var list = (result && result.data && Array.isArray(result.data)) ? result.data.slice() : [];
    if (me.tab != 'events') return;
    box.textContent = '';
    if (!list.length) { if (!off) say(pEvents, 'No motion events yet.', false); adjustSizes(); return; }
    if (!off) say(pEvents, null);
    list.sort(function(a, b){ return b.time - a.time; });
    var groups = [], cur = null;
    list.forEach(function(ev){
      var key = new Date(ev.time).toDateString();
      if (!cur || cur.key != key) { cur = { key: key, day: new Date(ev.time), list: [] }; groups.push(cur); }
      cur.list.push(ev);
    });
    groups.forEach(function(g){
      var h = document.createElement('h3');
      h.className = 'nb-mlabel cam-day-h';
      var t = document.createElement('span');
      t.textContent = dayName(g.day);
      var n = document.createElement('span');
      n.className = 'nb-count';
      n.textContent = g.list.length;
      h.appendChild(t);
      h.appendChild(n);
      box.appendChild(h);
      var grid = document.createElement('div');
      grid.className = 'cam-grid';
      g.list.forEach(function(ev){
        var frames = ev.frames || [];
        var end = frames.length ? frames[frames.length - 1].time : ev.time;
        var secs = Math.max(2, Math.round((end - ev.time) / 1000) + 2);
        var words = clock(new Date(ev.time)) + ' · ' + secs + ' s';
        var c = document.createElement('button');
        c.type = 'button';
        c.className = 'cam-card';
        var img = document.createElement('img');
        img.alt = '';
        img.loading = 'lazy';
        img.src = me.prefix + 'camera' + ev.jpg;
        var s = document.createElement('span');
        s.textContent = words;
        c.appendChild(img);
        c.appendChild(s);
        c.addEventListener('click', function(){
          play(ev.time - 2000, end + 2000, 'Motion · ' + moment(ev.time) + ' · ' + secs + ' s');
          c.classList.add('on');
        });
        grid.appendChild(c);
      });
      box.appendChild(grid);
    });
    adjustSizes();
  };
  // newest 500 via events_page; an older host (over the peer proxy) lacks
  // it, so fall back to the unpaginated events command
  json(me.prefix+'camera/events_page', 'since=0&limit=500', function(result){
    if (result.status == 'ok' && result.data) draw(result);
    else json(me.prefix+'camera/events', null, draw);
  });
}

// ---- sizes: the picture at the camera's own ratio; on the Camera page its
// height gives way so the open tab's controls start inside the window ----
function adjustSizes(){
  if (!me.status) return;
  var res = me.status.resolution;
  if (typeof res == 'string') res = res.split('x');
  else if (!res) res = ['1920', '1080'];
  var w = parseInt(res[0]), h = parseInt(res[1]);
  if (!(w > 0) || !(h > 0)) { w = 1920; h = 1080; }
  var rot = parseInt(me.status.rotation);
  if (rot == 90 || rot == 270) { var t = w; w = h; h = t; }
  pic.style.aspectRatio = w + ' / ' + h;
  if (!pageMode) return;
  var panel = me.tab == 'dvr' ? pDvr : me.tab == 'events' ? pEvents : null;
  var below = panel ? Math.ceil(panel.getBoundingClientRect().height) + 16 : 0;
  var top = pic.getBoundingClientRect().top + window.scrollY;
  var room = window.innerHeight - top - below - (window.innerWidth < 760 ? 16 : 24);
  pic.style.maxHeight = Math.max(200, Math.floor(room)) + 'px';
}
me.sizer = new ResizeObserver(function(){
  if (!ME.isConnected) { me.sizer.disconnect(); return; }
  adjustSizes();
});
me.sizer.observe(ME);
window.addEventListener('resize', function(){ if (ME.isConnected) adjustSizes(); });
