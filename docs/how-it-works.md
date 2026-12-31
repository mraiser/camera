# How Camera works

Camera is one library, `camera`, with a Rust crate (`camera/`, a hot-reload dylib) behind its commands. One capture process owns the camera: `rpicam-vid` (or `libcamera-vid`) on a Raspberry Pi, `ffmpeg` everywhere else. Its H.264 output goes into a fan-out of byte streams. One consumer is the DVR writer, which cuts 2-second MP4 segments into the archive. The others are live viewers, each remuxed by its own `ffmpeg` into fragmented MP4 for the browser. Each archived segment fires a `keyframe` event, and `on_capture` turns that segment into a JPEG and runs motion detection on it. Everything runs on the device with the camera. Other devices reach it through `/peer/remote/<uuid>/camera/...`.

## Parts

| Control | What it is |
|---|---|
| `camera.camera` | The Camera page (`/camera/index.html`): title bar with ⌂, then `camera.dvr` |
| `camera.dvr` | The picture area plus the **Live**, **DVR** and **Events** tabs. Also the Peers dashboard tile, type `camera:dvr`, title **Camera/DVR** |
| `camera.live` | The live picture, the "No camera found" states, **Settings** and **Full screen** |
| `camera.dvr_settings` | **Camera settings** dialog body: the **Camera** section and the **Recording** section (ending with the FFmpeg line and **About FFmpeg**), **Cancel**, **Save** |
| `camera.camera_settings` | The camera pickers and the preview inside the **Camera** section |

Every control passes `peer` down. With no peer, a control calls `../camera/<cmd>`. With a peer, it calls `../peer/remote/<peer>/camera/<cmd>`.

### Commands

All commands are Rust. Their source is the `.rs` attachment of each command record, generated into `camera/src/camera/camera/`.

| Command | Does |
|---|---|
| `available` | Lists cameras as `{camera name: {device: {format: [[w, h], ...]}}}` |
| `settings(settings)` | Reads the settings (`settings=null`) or merges a JSON object into them, writes `runtime/camera/botd.properties`, and stops or restarts recording when `dvr` is in the object |
| `status` | The settings plus `app`, `recording` (a keyframe in the last 4 s) and `first` / `last`, the oldest and newest keyframe times |
| `start_recording` | Starts a capture with the DVR writer attached. Replaces any running capture |
| `stop_recording` | Sets the running capture's pid flag to false. The capture and the writer stop on their next loop |
| `live` | Attaches a viewer to the fan-out and returns a `video/mp4` stream. Opens a viewer-only capture (`start_live`) when nothing captures. Returns `404` when no device is set |
| `snapshot(device, format, width, height, rot)` | Grabs one frame into a temporary JPEG and returns the file. Bad geometry returns `no_signal.jpg` |
| `last_keyframe` | The newest keyframe JPEG, or `no_signal.jpg` when it is older than 10 s |
| `keyframe(timestamp)` | The keyframe JPEG for the 2-second slot of `timestamp` (epoch ms). A non-number returns `no_signal.jpg` |
| `keyframes` | Serves `/camera/keyframes/<path>` from `<storage>/keyframes/`. Refuses any path with `..` |
| `play` | Serves `/camera/play/<start>_<stop>.mp4`: joins the archive segments in that range and caches the result in `generated/` |
| `events` | Every motion event, oldest first. Unpaginated |
| `events_page(since, limit)` | The newest `limit` events at or after `since`, oldest first. The **Events** tab asks for `since=0&limit=500` and uses `events` when an older peer doesn't have `events_page` |
| `on_capture(jpg, timestamp, mp4)` | Handler for the `keyframe` event: writes the JPEG, then runs motion detection |
| `remove_old` | Deletes old files from the storage folder |
| `init` | Boot timer, 2 s after start: starts recording and the retention loop when `dvr` is on, and registers `camera:dvr` in `runtime/controls_available` |
| `notices` | Made by others (DESIGN.md §X.23): `{device, term: "software", before: [], line: "", items}`. `items` holds one FFmpeg item (the seven answers, `out: "No"`, `tech: "ffmpeg at <path>"`) only when FFmpeg is found the way Camera runs it: on the `PATH` (on Windows also Newbound's folder and the system folders, Rust's search order). It looks at the disk only: it runs nothing and contacts nothing. Kit `ui.version` 11 reads it for ⚙ › This app, Device settings and **About FFmpeg** |

