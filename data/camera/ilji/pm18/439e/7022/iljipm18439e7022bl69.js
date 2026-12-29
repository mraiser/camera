var me = this;
var ME = $('#'+me.UUID)[0];

// Camera on the kit (DESIGN.md v1.15, the Camera rollout design with Alex's
// Dec 20 and Dec 22 answers). The page is the shared header (Camera ▸ Live,
// DVR, Events; ⚙ and ?) over camera.dvr, which draws the picture and the open
// tab. The header's tabs and ⚙ drive camera.dvr; on the Peers dashboard the
// same control draws its own tab row instead (call 2).
// On an older Newbound, whose app.ui lacks the parts Camera uses (it needs
// ui.version 5), the page says so in its own look, with Peers (where Newbound
// is updated) and All apps one click away (docs/kit.md).
function tooOld(){
  if (ME.querySelector('.cam-old')) return;
  ME.querySelector('.cam').hidden = true;
  var d = document.createElement('div');
  d.className = 'cam-old';
  d.setAttribute('role', 'alert');
  d.innerHTML = '<h1>Camera</h1><p>This app needs a newer Newbound on this device. Update Newbound in Peers.</p>'
    + '<p><a href="../peer/index.html">Open Peers</a> · <a href="../app/index.html">All apps</a></p>';
  ME.appendChild(d);
}
// A Newbound so old that its app.ui never calls uiReady: say so after 8 s
// rather than leave the page empty (and start anyway if it comes later).
me.ready = function(){ setTimeout(function(){ if (!me.ui) tooOld(); }, 8000); };

me.uiReady = function(ui){
  if (!(ui.version >= 5)) { tooOld(); return; }
  if (me.ui) return;
  me.ui = ui;
  var old = ME.querySelector('.cam-old'); if (old) old.remove();
  ME.querySelector('.cam').hidden = false;

  var hdrEl = ME.querySelector('.cam-hdr');
  var dvr = null, tab = 'live', want = null;
  function hdr(){ return hdrEl.api; }

  // the open tab, in the header and in the address (#tab=dvr), so back and
  // forward work (§X.15)
  function show(id, write){
    if (['live', 'dvr', 'events'].indexOf(id) < 0) id = 'live';
    tab = id;
    if (hdr()) hdr().setActive(id);
    if (dvr) dvr.setTab(id); else want = id;
    if (write) {
      var h = id == 'live' ? '' : '#tab=' + id;
      if (location.hash != h) history.pushState(null, '', location.pathname + location.search + h);
    }
  }
  installControl(ME.querySelector('.cam-dvr'), 'camera', 'dvr', function(api){
    dvr = api;
    if (want) { dvr.setTab(want); want = null; }
    if (route.settings) dvr.openSettings();
  }, { tabs: 'header' });

  hdrEl.addEventListener('nb-header-tab', function(e){ show(e.detail.id, true); });
  hdrEl.addEventListener('nb-header-settings', function(){
    if (dvr) dvr.openSettings(ME.querySelector('.nb-hdr [aria-label="Settings"]'));
  });

  // ---- ? opens Camera's help on the right (#help), like Applications: the
  // guide will show there, inside Newbound and offline (§X.13) ----
  var helpDrawer = null;
  function openHelp(){
    if (helpDrawer) return;
    var body = document.createElement('p');
    body.textContent = 'Product and technical documentation will show here. It’s a work in progress.';
    var d = ui.drawer({ title: 'Camera help', body: body, from: ME.querySelector('.nb-hdr a[aria-label="Help"]'), onClose: function(){
      if (helpDrawer === d) helpDrawer = null;
      if (location.hash == '#help') history.replaceState(null, '', location.pathname + location.search);
    } });
    if (!d) return;
    helpDrawer = d;
    if (location.hash != '#help') history.replaceState(null, '', location.pathname + location.search + '#help');
  }
  ME.addEventListener('click', function(e){
    var h = e.target.closest && e.target.closest('.nb-hdr a[aria-label="Help"]');
    if (!h) return;
    e.preventDefault();
    if (helpDrawer) helpDrawer.close(); else openHelp();
  });

  // addresses: #tab=dvr, #tab=events, #settings, #help (§X.15)
  var route = {};
  ui.route(function(a){
    route = a;
    show(a.tab || 'live', false);
    if (a.help) openHelp();
    else if (helpDrawer) helpDrawer.close();
    if (a.settings && dvr) dvr.openSettings();
  });
};
