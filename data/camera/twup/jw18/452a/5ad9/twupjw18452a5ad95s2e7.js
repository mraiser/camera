var me = this;
var ME = $('#'+me.UUID)[0];

// camera.live on the kit: the live picture (MSE video, or stills every ~2 s),
// the picture box's own message when there's no picture, Full screen on the
// glass plate, and Camera settings in the kit's drawer (a sheet on phones),
// with the picture paused while it's open (rollout design, call 5).
var wrap = ME.querySelector('.live-wrap');
var img = ME.querySelector('.live-img');
var vid = ME.querySelector('.live-video');
var fsB = ME.querySelector('.live-fs');
var fsX = ME.querySelector('.live-fsx');
var plateEl = ME.querySelector('.live-plate');
// the glass plate shows only with a button on it (Full screen or its way back)
function plate(){ plateEl.hidden = ME.DATA.controls == false || (fsB.hidden && fsX.hidden); }

me.ready = function(){
  me.status = ME.DATA;
  if (!ME.DATA.peer) me.prefix = "../";
  else me.prefix = "../peer/remote/"+ME.DATA.peer+"/";
  // when nothing on this browser can go full screen (iPhone Safari has no
  // element full screen and no video webkitEnterFullscreen), no button
  me.fsSupported = !!(wrap.requestFullscreen || wrap.webkitRequestFullscreen || vid.webkitEnterFullscreen);
  fsB.hidden = true;
  plate();
  peerName(function(name){ img.alt = 'Live picture from ' + name; });
  // ask available first. Only an ok reply with an empty tree is "no
  // camera"; an error or an unreachable peer says why and tries again,
  // waiting longer each time, never the test card
  checkAvailable(1000);
};

function checkAvailable(delay){
  json(me.prefix+'camera/available', null, function(result){
    if (result && result.status == 'ok') {
      var tree = result.data || {};
      for (var k in tree) { waitStatus(); return; }
      noCamera();
      return;
    }
    cameraError((result && result.msg) ? result.msg : null);
    var next = Math.min((delay || 1000) * 2, 30000);
    // stop trying once this tile has left the page
    setTimeout(function(){ if (ME.isConnected) checkAvailable(next); }, next);
  });
}

function waitStatus(){
  if (me.status.device) { start(); return; }
  json(me.prefix+'camera/status', null, function(result){
    var peer = ME.DATA.peer;
    if (result.data) {
      me.status = ME.DATA = result.data;
      me.status.peer = peer;
      start();
    }
    else setTimeout(function(){ if (ME.isConnected) waitStatus(); }, 1000);
  });
}

// the picture box's message: what's wrong, a help line, and Camera settings
// when the settings can fix it (rollout design, finding 17)
function say(text, help, settings){
  showConnecting(false);
  img.hidden = true;
  vid.hidden = true;
  fsB.hidden = true;
  fsX.hidden = true;
  plate();
  var box = ME.querySelector('.live-say');
  box.querySelector('.live-say-t').textContent = text;
  var h = box.querySelector('.live-say-h');
  h.textContent = help || '';
  h.hidden = !help;
  box.querySelector('.live-set').hidden = !settings;
  box.hidden = false;
  $(ME).trigger('camera-empty', [true]);
}
ME.querySelector('.live-set').addEventListener('click', function(){ me.openSettings(this); });

// no camera: the sentence, no test card, no polling
function noCamera(){
  say('No camera found.', 'Check the cable, then reload the page.', true);
  peerName(function(name){ ME.querySelector('.live-say-t').textContent = 'No camera found on ' + name + '.'; });
}

// cameras are attached but the settings name none
function noDevice(){
  say('Choose a camera in ⚙.', null, true);
}

// the camera couldn't be reached (an error reply, a peer down): say why;
// the backoff keeps trying
function cameraError(reason){
  if (reason) { say(reason, null, false); return; }
  say('', null, false);
  peerName(function(name){ ME.querySelector('.live-say-t').textContent = "Can't reach " + name + "."; });
}

// the viewing device's own peer list names the peer; local is this machine
function peerName(cb){
  if (!ME.DATA.peer) { cb('this machine'); return; }
  json('../peer/peers', null, function(r){
    var list = (r && r.data && r.data.list) || (r && r.data) || [];
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      if (p && (p.id == ME.DATA.peer || p.uuid == ME.DATA.peer)) { cb(p.displayname || p.name || ME.DATA.peer); return; }
    }
    cb(ME.DATA.peer);
  });
}