## Finding cameras

`available` checks the operating system first.

- **macOS**: `ffmpeg -f avfoundation -list_devices true -i ""`. Each video device becomes `avfoundation:<index>`. Entries named "Capture screen" are skipped. Sizes come from asking for a `1x1` mode, which makes `ffmpeg` list the real ones.
- **Windows**: `ffmpeg -list_devices true -f dshow -i dummy`. Each video device becomes `dshow:<name>`. Sizes come from `-list_options true`.
- **Linux, including Raspberry Pi**: `rpicam-vid --list-cameras` (or `libcamera-vid`, whichever `which` finds first). Each camera becomes `Raspberry Pi - <sensor line>` with device `libcamera:<index>`, and its formats and sizes come from the mode lines. With no CSI camera, `v4l2-ctl --list-devices`, then `--list-formats-ext` for each `/dev/video*`. A stepwise size range is turned into the standard sizes that fit inside it (1920x1080 down to 240x180).

On macOS and Windows, the one format is `H264`, because Camera encodes those cameras itself. When the modes can't be read, it offers 1280x720 and 640x480. A missing `ffmpeg`, or a Mac that refuses the camera, is an error with the reason and the fix, and the tile shows that text. A Linux machine with no CSI tool and no `v4l2-ctl` gets an empty list, which the page shows as "No camera found on this machine."

## The capture

`start_recording` and `start_live` take `CAPTURE_LOCK`, put a new pid in `system.apps.camera`, set a `streams` object and call `open_camera`. One capture at a time.

`open_camera` builds the command from the settings:

| Device value | Command |
|---|---|
| `libcamera:<index>` (or the old `libcamera-apps`, index 0) | `rpicam-vid --camera <index> [-b <bitrate>] --framerate <fps> --inline --nopreview -t 0 --width <w> --height <h> -o -`. For 90 or 270, width and height are swapped |
| `avfoundation:<index>` (macOS only) | `ffmpeg -f avfoundation -framerate <fps> -video_size <w>x<h> -i <index>:none`, then `libx264` |
| `dshow:<name>` (Windows only) | `ffmpeg -f dshow -video_size <w>x<h> -i video=<name> -r <fps>`, then `libx264` |
| A `/dev/...` path | `ffmpeg -f v4l2 -vcodec <h264, mjpeg or yuyv422> -framerate <fps> -video_size <w>x<h> -i <device> [-b:v <bitrate>] -c <video_encoder> -f <codec> -` |

The `libx264` encode is `ultrafast`, `zerolatency`, a keyframe every `2 × fps` frames, and SPS/PPS repeated on every keyframe, so a viewer can join mid-stream. DirectShow gets no input frame rate, because some cameras refuse the whole open when the rate doesn't match a mode, and `-r` converts it instead. With no `resolution` saved, the capture uses 1280x720.

The capture reads stdout in blocks of up to 400 KB and writes each block to every stream in `streams`. A stream whose reader is gone, or that holds more than 32 MiB unread, is closed and removed.

**Reconnecting.** A capture keeps running until its pid flag is false. When the tool exits, the loop starts it again:

- A `/dev/...` device with no device node is checked every 5 s, without starting anything.
- Otherwise the wait is 5 s, doubled after each attempt that produced no frame, up to 30 s.
- The server log says so once per outage.
- When a stream that was flowing stops, the capture fires `app NOTIFY` with kind `camera.offline`, once per outage.

**Viewer-only capture.** With DVR off, `live` opens a capture with no DVR stream. When no stream is left for 5 s (`LIVE_GRACE_MS`), it stops itself. `snapshot` first calls `release_idle_capture`, which stops a viewer-only capture with no viewers and waits up to 3 s for it, so the settings preview can open the camera.

