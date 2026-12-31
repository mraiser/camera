var me = this;
var ME = $('#'+me.UUID)[0];

// Camera settings, in the kit's drawer (camera.live opens it): the Camera
// section (camera.camera_settings) and the Recording section. DVR and Detect
// motion are checkboxes: they take effect on Save (§X.11). With Show details
// on, an ⓘ explains Device, Format, Storage folder, Frame rate, the two
// checkboxes and the two sliders, with their setting keys (Alex, Dec 22);
// "Saving restarts recording." and the 2-day rule always stay on screen.
var ui = document.body.ui;
function key(k){ return [{ title: 'Setting key', value: k }]; }

me.ready = function(){
  if (!ME.DATA.peer) me.prefix = "../";
  else me.prefix = "../peer/remote/"+ME.DATA.peer+"/";

  var dvr = ui.check({ label: 'DVR' });
  ME.querySelector('.cs-dvr').appendChild(dvr);
  ME.querySelector('.cs-dvr').insertAdjacentHTML('beforeend', ui.info({ name: 'DVR', text: 'Records all the time, in 2-second pieces, with one still picture for each.', details: key('dvr') }));
  me.dvrBox = dvr.input;

  var st = ui.field({ label: 'Storage folder', help: 'Recordings older than 2 days are deleted.', autocomplete: 'off',
    info: { text: ['Where recordings, pictures and motion events go, on this device.', 'A short path starts in the Newbound folder.'], details: key('storage') } });
  ME.querySelector('.cs-storage').appendChild(st);
  me.storage = st.input;

  var fps = ui.field({ label: 'Frame rate', type: 'select', options: [
    { value: '30', label: '30 a second' }, { value: '25', label: '25 a second' }, { value: '20', label: '20 a second' },
    { value: '15', label: '15 a second' }, { value: '10', label: '10 a second' }, { value: '5', label: '5 a second' }],
    info: { text: 'Pictures a second in recordings.', details: key('framerate') } });
  ME.querySelector('.cs-fps').appendChild(fps);
  me.fps = fps.input;

  var mo = ui.check({ label: 'Detect motion' });
  ME.querySelector('.cs-motion').appendChild(mo);
  ME.querySelector('.cs-motion').insertAdjacentHTML('beforeend', ui.info({ name: 'Detect motion', text: 'Compares each new still picture with the one before, and records a motion event while they differ.', details: key('motion') }));
  me.motionBox = mo.input;

  ME.querySelector('.cs-i-sense').outerHTML = ui.info({ name: 'Sensitivity', text: 'How small a change counts as motion: higher finds smaller changes.', details: key('motion_sensitivity') });
  ME.querySelector('.cs-i-noise').outerHTML = ui.info({ name: 'Noise cancellation', text: 'How much of the picture’s usual flicker is ignored first: higher ignores more.', details: key('motion_noise_cancel') });

  // the sliders' labels name them; "value / max" beside each, live while dragging
  [['.rvs-sense', '.rvs-sense-value', '.cs-sense-l'], ['.rvs-noise', '.rvs-noise-value', '.cs-noise-l']].forEach(function(x){
    var s = ME.querySelector(x[0]), o = ME.querySelector(x[1]), l = ME.querySelector(x[2]);
    var id = 'cs-' + x[0].slice(5) + '-' + me.UUID;
    s.id = id; l.htmlFor = id;
    var paint = function(){ o.textContent = s.value + ' / ' + s.max; };
    s.addEventListener('input', paint);
    paint();
  });

  // the person's own device or a peer's: the first line names it
  if (ME.DATA.peer) peerName(function(n){ ME.querySelector('.cs-for').textContent = 'For the camera on ' + n + '.'; });

  // Made by others (DESIGN.md §X.23): the FFmpeg line, for this device's
  // Camera only (a peer's camera has its own)
  if (!ME.DATA.peer) ffmpegLine();

  me.dvrBox.addEventListener('change', showRecording);
  me.motionBox.addEventListener('change', showRecording);

  // the settings are asked for on every open, so they're the camera's current ones
  json(me.prefix+'camera/settings', null, function(result) {
    me.settings = (result && result.data) ? result.data : {};
    var s = me.settings;
    ME.querySelector('.rvs-sense').value = s.motion_sensitivity != null ? s.motion_sensitivity : 0;
    ME.querySelector('.rvs-noise').value = s.motion_noise_cancel != null ? s.motion_noise_cancel : 0;
    ME.querySelectorAll('.rvs-sense, .rvs-noise').forEach(function(x){ x.dispatchEvent(new Event('input')); });
    me.dvrBox.checked = !!s.dvr;
    me.motionBox.checked = !!s.motion;
    me.storage.value = s.storage || '';
    if (s.framerate != null) me.fps.value = String(s.framerate);
    showRecording();
    // the viewing page decides the peer, never the stored settings: an old
    // save left this machine's own uuid in botd.properties as "peer"
    var cs = $.extend({}, s, { peer: ME.DATA.peer || null });
    installControl(ME.querySelector('.camera-settings-go-here'), 'camera', 'camera_settings', function(api){}, cs);
  });
};