// Live view, best transport first: with MSE, play the camera/live
// fragmented-MP4 stream in a video element; on any failure fall back to
// stills every ~2 s.
function start(){
  // a camera is there but none is chosen yet (never saved, or an old save
  // wrote "null"): say so rather than ask for snapshot?device=null
  var dev = me.status && me.status.device;
  if (!dev || dev == 'null') { noDevice(); return; }
  ME.querySelector('.live-say').hidden = true;
  $(ME).trigger('camera-empty', [false]);
  img.hidden = !img.getAttribute('src');
  if (me.fsSupported) fsB.hidden = false;
  plate();
  showConnecting(true);
  // camera.live streams with DVR off too (the server opens the camera for
  // viewers); a peer that can't answers 404, and the tile falls back to stills
  if (window.MediaSource && !me.msefailed && !me.pause) startMSE();
  else next();
}

// "Connecting…" while the stream starts; it goes when the first picture (or
// the no-signal card) arrives
function showConnecting(on){
  ME.querySelector('.live-connecting').hidden = !on;
}

// The exact codec rides in the stream: read it from the codec config box of
// the init segment (first fetch chunk) so any camera profile works without
// guessing - avcC for H.264, vpcC for VP9.
function typeFromInit(chunk){
  var hex = function(b){ return ('0'+b.toString(16)).slice(-2); };
  var dec2 = function(b){ return ('0'+b.toString(10)).slice(-2); };
  for (var i=0; i+12 < chunk.length; i++) {
    if (chunk[i]==0x61 && chunk[i+1]==0x76 && chunk[i+2]==0x63 && chunk[i+3]==0x43) { // 'avcC'
      return 'video/mp4; codecs="avc1.'+hex(chunk[i+5])+hex(chunk[i+6])+hex(chunk[i+7])+'"';
    }
    if (chunk[i]==0x76 && chunk[i+1]==0x70 && chunk[i+2]==0x63 && chunk[i+3]==0x43) { // 'vpcC'
      var profile = chunk[i+8], level = chunk[i+9], depth = chunk[i+10] >> 4;
      return 'video/mp4; codecs="vp09.'+dec2(profile)+'.'+dec2(level)+'.'+dec2(depth)+'"';
    }
  }
  return 'video/mp4; codecs="avc1.42e01f"';
}