## Recording

`start_recording` attaches the `mp4` stream and waits for the first bytes. Then the writer:

1. Empties `<storage>/capture/` and runs `ffmpeg -framerate <fps> -i - ... -c copy -f segment -segment_time 2 capture/%d.mp4`.
2. When segment *n*+1 exists, segment *n* is complete. It moves to `archive/<Y>/<M>/<D>/<h>/<m>/<s/2>.mp4`, using the segment file's creation time in UTC. The 2-second slot is the file name.
3. Fires `camera keyframe` with `{mp4, jpg, timestamp}`, both paths relative to the storage folder.

`on_capture` runs on that event:

1. Takes the first frame of the segment with `ffmpeg -y -nostdin ... -vframes:v 1` into `keyframes/<same path>.jpg`, rotated with `transpose` when `rotation` is set. One extraction at a time (`SNAPPING`). An extraction that is still running causes the next one to be skipped.
2. With `motion` on, scales the JPEG to 64 × 64 and compares each pixel channel with the previous keyframe. Each channel keeps a moving average of its last 10 changes. The adjusted change is the change minus `motion_noise_cancel / 2` times that average, never below 0.
3. When the mean adjusted change is above `(0.2 − motion_sensitivity / 55) × 256`, the frame is part of an event. The first such frame fires `camera motion_begin` and, at most once every 60 s, `app NOTIFY` with kind `camera.motion`.
4. The first keyframe below the threshold ends the event. It fires `camera motion_end` and writes `events/<path of that keyframe>.json`: the first frame's `{time, score, adjusted, noise, mp4, jpg}` plus `frames`, every frame of the event.

Motion detection only runs on keyframes, so it needs DVR on.

## Live view

`camera.live` first calls `available`. An `ok` reply with no cameras is "No camera found on …" and nothing more is asked. An error reply shows its `msg`, or "Can't reach *name*.", and tries again after 1 s, doubling up to 30 s, while the tile is on the page. With a camera but no `device`, it shows "Choose a camera in ⚙."

With `window.MediaSource`, the page fetches `camera/live/live.mp4`. On the server, `live` adds a stream to the fan-out and pipes it through `ffmpeg -f h264 -i - -c:v copy -movflags frag_keyframe+empty_moov+default_base_moof -f mp4 -`. A source that isn't H.264 (an MJPEG camera with `video_encoder=copy`) is encoded with `libx264` and a keyframe every second instead. The page:

- reads the codec from the `avcC` (or `vpcC`) box of the first chunk;
- keeps at most 60 s in the buffer, trimming to the last 15 s;
- jumps to 0.5 s before the live edge when it is more than 5 s behind, checked every 2 s;
- changes to still pictures when nothing is buffered after 12 s, or when the stream fails before any data;
- reconnects after 2 s when a stream that was playing ends (the capture restarted).

Still pictures: with DVR on, the page loads `camera/last_keyframe`; with DVR off, `camera/snapshot` with the saved device, format, resolution and rotation. The next one loads 2 s after each picture arrives.

`live` applies no rotation. Rotation is applied to snapshots, keyframes and clips only.

## Playback and clips

The **DVR** tab reads `first` and `last` from `status` when the tile is built, and again when **Settings** closes. The pickers offer only the years, months, days, hours, minutes and seconds inside that range. The thumbnails are `camera/keyframe/kf-<t>.jpg?timestamp=<t>`, one every 2000 ms across the duration (5 s to 300 s).

Play and download both use `camera/play/<start>_<stop>.mp4`. `play`:

1. Returns `generated/<start>_<stop>.mp4` when it exists.
2. Otherwise lists every archive segment from `start` to `stop` in 2-second steps in a temporary `ffmpeg` concat file. On Windows, paths are written with forward slashes and quoted.
3. Joins them. A `libcamera` camera with rotation gets `-display_rotation`, an `MJPG` format is encoded to H.264, a rotated V4L2 camera gets `transpose`, and anything else is copied. The output has `-movflags faststart`.

