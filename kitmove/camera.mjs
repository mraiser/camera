// Camera: what a person does on the page, as tasks Newbound's kit-move suite
// (mraiser/newbound tools/kitmove) clicks through. Each task names the ledger
// features it proves (ledgers/camera.json, from docs/guide.md). Tasks find
// things by role and visible name, never by class, so they run unchanged
// before and after the move onto the kit: where the two pages differ (the
// tabs under the picture become the header's, an icon-only button gets its
// words), a task accepts both. A task that changes the device gets a group
// of its own (fresh sandboxes).
//
// The sandboxes have no real camera. lab/ holds a test-only stand-in for a
// Raspberry Pi camera (rpicam-vid and rpicam-still, streaming ffmpeg's moving
// test picture); the suite must run with lab/ first on PATH (README.md). A
// device whose config says kitmove_camera=none has no camera.
//
// Run from a Newbound checkout:
//   PATH=<this folder>/lab:$PATH KITMOVE_APP_DIRS=<this folder> python3 tools/kitmove/kitmove.py run camera

import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const core = process.env.KITMOVE_CORE_APPS;
const { themeGroups, themeTasks } = await import(pathToFileURL(join(core, 'themes.mjs')).href);

const CORE = ['app', 'dev', 'security'];
const CAM = { apps: CORE };
const NOCAM = { apps: CORE, config: { kitmove_camera: 'none' } };
const P = { apps: CORE, peer: true };

export const groups = {
  main: { A: CAM },
  nocam: { A: NOCAM },
  // each of these changes the device, so it gets a device of its own
  settings: { A: CAM },
  dvr: { A: CAM },
  // the Peers dashboard tile: A shows B's camera
  tile: { A: { ...P, config: { kitmove_camera: 'none' } }, B: P, pair: [['A', 'B']] },
  ...themeGroups,
};

const PAGE = '/camera/index.html';
const text = (t) => t.eval('document.body.innerText');

// The page with the alerts ask put away (on the kit it's the header's banner).
async function home(t, opts = {}) {
  await t.open(PAGE, { settle: 1500, ...opts });
  if (await t.has('button', 'Not now')) await t.click('button', 'Not now');
}

// A picture is on screen: the live video playing, or a still that loaded and
// isn't the no-signal card.
const PICTURE = `(()=>{const vis=e=>e&&e.offsetParent!==null&&e.getBoundingClientRect().width>40;
  const v=[...document.querySelectorAll('video')].find(v=>vis(v)&&v.readyState>=2&&!v.paused);
  const i=[...document.querySelectorAll('img')].find(i=>vis(i)&&i.complete&&i.naturalWidth>100&&!/no_signal/.test(i.src));
  return v?'video':(i?'still':'');})()`;
async function picture(t, timeout = 30000) {
  return t.until(async () => (await t.eval(PICTURE)) || null, 'a live picture', timeout);
}

// Tabs: before the move they're the tile's own tab row (role tab), after it
// the header's (buttons), or the tile's row in Peers.
async function tab(t, name) {
  if (await t.has('tab', name)) await t.click('tab', name);
  else await t.click('button', name);
  await t.sleep(600);
}

// Settings: the button on the picture before; ⚙ in the header after (both
// "Settings").
async function openSettings(t) {
  await t.click('button', 'Settings');
  await t.find('dialog', /Camera settings/, { timeout: 8000 }).catch(() => t.see('Camera settings'));
  await t.until(async () => /Recording|RECORDING/.test(await text(t)), 'the settings to load', 10000);
  await t.sleep(600);
}
const dialogOpen = (t) => t.eval(`[...document.querySelectorAll('[role=dialog]')].some(d=>d.offsetParent!==null&&/Camera settings/.test(d.innerText))`);

// The visible selects in the open settings, as [options…] lists.
// (Rotation's degrees: "90" before the move, "90°" after; the sign is dropped here.)
const selects = (t) => t.eval(`[...document.querySelectorAll('select')].filter(s=>s.offsetParent!==null).map(s=>[...s.options].map(o=>o.text.trim().replace(/°$/,'')))`);