function startMSE(){
  var video = vid;
  var ms = new MediaSource();
  var aborter = new AbortController();
  var queue = [];
  var sb = null;
  var dead = false;

  function teardown(){
    if (dead) return;
    dead = true;
    try { aborter.abort(); } catch(e) {}
    try {
      if (video.src) { URL.revokeObjectURL(video.src); video.removeAttribute('src'); video.load(); }
    } catch(e) {}
    vid.hidden = true;
    img.hidden = !img.getAttribute('src');
  }
  me.stopMSE = teardown;

  var gotdata = false;
  function fail(){
    if (dead) return;
    teardown();
    // a stream that was playing ended: the capture restarted (settings
    // saved) or the camera dropped and the server is reopening it -
    // connect again instead of dropping to stills for good
    if (gotdata) {
      showConnecting(true);
      setTimeout(function(){ if (ME.isConnected && !me.pause) start(); }, 2000);
      return;
    }
    me.msefailed = true;
    // try video again now and then: a camera that was busy or slow to open
    // (a snapshot held it) must not leave this tile on stills for good
    me.retryMSE = Date.now() + 15000;
    next();
  }

  function pump(){
    if (dead || !sb || sb.updating || !queue.length) return;
    try {
      if (video.buffered.length && video.buffered.end(video.buffered.length-1) - video.buffered.start(0) > 60) {
        sb.remove(video.buffered.start(0), video.buffered.end(video.buffered.length-1) - 15);
        return;
      }
      sb.appendBuffer(queue.shift());
    } catch(e) { fail(); }
  }

  ms.addEventListener('sourceopen', function(){
    fetch(me.prefix+'camera/live/live.mp4?t='+(new Date().getTime()), {signal: aborter.signal, credentials: 'same-origin'}).then(function(res){
      if (!res.ok || !res.body) return fail();
      var reader = res.body.getReader();
      function loop(){
        reader.read().then(function(r){
          if (dead) return;
          if (r.done) return fail();
          if (!sb) {
            var type = typeFromInit(r.value);
            if (!MediaSource.isTypeSupported(type)) type = 'video/mp4; codecs="avc1.42e01f"';
            try { sb = ms.addSourceBuffer(type); } catch(e) { return fail(); }
            sb.addEventListener('updateend', pump);
            sb.addEventListener('error', fail);
          }
          gotdata = true;
          queue.push(r.value);
          pump();
          loop();
        }, function(){ if (!dead) fail(); });
      }
      loop();
    }, function(){ if (!dead) fail(); });
  });
  video.addEventListener('error', fail);

  img.hidden = true;
  vid.hidden = false;
  $(video).off('playing.conn').on('playing.conn', function(){ showConnecting(false); });
  video.muted = true;
  video.src = URL.createObjectURL(ms);
  if (video.play) video.play().catch(function(){});

  // stall watchdog: if nothing has buffered within 12 s (a mid-stream attach
  // without headers on an old capture process, a proxy hiccup, ...) go to
  // stills instead of showing an empty video forever
  setTimeout(function(){
    // bytes that never became video are a real failure, not a reconnect
    if (!dead && !(video.buffered && video.buffered.length)) { gotdata = false; fail(); }
  }, 12000);

  // stay near the live edge; honor pause (the DVR tabs and the settings set me.pause)
  var watcher = setInterval(function(){
    if (dead) { clearInterval(watcher); return; }
    if (me.pause) {
      clearInterval(watcher);
      teardown();
      watchPause();
      return;
    }
    // a live camera: stay within a few frames of the newest one. Far
    // behind (a stall, a tab in the background): jump; a little behind:
    // play slightly fast until caught up, which doesn't stutter
    try {
      if (video.buffered.length) {
        var edge = video.buffered.end(video.buffered.length-1);
        var behind = edge - video.currentTime;
        if (behind > 1.5) { video.currentTime = edge - 0.1; video.playbackRate = 1; }
        else video.playbackRate = behind > 0.3 ? 1.15 : 1;
      }
    } catch(e) {}
  }, 500);
}

function watchPause(){
  if (!ME.isConnected) return;
  if (me.pause) { setTimeout(watchPause, 500); return; }
  start();
}

var q = 0;
function next(){
  // a detached img still loads, so without this the stills would go on after
  // the tile leaves the page (and keep the camera open)
  if (!ME.isConnected) return;
  if (me.pause) { setTimeout(next, 1000); return; }
  img.hidden = false;
  if (me.status.dvr) {
    img.src = me.prefix+"camera/last_keyframe/y"+(q++)+".jpg";
  }
  else {
    var dev = me.status.device;
    var format = me.status.format;
    var res = me.status.resolution;
    var rot = me.status.rotation;
    // the fallback below stores the ARRAY back into me.status.resolution,
    // so the next one reads an array - only strings split
    if (typeof res == "string") res = res.split("x");
    else if (!res) res = me.status.resolution = ['1920','1080'];
    img.src = me.prefix+"camera/snapshot/x"+(q++)+".jpg?device="+encodeURIComponent(dev)+"&format="+encodeURIComponent(format)+"&width="+res[0]+"&height="+res[1]+"&rot="+rot;
  }
}

img.addEventListener('load', function(){
  if (!img.getAttribute('src')) return;
  showConnecting(false);
  // stills are the fallback: back to video once the retry time is up
  if (me.msefailed && window.MediaSource && me.retryMSE && Date.now() > me.retryMSE) {
    me.msefailed = false;
    setTimeout(function(){ if (ME.isConnected && !me.pause) start(); }, 2000);
    return;
  }
  setTimeout(next, 2000);
});
img.addEventListener('error', function(){
  img.src = '../app/asset/camera/no_signal.jpg';
});