An event clip runs from 2 s before the event's first frame to 2 s after its last frame.

## Retention

`remove_old` reads `archive/`, `events/`, `generated/` and `keyframes/` and deletes every file whose modification time is older than `days` (default 2.0). Then it deletes folders that are empty. `init` runs it every 60 s, but only when `dvr` is on at boot.

## Data

| What | Where |
|---|---|
| Settings | `runtime/camera/botd.properties` (kept out of git) |
| Segments being written | `<storage>/capture/<n>.mp4`, emptied on each recording start |
| Recording | `<storage>/archive/<Y>/<M>/<D>/<h>/<m>/<s/2>.mp4`, UTC |
| Keyframes | `<storage>/keyframes/<same path>.jpg` |
| Motion events | `<storage>/events/<same path>.json` |
| Clips | `<storage>/generated/<start>_<stop>.mp4` |
| Snapshots | The system temp folder, `<id>.jpg`, deleted after 10 s |
| Capture state (pid, streams, `last_keyframe`, `last_jpg`, `current_event`) | Memory, `system.apps.camera` |
| Dashboard tile | `camera:dvr` in the `runtime` library's `controls_available` |
| Alert kinds | `data/camera/_ASSETS/alerts.json`: `camera.motion` "Motion seen" and `camera.offline` "Camera went offline", both off by default |

`<storage>` defaults to `runtime/camera/storage`, relative to the Newbound folder.

## Over the network

- Nothing leaves the device unless another device asks for it. Camera uses no outside service.
- A Peers dashboard tile on another device calls every command through `peer.remote`. The live video, the still pictures, the clips and the settings go over the encrypted peer link.
- Alerts use the local `app NOTIFY` event and stay on the device with the camera.
- FFmpeg is never given a network address. Camera hands it a camera on the device, video through a pipe, or files on the device (`notices` says so in **About FFmpeg**).

## Security

- Every command has empty `readers`: admins only. A device watching through the Peers dashboard needs the `admin` group on the camera's device.
- `snapshot` takes the device from the URL. It accepts only `/dev/...` paths, `avfoundation:<digits>` on macOS, `dshow:<name>` without `"` on Windows, and `libcamera` values (whose index is parsed as a number). Every value goes to the tool as one argument, never through a shell.
- `keyframes` refuses a path containing `..`. `play` parses `start` and `stop` as integers.
- `keyframe`, `snapshot` and `events_page` parse their URL values leniently and return `no_signal.jpg` or defaults instead of failing.

## Settings

All settings live in `runtime/camera/botd.properties`. `settings` writes the whole merged object on every save.

| Key | Default | In the dialog | Changes |
|---|---|---|---|
| `camera` | none | **Select Camera** | The camera's display name, used to select it again in the dialog |
| `device` | none | **Select Device** | Which camera the capture opens |
| `format` | none | **Select Device Format** | The V4L2 input codec (`H264`, `MJPG`, `YUYV`), and how live and clips handle it |
| `resolution` | none (capture uses 1280x720) | **Select Resolution** | Capture size, `<w>x<h>` |
| `rotation` | `0` | **Select Rotation** | 0, 90, 180 or 270 |
| `dvr` | `false` | **DVR** | Records the archive. Saving with it on restarts recording after 2 s; saving with it off stops the capture |
| `storage` | `runtime/camera/storage` | **Storage Directory** | Root of every recording folder |
| `framerate` | `30` | **Frame Rate** | Capture frame rate |
| `motion` | `false` | **Detect Motion** | Runs motion detection on each keyframe |
| `motion_sensitivity` | `8` | **Sensitivity** (0–11) | Higher means a smaller change starts an event |
| `motion_noise_cancel` | `4` | **Noise Cancellation** (0–11) | Higher subtracts more of each pixel's usual change |
| `days` | `2.0` | none | Retention in days |
| `bitrate` | not set | none | Passed as `-b` to `rpicam-vid` or `-b:v` to V4L2 `ffmpeg` |
| `video_encoder` | `copy` | none | V4L2 only: the `ffmpeg -c` value for the capture |
| `recording` | none | written by **Save** | Same value as `dvr`. Nothing reads it |

