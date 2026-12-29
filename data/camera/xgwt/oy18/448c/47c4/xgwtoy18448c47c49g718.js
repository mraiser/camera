var me = this;
var ME = $('#'+me.UUID)[0];

// The Camera section of Camera settings: the preview on top, then Camera,
// Device, Format, Resolution and Rotation, each list following the one
// before it. With Show details on, Device and Format have an ⓘ (Dec 22).
me.ready = function(){
  me.settings = ME.DATA;
  if (!ME.DATA.peer) me.prefix = "../";
  else me.prefix = "../peer/remote/"+ME.DATA.peer+"/";

  var ui = document.body.ui;
  if (ui && ui.info) {
    ME.querySelector('.cs-f-device .nb-lrow').insertAdjacentHTML('beforeend', ui.info({ name: 'Device', text: 'Where this device sees the camera. A camera can have more than one.', details: [{ title: 'Setting key', value: 'device' }] }));
    ME.querySelector('.cs-f-format .nb-lrow').insertAdjacentHTML('beforeend', ui.info({ name: 'Format', text: 'How the camera sends its pictures. The sizes under Resolution depend on it.', details: [{ title: 'Setting key', value: 'format' }] }));
  }

  json(me.prefix+'camera/available', null, function(result){
    if (result.status != 'ok') {
      // say why in the section, never a browser alert
      noFields("Couldn't list cameras: " + (result.msg || 'no reply.'));
      return;
    }
    me.available = result.data || {};
    var val = me.settings.camera;
    var count = 0;
    var sel = ME.querySelector('#select-camera');
    sel.textContent = '';
    for (var i in me.available) {
      count++;
      var o = document.createElement('option');
      o.textContent = i;
      if (i == val) o.selected = true;
      sel.appendChild(o);
    }
    if (!count) {
      // no camera: one sentence, no empty lists, no preview
      if (!ME.DATA.peer) { noFields('No camera found on this machine.'); return; }
      noFields('No camera found.');
      json('../peer/peers', null, function(r){
        var list = (r && r.data && r.data.list) || (r && r.data) || [];
        var name = ME.DATA.peer;
        for (var i = 0; i < list.length; i++) {
          var p = list[i];
          if (p && (p.id == ME.DATA.peer || p.uuid == ME.DATA.peer)) { name = p.displayname || p.name || ME.DATA.peer; break; }
        }
        ME.querySelector('.nocam-message').textContent = 'No camera found on ' + name + '.';
      });
      return;
    }
    $(sel).on('change', buildDevices);
    buildDevices();
    if (me.settings.rotation != null) $(ME).find('#select-rotation').val(String(me.settings.rotation));
    snapShot();
  });
  $(ME).find('#snapshot').on("load", function(){
    if ($(this).prop('src').indexOf('no_signal.jpg') != -1) setTimeout(snapShot, 1000);
    else if (me.settings.dvr) setTimeout(snapShot, 2000);
    else snapShot();
  });
  $(ME).find('#snapshot').on("error", function(){
    $(this).prop('src', me.prefix+'app/asset/camera/no_signal.jpg');
  });
};

function noFields(text){
  ME.querySelector('.cam-fields').hidden = true;
  var el = ME.querySelector('.nocam-message');
  el.textContent = text;
  el.hidden = false;
}

function fill(sel, keys, val){
  sel.textContent = '';
  keys.forEach(function(k){
    var o = document.createElement('option');
    o.textContent = k;
    if (k == val) o.selected = true;
    sel.appendChild(o);
  });
}

function buildDevices() {
  var cam = $(ME).find('#select-camera').val();
  var dev = me.available[cam] || {};
  fill(ME.querySelector('#select-device'), Object.keys(dev), me.settings.device);
  $(ME).find('#select-device').off('change').on('change', buildFormat);
  buildFormat();
}

function buildFormat() {
  var cam = $(ME).find('#select-camera').val();
  var dev = $(ME).find('#select-device').val();
  var format = (me.available[cam] || {})[dev] || {};
  fill(ME.querySelector('#select-format'), Object.keys(format), me.settings.format);
  $(ME).find('#select-format').off('change').on('change', buildResolution);
  buildResolution();
}

function buildResolution() {
  var cam = $(ME).find('#select-camera').val();
  var dev = $(ME).find('#select-device').val();
  var format = $(ME).find('#select-format').val();
  var res = ((me.available[cam] || {})[dev] || {})[format] || [];
  fill(ME.querySelector('#select-resolution'), res.map(function(r){ return r[0]+'x'+r[1]; }), me.settings.resolution);
}

var q = 0;
function snapShot() {
  // stop once the settings are closed or replaced: a hidden preview must not
  // keep asking the camera for pictures
  if (!ME.isConnected || !$(ME).is(':visible')) return;
  // while recording, the capture owns the camera: preview its newest
  // keyframe instead of starting a second capture
  if (me.settings.dvr) {
    $(ME).find('#snapshot').prop("src", me.prefix+"camera/last_keyframe/y"+(q++)+".jpg");
    return;
  }
  var dev = $(ME).find('#select-device').val();
  var format = $(ME).find('#select-format').val();
  var res = $(ME).find('#select-resolution').val();
  var rot = $(ME).find('#select-rotation').val();
  // never send a broken size - both parts must be positive numbers
  if (!dev || !res) { setTimeout(snapShot, 1000); return; }
  res = String(res).split("x");
  if (!(+res[0] > 0) || !(+res[1] > 0)) { setTimeout(snapShot, 1000); return; }
  $(ME).find('#snapshot').prop("src", me.prefix+"camera/snapshot/x"+(q++)+".jpg?device="+encodeURIComponent(dev)+"&format="+encodeURIComponent(format)+"&width="+res[0]+"&height="+res[1]+"&rot="+rot);
}