function peerName(cb){
  json('../peer/peers', null, function(r){
    var list = (r && r.data && r.data.list) || (r && r.data) || [];
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      if (p && (p.id == ME.DATA.peer || p.uuid == ME.DATA.peer)) { cb(p.displayname || p.name || ME.DATA.peer); return; }
    }
    cb(ME.DATA.peer);
  });
}

// Made by others (DESIGN.md §X.23): one line on FFmpeg, which Camera needs
// for the live picture, recordings, still pictures and clips. Whether it's
// on this device comes from camera.notices (found the way Camera runs it),
// asked on every open, so a newly installed FFmpeg shows. "About FFmpeg"
// opens the kit's notice only where the kit has it (ui.madeByOthers, kit
// ui.version 11); on an older Newbound the line shows alone. The notice
// takes this drawer's place, so Esc returns to ⚙, as the kit's own This app
// row does.
function ffmpegLine(){
  json('../camera/notices', null, function(r){
    if (!r || r.status != 'ok' || !r.data || !Array.isArray(r.data.items)) return;
    var dev = r.data.device || 'device';
    var found = r.data.items.some(function(i){ return i.id == 'ffmpeg'; });
    var line = ME.querySelector('.cs-ffmpeg');
    line.textContent = found
      ? 'Uses FFmpeg, found on this ' + dev + ', for the live picture, recordings, still pictures and clips.'
      : 'FFmpeg isn’t on this ' + dev + '. Without it, Camera can’t show or record anything. Camera never installs it for you.';
    if (found && typeof ui.madeByOthers == 'function') {
      var a = document.createElement('a');
      a.href = '#';
      a.className = 'cs-about';
      a.textContent = 'About FFmpeg';
      a.addEventListener('click', function(e){
        e.preventDefault();
        ui.madeByOthers({ app: 'camera', name: 'Camera', from: document.querySelector('.nb-hdr-gear') || a });
      });
      line.appendChild(document.createTextNode(' '));
      line.appendChild(a);
    }
    line.hidden = false;
  });
}

// DVR's effect shows at once, before Save: the recording fields gray out
// without it, and the Camera section says a save restarts recording
// (settings.rs stops and restarts the capture on every save with DVR on)
function showRecording(){
  var on = me.dvrBox.checked;
  var fields = ME.querySelector('.rec-fields');
  fields.classList.toggle('dimmed', !on);
  fields.querySelectorAll('input, select').forEach(function(x){ x.disabled = !on; });
  ME.querySelector('.cam-restart-note').hidden = !on;
  ME.querySelector('.motion-settings').hidden = !me.motionBox.checked;
}

// a failed save says why, and the drawer stays open. The reply can fail at
// the top (peer unreachable) or inside (the command's own {status:err})
function saveError(r){
  if (!r) return "Couldn't save: no reply from the camera.";
  if (r.status != 'ok') return "Couldn't save: " + (r.msg || "the camera didn't accept the settings.");
  if (r.data && r.data.status == 'err') return "Couldn't save: " + (r.data.msg || "the camera didn't accept the settings.");
  return null;
}

// Save (the drawer's footer calls it): done(true) closes the drawer
me.save = function(done){
  if (me.saving) return;
  var d = {};
  // only real values: a field that isn't there (no camera) must not
  // overwrite the stored setting with null
  function put(k, v){ if (v !== undefined && v !== null && v !== '') d[k] = v; }
  put('camera', $(ME).find('#select-camera').val());
  put('device', $(ME).find('#select-device').val());
  put('format', $(ME).find('#select-format').val());
  put('resolution', $(ME).find('#select-resolution').val());
  put('rotation', $(ME).find('#select-rotation').val());
  put('storage', $.trim(me.storage.value || ''));
  put('framerate', me.fps.value);
  put('motion_sensitivity', ME.querySelector('.rvs-sense').value);
  put('motion_noise_cancel', ME.querySelector('.rvs-noise').value);
  d.dvr = me.dvrBox.checked;
  d.motion = me.motionBox.checked;
  d.recording = d.dvr;
  var errline = ME.querySelector('.save-error');
  errline.hidden = true;
  me.saving = true;
  if (me.saveBtn) me.saveBtn.setAttribute('aria-busy', 'true');
  json(me.prefix+'camera/settings', "settings="+encodeURIComponent(JSON.stringify(d)), function(result) {
    me.saving = false;
    if (me.saveBtn) me.saveBtn.removeAttribute('aria-busy');
    var err = saveError(result);
    if (err) { errline.textContent = err; errline.hidden = false; done(false); return; }
    done(true);
  });
};