## Limits and edge cases

| What | Value | Where it's set |
|---|---|---|
| Segment and keyframe interval | 2 s | `-segment_time 2` in `start_recording` |
| Viewer-only capture stays open with no viewers | 5 s | `LIVE_GRACE_MS` |
| Unread bytes per stream before it is dropped | 32 MiB | `start_recording`, `live` |
| Retry after a failed capture | 5 s, doubling to 30 s | `open_camera` |
| Missing V4L2 device node checked | every 5 s | `open_camera` |
| `last_keyframe` counts as live | 10 s | `last_keyframe` |
| `recording` flag in `status` | keyframe within 4 s | `status` |
| Retention sweep | every 60 s, `days` 2.0 | `init`, `remove_old` |
| Snapshot temp file kept | 10 s | `snapshot` |
| Motion alert | at most 1 per 60 s | `on_capture` |
| Events shown | newest 500 | `camera.dvr` JS |
| Clip length in the **DVR** tab | 5–300 s | `.durationslider` |
| Stall before falling back to still pictures | 12 s | `camera.live` JS |

Other limits:

- One camera per device, one capture at a time. No audio is captured.
- The retention loop starts only from `init`. Turning `dvr` on later starts recording but not the loop, so nothing is deleted until the next restart.
- `remove_old` calls `unwrap()` on directory reads and file metadata. A file that disappears during the sweep ends the loop's thread, and cleanup stops until restart.
- Changing `storage` leaves the old folder in place. Nothing reads or cleans it.
- `live` applies no rotation, so a rotated camera's live video isn't turned.
- When the camera stops sending, the capture keeps the streams open while it retries. A live viewer gets no data and no end of stream, so the video stops moving with no message. Only the still-picture fallback shows `no_signal.jpg`.
- The **DVR** tab reads `first` / `last` once. Newer recordings appear after a reload or after **Settings** closes.
- `play` caches by range. A clip made while its range was still being recorded stays short. A range with no segments makes no file, and the request fails.
- `on_capture` parses `resolution` with `unwrap()`. With DVR on and no resolution saved, every keyframe extraction fails.
- The **Duration** text box has no handler. Only the slider changes the length.
- **Frame Rate** is in the recording fields, which are disabled while **DVR** is off, although the viewer-only capture uses it too.
- "No camera found" is checked once. A camera connected later needs a page reload.

## Feature checks

Setup for every check unless it says otherwise: one Newbound instance A with Camera active, a USB camera (Linux) or a Raspberry Pi camera, signed in as admin. For the Peers checks, a second instance B that A gives the `admin` group. Without a real camera, `rpicam-vid` and `rpicam-still` shims on the `PATH` that feed `ffmpeg testsrc2 -re` can replace a Raspberry Pi camera. Camera has no automated tests yet.

