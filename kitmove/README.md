# Camera in the kit-move suite

Camera moves onto Newbound's shared UI kit in wave 2. Newbound's kit-move
suite (`tools/kitmove/` in mraiser/newbound) proves that the move loses
nothing. Newbound's repo never names this library, so the app's part of the
suite lives here:

- `kitmove.json`: the app's config. It names the root control and the four
  controls it mounts (`camera.dvr`, also the Peers dashboard tile;
  `camera.live`; `camera.dvr_settings` and `camera.camera_settings`, the
  settings), the docs, the library and its Rust crate, and the commands the
  contract step may call.
- `camera.mjs`: the browser tasks. They click through the real page in
  headless Chrome, on disposable sandboxes, two of them paired as peers for
  the tile.
- `lab/`: a test-only stand-in for a Raspberry Pi camera. `rpicam-vid` lists
  one camera and streams ffmpeg's moving test picture (`testsrc2`) as H.264;
  `rpicam-still` writes one test picture. Camera's own code finds and drives
  it exactly as it does a real Pi camera, so live video, recording, clips and
  snapshots all run. A sandbox whose config says `kitmove_camera=none` has no
  camera. Nothing is installed: the suite puts `lab/` first on `PATH` for its
  own sandboxes only. It needs `ffmpeg`, which Camera needs anyway.
- `ledgers/`: what the page does today, taken from `origin/main` before any
  work on the move.
  - `camera.json`: features, code review, contracts.
  - `camera.scan.json`: the code scan.
  - `camera.md`: the readable view.
  - `camera.baseline.json`: calls and screens.

## Run it

From a Newbound checkout with a release build:

1. Build this crate with the same flowlang as the host (`camera/` pins
   0.3.55, the same as core):

   ```bash
   cargo build --release --features=serde_support
   ```

2. Run the suite, with `lab/` first on `PATH`:

   ```bash
   PATH=<this folder>/lab:$PATH KITMOVE_APP_DIRS=<this folder> python3 tools/kitmove/kitmove.py run camera
   PATH=<this folder>/lab:$PATH KITMOVE_APP_DIRS=<this folder> python3 tools/kitmove/kitmove.py check camera --before origin/master
   ```

`check` compares the app's `origin/main` (before) with this checkout (after).
Use `--app-before` and `--app-after` to pick other refs or folders.

What the suite can't prove here, and is checked by hand on real hardware: a
real camera on a Pi, a Mac and a Windows PC (CAM-12, CAM-34), a camera
unplugged and plugged back in (CAM-11), and full screen itself (headless
Chrome can't enter it; the tasks check the button).