// ---- Camera settings: the kit's drawer, 420 px on the right under the
// header (a sheet on phones); the picture pauses while it's open, and says so
me.openSettings = function(from){
  var ui = document.body.ui;
  if (me.drawer) { me.drawer.close(); return; }
  var body = document.createElement('div');
  var api = null;
  me.pause = true;
  if (me.stopMSE) me.stopMSE();
  showConnecting(false);
  $(ME).trigger('camera-paused', [true]);
  me.status.peer = ME.DATA.peer;
  var d = ui.drawer({
    title: 'Camera settings',
    body: body,
    from: from || null,
    foot: [
      { label: 'Cancel' },
      { label: 'Save', kind: 'main', onClick: function(close){ if (api) api.save(function(ok){ if (ok) close(); }); } }
    ],
    onClose: function(){
      me.drawer = null;
      if (location.hash == '#settings') history.replaceState(null, '', location.pathname + location.search);
      // the stored settings decide what plays now; keep the page's own peer:
      // the status carries whatever "peer" an old save left in
      // botd.properties (this machine's own uuid)
      json(me.prefix+'camera/status', null, function(result){
        var peer = ME.DATA.peer;
        if (result && result.data) { me.status = ME.DATA = result.data; me.status.peer = peer; }
        me.pause = false;
        me.msefailed = false;
        $(ME).trigger('camera-paused', [false]);
        start();
        $(ME).trigger('camera-status', [me.status]);
      });
    }
  });
  if (!d) { me.pause = false; $(ME).trigger('camera-paused', [false]); return; }
  me.drawer = d;
  me.drawer.saveBtn = d.el.querySelector('.nb-foot .nb-btn.main');
  installControl(body, 'camera', 'dvr_settings', function(a){ api = a; a.saveBtn = me.drawer && me.drawer.saveBtn; }, me.status);
  // This app (DESIGN.md §X.12 v1.17, the kit's ui.thisApp) ends the drawer:
  // this device's Camera only, not a peer's camera shown here (Peers'
  // dashboard); an older Newbound has none
  if (ui.thisApp && !ME.DATA.peer) ui.thisApp(d.body, { id: 'camera' });
};

// ---- Full screen fills the screen with the whole picture area (live, a
// recorded picture, a clip); this control's own box when it stands alone ----
function fsTarget(){
  var pw = $(ME).closest('.cam-pic');
  return pw.length ? pw[0] : wrap;
}

// the buttons swap only on fullscreenchange, so every way out (Esc, Exit
// full screen, the browser's own) puts them back, and a refused request
// changes nothing. It unhooks itself once this control leaves the page.
function fsSync(){
  if (!ME.isConnected) {
    document.removeEventListener('fullscreenchange', fsSync);
    document.removeEventListener('webkitfullscreenchange', fsSync);
    return;
  }
  var fs = document.fullscreenElement || document.webkitFullscreenElement;
  var active = !!fs && fs.contains(ME);
  fsB.hidden = active || !me.fsSupported || !ME.querySelector('.live-say').hidden;
  fsX.hidden = !active;
  plate();
}
document.addEventListener('fullscreenchange', fsSync);
document.addEventListener('webkitfullscreenchange', fsSync);

fsB.addEventListener('click', function(){
  var elem = fsTarget();
  var p = null;
  try {
    if (elem.requestFullscreen) p = elem.requestFullscreen();
    else if (elem.webkitRequestFullscreen) p = elem.webkitRequestFullscreen(); /* Safari */
    else { /* iPhone Safari: no element full screen - the video itself can */
      var v = fsVideo();
      if (v) v.webkitEnterFullscreen();
    }
  } catch(e) {}
  if (p && p.catch) p.catch(function(){});
});

// the video showing in this picture area (a clip or live) - iPhone Safari
// offers video-only full screen through webkitEnterFullscreen
function fsVideo(){
  var pw = $(ME).closest('.cam-pic');
  var scope = pw.length ? pw[0] : ME;
  var vids = scope.querySelectorAll('video');
  var fallback = null;
  for (var i = 0; i < vids.length; i++) {
    if (!vids[i].webkitEnterFullscreen) continue;
    if (!fallback) fallback = vids[i];
    if (vids[i].offsetParent !== null) return vids[i];
  }
  return fallback;
}

fsX.addEventListener('click', function(){
  try {
    if (document.exitFullscreen) document.exitFullscreen();
    else if (document.webkitExitFullscreen) document.webkitExitFullscreen(); /* Safari */
  } catch(e) {}
});