| ID | Steps | Expected | Test |
|---|---|---|---|
| `CAM-01` | Open `/camera/index.html` | Picture with **Live**, **DVR**, **Events** tabs | *none* |
| `CAM-02` | Open Camera; then open it in a browser without `MediaSource`, or block `camera/live` | Moving video; then a still picture that refreshes every 2 s | *none* |
| `CAM-03` | Reload Camera | "Connecting…", gone when the first picture arrives | *none* |
| `CAM-04` | Pause the video element for 10 s in dev tools, then play | It jumps to within 1 s of live | *none* |
| `CAM-05` | Watch live with DVR on; save **Settings** | Video stops, then returns within a few seconds without a reload | *none* |
| `CAM-06` | DVR off; open Camera, then close the tab | The capture process starts, then exits about 5 s after the tab closes | *none* |
| `CAM-07` | Press **Full screen**, then Esc | Picture fills the screen; Esc restores it and the buttons | *none* |
| `CAM-08` | Unplug every camera (or remove `v4l2-ctl`); open Camera | "No camera found on this machine."; no **Full screen**; **Settings** present | *none* |
| `CAM-09` | Camera attached, `device` not in `botd.properties`; open Camera | "Choose a camera in ⚙." | *none* |
| `CAM-10` | Open B's tile on A; stop B | The reason or "Can't reach B."; retries back off to 30 s | *none* |
| `CAM-11` | DVR on; unplug the camera for 1 min, then plug it in | Log says so once; recording continues after it returns | *none* |
| `CAM-12` | On a Mac with `ffmpeg` not on the `PATH`, open Camera | The "ffmpeg isn't installed on this Mac" message | *none* |
| `CAM-13` | Press **Settings** | **Camera settings**, "This machine" under the title; live picture paused | *none* |
| `CAM-14` | Change **Select Camera** | **Select Device**, format and resolution lists follow | *none* |
| `CAM-15` | Choose 90; **Save**; with DVR on, open **DVR** | Keyframes are turned 90 degrees | *none* |
| `CAM-16` | Open **Settings** with DVR off, then with DVR on | Snapshot preview; then the newest keyframe | *none* |
| `CAM-17` | Turn **DVR** off in the dialog | Recording fields grayed out and disabled | *none* |
| `CAM-18` | Turn **DVR** on in the dialog; **Save** | "Saving restarts recording." shows; the capture restarts after 2 s | *none* |
| `CAM-19` | Open **Frame Rate** | 30, 25, 20, 15, 10, 5 | *none* |
| `CAM-20` | Turn on **Detect Motion**; drag **Sensitivity** | Sliders appear; the value reads "*n* / 11" while dragging | *none* |
| `CAM-21` | Open B's tile settings; stop B; **Save** | "Couldn't save: …"; dialog stays open | *none* |
| `CAM-22` | No camera attached; open **Settings** | "No camera found on this machine." instead of the fields | *none* |
| `CAM-23` | DVR on for 1 min | New `.mp4` and `.jpg` every 2 s under `archive/` and `keyframes/` | *none* |
| `CAM-24` | Set `days=0.001`; restart with DVR on; wait 2 min | Files older than about 90 s are gone | *none* |
| `CAM-25` | Open **DVR** with DVR off; then with DVR on and an empty storage folder | "DVR is off. Turn it on in ⚙ Settings."; then "No recordings yet." | *none* |
| `CAM-26` | Open **DVR** after a few minutes of recording | The picture and pickers show the newest recording; only recorded times are offered | *none* |
| `CAM-27` | Drag **Duration** to 1:00; click a thumbnail | 31 thumbnails; the clicked one shows large | *none* |
| `CAM-28` | Press play, then download | The clip plays; an MP4 named `<start>_<stop>.mp4` downloads | *none* |
| `CAM-29` | DVR and motion on; wave in front of the camera | A new `events/.../*.json` with `frames` | *none* |
| `CAM-30` | Open **Events**; click an event | Thumbnails with date and time; the clip plays from 2 s before to 2 s after | *none* |
| `CAM-31` | Open **Events** with motion off; then on with no events | "Motion detection is off. Turn it on in ⚙ Settings."; then "No motion events yet." | *none* |
| `CAM-32` | On B, open A in Peers → **Dashboard** → ⋮ → **Add Control** → **Camera/DVR** | A's camera with all three tabs and **Settings** | *none* |
| `CAM-33` | Turn on both switches in **Alert settings** (under the bell); cause motion twice in 30 s; unplug the camera | One **Motion seen** alert; one **Camera went offline** alert | *none* |
| `CAM-34` | Open **Settings** on a Pi with a CSI camera, on a Mac, and on Windows | "Raspberry Pi - <sensor>"; the Mac's cameras without screens; the PC's cameras | *none* |
| `CAM-35` | Open **Settings** with `ffmpeg` on the `PATH`; press **About FFmpeg**, then Esc; start Newbound with a `PATH` without `ffmpeg` and open **Settings** again | The FFmpeg line and **About FFmpeg**; **Made by others · Camera** with FFmpeg and where it was found; Esc puts the keyboard on ⚙; then "FFmpeg isn’t on this device…" without the link | *none* |