// A check box named by its words: "DVR", "Detect motion" ("Detect Motion" before).
const box = (t, name) => t.state('checkbox', name);

// Icon buttons that had no name before the move: the DVR tab's play and
// download buttons. After the move they say "Play clip" and "Download clip".
async function clickPlay(t) {
  if (await t.has('button', 'Play clip')) return t.click('button', 'Play clip');
  const ok = await t.eval(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.offsetParent!==null&&b.querySelector('img[src*="play.svg"]'));if(!b)return false;b.click();return true;})()`);
  t.expect(ok, 'no play button on the DVR tab');
  await t.sleep(500);
}
const clipLink = (t) => t.eval(`(()=>{const a=[...document.querySelectorAll('a[download],a[href*="/camera/play/"]')].find(a=>a.getAttribute('href'));return a?a.getAttribute('href'):'';})()`);

// Settings through the command, as a setup step (not what the task proves).
async function setSettings(t, s, on = 'A') {
  const r = await t.http(on, '/camera/settings?settings=' + encodeURIComponent(JSON.stringify(s)));
  t.expect(r.status === 'ok', 'setup: settings failed: ' + JSON.stringify(r).slice(0, 200));
}
const status = async (t, on = 'A') => (await t.http(on, '/camera/status')).data || {};
const settings = async (t, on = 'A') => (await t.http(on, '/camera/settings')).data || {};
// The stand-in camera, chosen the way the settings do.
async function chooseCamera(t, extra = {}, on = 'A') {
  const av = (await t.http(on, '/camera/available')).data || {};
  const cam = Object.keys(av)[0];
  t.expect(cam, 'setup: no camera on ' + on + ' (is kitmove/lab first on PATH?)');
  const dev = Object.keys(av[cam])[0];
  const fmt = Object.keys(av[cam][dev])[0];
  const res = av[cam][dev][fmt][0];
  await setSettings(t, { camera: cam, device: dev, format: fmt, resolution: res[0] + 'x' + res[1], rotation: '0', framerate: '15', ...extra }, on);
}

// What the page shows: its message for an older Newbound, or its own view
// (a picture, a camera state). The header alone doesn't count.
const pageState = (t) => async () => (await t.eval(`/needs a newer Newbound/.test(document.body.innerText)`)) ? 'message'
  : ((await t.eval(`(${PICTURE})!=='' || /Connecting|No camera found|Choose a camera/.test(document.body.innerText)`)) ? 'works' : null);
const onKit = (t) => t.eval(`!!document.querySelector('[data-control^="app:header"]')`);

// The tile: the camera.dvr control, mounted the way the Peers dashboard does
// (peer.headsup: installControl(el, 'camera', 'dvr', cb, {…, peer})), in a
// 600 px slot on a page of A, showing B's camera.
async function mountTile(t, peer) {
  await t.eval(`(()=>{const w=document.createElement('div');w.id='km-tile';w.style.cssText='position:fixed;left:24px;top:80px;width:600px;z-index:50;background:var(--panel)';document.body.appendChild(w);
    const el=document.createElement('div');w.appendChild(el);
    installControl(el,'camera','dvr',function(){},{type:'camera:dvr',title:'Camera/DVR',big:true,peer:${JSON.stringify(peer)}});})()`);
}

export const tasks = [
  // ---------------------------------------------------------------- one device with a camera
  {
    id: 'live', group: 'main', features: ['CAM-01', 'CAM-02', 'CAM-03', 'CAM-07'],
    title: 'The page shows the live picture, with Live, DVR and Events, Settings and Full screen',
    run: async (t) => {
      await t.open('/app/index.html', { settle: 300 });
      await chooseCamera(t);
      await home(t);
      for (const n of ['Live', 'DVR', 'Events']) t.expect((await t.has('tab', n)) || (await t.has('button', n)), 'no ' + n + ' tab');
      await t.find('button', 'Settings');
      const kind = await picture(t);
      t.ctx.note = 'picture: ' + kind;
      await t.find('button', 'Full screen');
      await t.shot('live');
    },
  },
  {
    id: 'no-device', group: 'settings', features: ['CAM-09'],
    title: 'A camera is attached but none is chosen: the page says to choose one',
    run: async (t) => {
      await home(t);
      await t.see('Choose a camera');
      await t.find('button', 'Settings');
      t.expect(!(await t.has('button', 'Full screen')), 'Full screen shows with no picture');
      await t.shot('no-device');
    },
  },
  {
    id: 'settings', group: 'main', features: ['CAM-13', 'CAM-14', 'CAM-15', 'CAM-16', 'CAM-17', 'CAM-19', 'CAM-21'],
    title: 'Settings: the camera pickers follow each other, a preview, the recording fields grayed with DVR off; Cancel closes',
    run: async (t) => {
      await t.open('/app/index.html', { settle: 300 });
      await chooseCamera(t);
      await home(t);
      await picture(t);
      // the preview asks for a new picture as soon as one arrives, so it is
      // caught as it loads, not read off the img between two loads
      await t.eval(`document.addEventListener('load',(e)=>{const i=e.target;if(i.tagName==='IMG'&&i.closest('[role=dialog]')&&i.naturalWidth>100&&!/no_signal/.test(i.src))window.__kmPreview=true;},true),0`);
      await openSettings(t);
      // "This machine" under the title before; "For the camera on this machine." after
      t.expect(/this machine/i.test(await text(t)), 'the settings don\'t name this machine');
      const sels = await selects(t);
      // camera, device, format, resolution, rotation (+ frame rate)
      t.expect(sels.length >= 5, 'expected the camera pickers, got ' + JSON.stringify(sels));
      t.expect(sels.some((o) => o.join(',') === '0,90,180,270'), 'no rotation picker: ' + JSON.stringify(sels));
      t.expect(sels.some((o) => o.some((x) => /testcam/.test(x))), 'the camera list lacks the test camera: ' + JSON.stringify(sels));
      t.expect(sels.some((o) => o.includes('1280x720')), 'no resolution 1280x720: ' + JSON.stringify(sels));
      // the frame rates ("15" before, "15 a second" after)
      const fps = sels.map((o) => o.map((x) => x.replace(/ a second$/, ''))).find((o) => o.join(',') === '30,25,20,15,10,5');
      t.expect(fps, 'no frame rate picker with 30…5');
      const dvr = await box(t, 'DVR');
      t.expect(dvr.checked === false, 'DVR is on in a fresh device');
      const dis = await t.eval(`[...document.querySelectorAll('select')].filter(s=>s.offsetParent!==null&&[...s.options].map(o=>o.value).join(',')==='30,25,20,15,10,5').every(s=>s.disabled)`);
      t.expect(dis, 'the frame rate can change with DVR off');
      // the preview: a picture of the test camera
      await t.until(async () => t.eval(`!!window.__kmPreview`), 'the preview', 20000);
      await t.shot('settings');
      await t.click('button', 'Cancel');
      await t.until(async () => !(await dialogOpen(t)) && !(await t.has('button', 'Save')), 'the dialog to close', 5000);
      // the picture comes back
      await picture(t);
    },
  },
  {
    id: 'settings-motion', group: 'main', features: ['CAM-18', 'CAM-20'],
    title: 'Turning DVR on (not saved) says a save restarts recording; Detect motion shows the two sliders with their values',
    run: async (t) => {
      await t.open('/app/index.html', { settle: 300 });
      await chooseCamera(t);
      await home(t);
      await openSettings(t);
      await t.notSee('Saving restarts recording.', { timeout: 500 });
      await t.click('checkbox', 'DVR');
      await t.see('Saving restarts recording.');
      const m = /Detect motion/i;
      await t.click('checkbox', m);
      await t.see('Sensitivity');
      await t.see('Noise');
      const sliders = await t.eval(`[...document.querySelectorAll('input[type=range]')].filter(s=>s.offsetParent!==null).map(s=>s.min+'-'+s.max)`);
      t.expect(sliders.filter((x) => x === '0-11').length === 2, 'two 0–11 sliders expected: ' + sliders);
      t.expect(/\d+ \/ 11/.test(await text(t)), 'no "n / 11" value beside a slider');
      await t.shot('settings-motion');
      await t.click('button', 'Cancel');
      const s = await settings(t);
      t.expect(!s.dvr && !s.motion, 'Cancel saved something: ' + JSON.stringify(s));
    },
  },
  {
    id: 'save-error', group: 'main', features: ['CAM-21'],
    title: 'A save that fails says "Couldn\'t save:" and why, and the dialog stays open',
    run: async (t) => {
      await t.open('/app/index.html', { settle: 300 });
      await chooseCamera(t);
      await home(t);
      await openSettings(t);
      await t.intercept([{ cmd: 'camera.settings', action: 'fail', msg: 'Disk is read-only' }]);
      await t.click('button', 'Save');
      await t.see("Couldn't save: Disk is read-only");
      t.expect(await t.has('button', 'Save'), 'the dialog closed after a failed save');
      await t.shot('save-error');
    },
  },
  {
    id: 'dvr-off', group: 'main', features: ['CAM-25', 'CAM-31'],
    title: 'With DVR and motion off, the DVR and Events tabs say so',
    run: async (t) => {
      await t.open('/app/index.html', { settle: 300 });
      await chooseCamera(t);
      await home(t);
      await tab(t, 'DVR');
      await t.see('DVR is off. Turn it on in ⚙ Settings.');
      await t.shot('dvr-off');
      await tab(t, 'Events');
      await t.see('Motion detection is off. Turn it on in ⚙ Settings.');
      await t.shot('events-off');
      await tab(t, 'Live');
      await picture(t);
    },
  },
  {
    id: 'keyboard', group: 'main', features: ['CAM-13'],
    title: 'Keyboard: Tab reaches Settings, Enter opens it, Escape closes it',
    run: async (t) => {
      await t.open('/app/index.html', { settle: 300 });
      await chooseCamera(t);
      await home(t);
      await picture(t);
      let found = false;
      for (let i = 0; i < 30 && !found; i++) {
        await t.press('Tab');
        found = await t.eval(`(document.activeElement&&(document.activeElement.getAttribute('aria-label')||document.activeElement.innerText||'').trim())==='Settings'`);
      }
      t.expect(found, 'Tab never reaches Settings');
      await t.press('Enter');
      await t.until(async () => t.has('button', 'Save'), 'the settings to open', 8000);
      await t.press('Escape');
      await t.until(async () => !(await t.has('button', 'Save')), 'Escape to close the settings', 5000);
    },
  },
  {
    id: 'made-by-others', group: 'main', features: ['CAM-35'],
    title: 'Settings › Recording names FFmpeg; About FFmpeg opens Made by others · Camera and Esc returns to ⚙; without FFmpeg the line says so, with no link',
    run: async (t) => {
      await t.open('/app/index.html', { settle: 300 });
      await chooseCamera(t);
      await home(t);
      // ffmpeg is on the PATH here: the stand-in camera needs it too
      await openSettings(t);
      await t.see('Uses FFmpeg, found on this');
      if (await t.eval(`typeof document.body.ui.madeByOthers == 'function'`)) {
        await t.click('link', 'About FFmpeg');
        await t.see('Made by others · Camera');
        await t.see('ffmpeg at ');
        await t.shot('about-ffmpeg');
        await t.press('Escape');
        await t.until(async () => t.eval(`!!document.activeElement&&document.activeElement.classList.contains('nb-hdr-gear')`), 'Escape to put the keyboard on ⚙', 5000);
      } else {
        // a kit without Made by others (before kit ui.version 11): the line alone
        t.expect(!(await t.has('link', 'About FFmpeg')), 'About FFmpeg on a kit without ui.madeByOthers');
        t.ctx.note = 'kit without ui.madeByOthers: the line alone';
        await t.click('button', 'Cancel');
      }
      // no FFmpeg on this device: camera.notices answers no items
      await t.intercept([{ cmd: 'camera.notices', action: 'answer', body: { status: 'ok', data: { device: 'device', term: 'software', before: [], line: '', items: [] } } }]);
      await openSettings(t);
      await t.see('FFmpeg isn’t on this device.');
      t.expect(!(await t.has('link', 'About FFmpeg')), 'About FFmpeg with no FFmpeg');
      await t.eval(`document.querySelector('.cs-ffmpeg').scrollIntoView({block:'center'}),0`);
      await t.shot('no-ffmpeg');
      await t.click('button', 'Cancel');
    },
  },
  {
    id: 'phone', group: 'main', features: ['CAM-01', 'CAM-13'], viewport: [390, 844, true],
    title: 'On a phone: the picture, the tabs, and the settings',
    run: async (t) => {
      await t.open('/app/index.html', { settle: 300 });
      await chooseCamera(t);
      await home(t);
      await picture(t);
      await t.shot('phone-live');
      await openSettings(t);
      await t.shot('phone-settings');
      await t.click('button', 'Cancel');
    },
  },
  {
    id: 'non-admin', group: 'main', features: [],
    title: 'Someone who isn\'t an admin: what the page shows',
    run: async (t) => {
      await t.open(PAGE, { as: 'tester', settle: 2500 });
      t.ctx.note = (await text(t)).slice(0, 200).replace(/\s+/g, ' ');
      await t.shot('non-admin');
    },
  },
  {
    id: 'signed-out', group: 'main', features: [],
    title: 'Nobody signed in: what the page shows',
    run: async (t) => {
      await t.open(PAGE, { as: null, settle: 2500 });
      t.ctx.note = (await t.eval('location.pathname')) + ': ' + (await text(t)).slice(0, 160).replace(/\s+/g, ' ');
      await t.shot('signed-out');
    },
  },
  {
    id: 'old-newbound', group: 'main', features: [],
    title: 'On an older Newbound (kit v4), Camera says it needs a newer one, with Peers and All apps',
    run: async (t) => {
      await t.beforeLoad(`(()=>{Object.defineProperty(HTMLBodyElement.prototype,'ui',{configurable:true,get(){return this.__kmui},set(v){Object.defineProperty(v,'version',{configurable:true,get(){return 4},set(){}});this.__kmui=v;}});})()`);
      await home(t);
      const st = await t.until(pageState(t), 'the page draws', 15000);
      t.ctx.note = st === 'message' ? 'says it needs a newer Newbound' : 'works (not on the kit)';
      t.expect(st === 'message' || !(await onKit(t)), 'the page is on the kit, yet it started on an older Newbound');
      if (st === 'message') { await t.find('link', 'Open Peers'); await t.find('link', 'All apps'); }
      await t.shot('old-newbound');
    },
  },
  {
    id: 'no-ui-ready', group: 'main', features: [],
    title: 'If app.ui never calls uiReady, Camera says it needs a newer Newbound within 10 seconds',
    run: async (t) => {
      await t.beforeLoad(`(()=>{Object.defineProperty(HTMLBodyElement.prototype,'ui',{configurable:true,get(){return this.__kmui},set(v){Object.defineProperty(v,'ready',{configurable:true,get(){return function(){}},set(){}});this.__kmui=v;}});})()`);
      await t.open(PAGE, { settle: 1500 });
      const st = await t.until(pageState(t), 'something on the page', 16000);
      t.ctx.note = st;
      t.expect(st === 'message' || !(await onKit(t)), 'the page is on the kit, yet it started without uiReady');
      await t.shot('no-ui-ready');
    },
  },

  // ---------------------------------------------------------------- no camera
  {
    id: 'no-camera', group: 'nocam', features: ['CAM-08', 'CAM-22'],
    title: 'No camera: the picture area says so, Full screen is gone, Settings says so too',
    run: async (t) => {
      await home(t);
      await t.see('No camera found on this machine.');
      t.expect(!(await t.has('button', 'Full screen')), 'Full screen shows with no camera');
      await t.shot('no-camera');
      await t.click('button', 'Settings');
      await t.until(async () => /No camera found on this machine/.test(await t.eval(`[...document.querySelectorAll('[role=dialog]')].map(d=>d.innerText).join(' ')`)), 'the dialog to say no camera', 10000);
      t.expect((await selects(t)).filter((o) => o.join(',') === '0,90,180,270').length === 0, 'the camera pickers show with no camera');
      await t.shot('no-camera-settings');
    },
  },
  {
    id: 'phone-nocam', group: 'nocam', features: ['CAM-08'], viewport: [390, 844, true],
    title: 'No camera, on a phone',
    run: async (t) => {
      await home(t);
      await t.see('No camera found on this machine.');
      await t.shot('phone-no-camera');
    },
  },

  // ---------------------------------------------------------------- settings saved
  {
    id: 'save', group: 'settings', features: ['CAM-13', 'CAM-17', 'CAM-18', 'CAM-21', 'CAM-23'],
    title: 'Save: pick the camera, turn DVR on, save; the settings stay and recording starts',
    run: async (t) => {
      await home(t);
      await t.see('Choose a camera');
      await openSettings(t);
      await t.click('checkbox', 'DVR');
      await t.click('button', 'Save');
      await t.until(async () => !(await t.has('button', 'Save')), 'the dialog to close', 10000);
      const s = await settings(t);
      t.expect(s.dvr === true && s.device && s.device !== 'null', 'not saved: ' + JSON.stringify(s));
      await t.until(async () => (await status(t)).recording, 'recording to start', 30000);
      await picture(t, 40000);
      await openSettings(t);
      t.expect((await box(t, 'DVR')).checked === true, 'DVR is off after a reload of the settings');
      await t.click('button', 'Cancel');
      await t.shot('saved');
    },
  },

  // ---------------------------------------------------------------- recording
  {
    id: 'dvr', group: 'dvr', features: ['CAM-23', 'CAM-26', 'CAM-27', 'CAM-28'],
    title: 'DVR: the newest recording, a picture every 2 seconds, Play plays it, Download saves an MP4',
    run: async (t) => {
      await t.open('/app/index.html', { settle: 300 });
      await chooseCamera(t, { dvr: true, recording: true, motion: true });
      await t.until(async () => { const s = await status(t); return s.first && s.last && s.last - s.first > 16000; }, 'about 16 s of recording', 60000);
      await home(t);
      await picture(t);
      await tab(t, 'DVR');
      await t.notSee('DVR is off', { timeout: 500 });
      // a picture every 2 seconds: the 5 s default → 3 pictures
      // the old page draws the strip as its pickers come in: give it time
      let thumbs = 0;
      // (counted by their time stamp, data-time, before and after; a picture
      // not recorded yet shows the no-signal card)
      await t.until(async () => { thumbs = await t.eval(`document.querySelectorAll('[data-time]').length`); return thumbs >= 2 || null; }, 'the small pictures', 15000).catch(() => {});
      // one for every 2 seconds of the 5 s default (2 or 3, by where the clip starts)
      t.expect(thumbs >= 2, 'expected a small picture for every 2 s of 5 s, got ' + thumbs);
      const href = await clipLink(t);
      t.expect(/\/camera\/play\/\d+_\d+\.mp4$/.test(href), 'no clip link: ' + href);
      await t.shot('dvr');
      await clickPlay(t);
      await t.until(async () => t.eval(`[...document.querySelectorAll('video')].some(v=>v.offsetParent!==null&&(v.currentSrc||v.src||'').indexOf('/camera/play/')>=0&&v.readyState>=1)`), 'the clip to play', 30000);
      const size = await t.eval(`fetch(${JSON.stringify(href)}.replace(/^\\.\\.\\//,'/'),{credentials:'same-origin'}).then(r=>r.ok&&/mp4/.test(r.headers.get('content-type')||'')?r.arrayBuffer().then(b=>b.byteLength):0)`);
      t.expect(size > 1000, 'the clip download is empty: ' + size);
      await t.shot('dvr-playing');
      await tab(t, 'Live');
      await picture(t);
    },
  },
  {
    id: 'events', group: 'dvr', features: ['CAM-29', 'CAM-30'],
    title: 'Events: motion events with their pictures; clicking one plays it, from 2 s before to 2 s after',
    run: async (t) => {
      await t.open('/app/index.html', { settle: 300 });
      // the test picture never stops moving, so a real motion event never
      // ends: the list comes from the test, the pictures and the clip are real
      const s = await t.until(async () => { const s = await status(t); return s.first && s.last && s.last - s.first > 16000 ? s : null; }, 'recording', 60000);
      if (!s.motion) await chooseCamera(t, { dvr: true, recording: true, motion: true });
      const a = s.first + 4000, b = s.first + 10000;
      const ev = (x) => ({ time: x, jpg: '/keyframe/kf-' + x + '.jpg?timestamp=' + x, frames: [{ time: x }, { time: x + 2000 }] });
      await t.intercept([{ cmd: 'camera.events_page', action: 'fulfill', body: { status: 'ok', data: [ev(a), ev(b)] } }]);
      await home(t);
      await tab(t, 'Events');
      const pics = await t.until(async () => { const n = await t.eval(`[...document.querySelectorAll('img[src*="keyframe/kf-"]')].filter(i=>i.offsetParent!==null).length`); return n || null; }, 'the event pictures', 10000);
      t.expect(pics === 2, 'expected 2 event pictures, got ' + pics);
      await t.shot('events');
      await t.eval(`document.querySelector('img[src*="keyframe/kf-${a}"]').click()`);
      const src = await t.until(async () => t.eval(`(()=>{const v=[...document.querySelectorAll('video')].find(v=>(v.currentSrc||v.src||'').indexOf('/camera/play/')>=0);return v?(v.currentSrc||v.src):'';})()`), 'the event to play', 15000);
      t.expect(src.indexOf('/camera/play/' + (a - 2000) + '_' + (a + 2000 + 2000) + '.mp4') >= 0, 'the event plays the wrong range: ' + src);
      await t.shot('events-playing');
    },
  },

  // ---------------------------------------------------------------- the Peers tile
  {
    id: 'tile', group: 'tile', features: ['CAM-32', 'CAM-02', 'CAM-13'],
    title: 'The Peers dashboard tile shows another device\'s camera, with its tabs and its own settings',
    run: async (t) => {
      await chooseCamera(t, {}, 'B');
      await t.open('/app/index.html', { settle: 300 });
      const peers = (await t.http('A', '/peer/peers')).data;
      const list = (peers && peers.list) || peers || [];
      const b = list.find((p) => p && p.connected) || list[0];
      t.expect(b, 'setup: A has no peer');
      await t.until(async () => { const r = await t.http('A', '/peer/remote/' + b.id + '/camera/status'); return r.status === 'ok' && r.data ? r : null; }, 'B\'s camera through A', 30000);
      if (await t.has('button', 'Not now')) await t.click('button', 'Not now');
      await mountTile(t, b.id);
      await t.until(async () => (await t.eval(`(()=>{const w=document.getElementById('km-tile');const v=w&&[...w.querySelectorAll('video')].find(v=>v.readyState>=2&&!v.paused);const i=w&&[...w.querySelectorAll('img')].find(i=>i.offsetParent!==null&&i.naturalWidth>100&&!/no_signal/.test(i.src));return !!(v||i);})()`)) || null, 'B\'s picture in the tile', 40000);
      for (const n of ['Live', 'DVR', 'Events']) t.expect((await t.has('tab', n)) || (await t.has('button', n)), 'no ' + n + ' tab in the tile');
      await t.shot('tile');
      // the tile's own Settings (the host page may have its own ⚙ too)
      await t.eval(`document.querySelector('#km-tile [aria-label="Settings"]').click()`);
      await t.until(async () => /Camera settings/.test(await text(t)) && (await t.has('button', 'Save')), 'the tile\'s settings', 10000);
      await t.see(b.name || b.displayname || b.id);
      await t.shot('tile-settings');
      await t.click('button', 'Cancel');
    },
  },

  ...themeTasks(PAGE),
];
