# Camera

Camera shows a live picture from a camera attached to your device, records it, and finds the moments when something moved.

## What it's for

Camera turns a computer or a Raspberry Pi with a camera into a small security camera that you run yourself. You can watch it live, rewind the recording to any moment in the last two days, save a clip, and see a list of the times something moved in front of it.

You can also watch the camera from your other devices. On another device, the camera appears as a tile in the **Peers** app. The video goes directly between your devices, and no outside service is involved. Camera works offline and uses no AI: motion detection compares one picture with the one before it, on the device itself.

## Before you start

- Camera is installed and active on the device that has the camera. To install it, open the **Development** app, press **⎇ git** at the top, then **⇩ import from git**, and import `https://github.com/mraiser/camera.git`. Restart Newbound once when it asks.
- `ffmpeg` is installed on that device. Camera uses it for every kind of camera.
- On Linux, a USB camera also needs `v4l2-ctl` (on Debian, Ubuntu and Raspberry Pi OS it is in the `v4l-utils` package). A Raspberry Pi camera on the ribbon cable needs `rpicam-vid` and `rpicam-still` (or the older `libcamera-vid` and `libcamera-still`), which Raspberry Pi OS includes.
- On a Mac, install `ffmpeg` with `brew install ffmpeg`. Then allow the camera for the app that Newbound runs in (for example Terminal), in System Settings > Privacy & Security > Camera.
- On Windows, install `ffmpeg` with `winget install ffmpeg`, so that it is on the `PATH`.
- To watch the camera from another device, both devices need to be peers. A peer is another device running Newbound that yours is connected to. The device with the camera has to give yours the **admin** group, in its **Security** app.

## How to use it

### Watch the live picture

1. Open **Camera**.
2. The picture appears at the top, with the **Live**, **DVR** and **Events** tabs under it. "Connecting…" appears while the video starts.
3. Press the full-screen button (**Full screen**) at the bottom right of the picture to fill the screen. Press Esc or the exit button to return.

If the page says "No camera found on this machine.", Camera didn't find a camera. If it says "Choose a camera in ⚙.", a camera is attached but not chosen yet. See the next task.

### Choose a camera

1. Press the gear button (**Settings**) at the bottom right of the picture. **Camera settings** opens, and the live picture pauses.
2. Under **Camera**, choose the camera in **Select Camera**, then **Select Device**, **Select Device Format** and **Select Resolution**.
3. If the camera is mounted on its side or upside down, choose 90, 180 or 270 in **Select Rotation**.
4. Check the preview beside the fields.
5. Press **Save**.

The dialog reads the settings from the camera each time it opens. **Cancel** closes it without saving.

### Turn on recording

1. Open **Settings** and turn on **DVR**. DVR means continuous recording that you can rewind.
2. Check **Storage Directory**. By default, recordings go into `runtime/camera/storage` in the Newbound folder. Choose a folder on a disk with enough free space.
3. Choose a **Frame Rate**.
4. To find moments when something moved, turn on **Detect Motion**. Move **Sensitivity** higher to catch smaller movements. Move **Noise Cancellation** higher to ignore flicker and grain that is always there.
5. Press **Save**.

With **DVR** on, every save restarts the recording, and the dialog says so ("Saving restarts recording.").

### Watch a recording

1. Open the **DVR** tab. The picture changes to the newest recorded moment.
2. Use **Year**, **Month**, **Date**, **Hour**, **Minute** and **Second** to choose a start time. The lists only offer times that are in the recording.
3. Move the **Duration** slider to choose how long the clip is, from 5 seconds to 5 minutes.
4. A row of small pictures shows the clip, one for every 2 seconds. Click one to see it large.
5. Press the play button to play the clip.

To return to the live picture, open the **Live** tab.

### Save a clip

1. Choose the start time and **Duration** in the **DVR** tab.
2. Press the download button. The browser saves the clip as an MP4 file.

### Find motion

1. Turn on **DVR** and **Detect Motion** in **Settings**.
2. Open the **Events** tab. Each motion event is a small picture with its date and time, oldest first.
3. Click an event to play it, from 2 seconds before the movement started to 2 seconds after it ended.

### Watch a camera on another device

1. Open **Peers** and click the device that has the camera.
2. Open its **Dashboard** tab.
3. If the camera isn't there yet, choose ⋮ → **Add Control** → **Camera/DVR**.

The tile works like the Camera page, with the same tabs and the same **Settings**. Settings you save there change the camera on that device.

### Get an alert

Open the bell, then ⚙ **Alert settings**. It has two switches for Camera, both off until you turn them on:

- **Motion seen**: when motion detection starts an event. At most one alert a minute.
- **Camera went offline**: once each time a camera that was sending video stops.

## Features

Live picture

- `CAM-01` The Camera page shows the camera's picture with **Live**, **DVR** and **Events** tabs under it.
- `CAM-02` The live picture is a video stream. If the browser can't play it, or no video arrives within 12 seconds, it becomes a still picture that refreshes about every 2 seconds.
- `CAM-03` "Connecting…" appears while the picture starts, and disappears when the first picture arrives.
- `CAM-04` When the live video is more than 5 seconds behind, it jumps forward to the newest picture.
- `CAM-05` If the live video stops (after a save, or while the camera reconnects), the page connects again by itself after 2 seconds.
- `CAM-06` With **DVR** off, the camera is only in use while someone watches it. It closes 5 seconds after the last viewer leaves.
- `CAM-07` **Full screen** fills the screen with the picture or the clip that is playing. Esc or **Exit full screen** returns. Browsers that can't do it don't show the button. On an iPhone, only the video goes full screen.

No camera, or a lost camera

- `CAM-08` With no camera attached, the picture area says "No camera found on this machine." (or the name of the other device) and hides **Full screen**. **Settings** stays.
- `CAM-09` With a camera attached but none chosen, the picture area says "Choose a camera in ⚙."
- `CAM-10` When the camera's device can't be reached, the picture area shows the reason, or "Can't reach *name*.", and tries again, waiting longer each time, up to 30 seconds.
- `CAM-11` When a camera that was in use stops, Camera keeps trying to open it again, and recording continues when it returns. Meanwhile the live video stops moving, and the still picture shows a no-signal card.
- `CAM-12` On a Mac or a Windows PC without `ffmpeg`, the picture area says that `ffmpeg` isn't installed and how to install it. On a Mac that refuses the camera, it says where to allow it.

Settings

- `CAM-13` **Settings** opens **Camera settings**, with "This machine" or the other device's name under the title. The live picture pauses while it is open.
- `CAM-14` **Select Camera**, **Select Device**, **Select Device Format** and **Select Resolution** list what the attached cameras offer. Each list follows the one before it.
- `CAM-15` **Select Rotation** turns the picture by 0, 90, 180 or 270 degrees.
- `CAM-16` A preview shows the chosen camera. With **DVR** on, it shows the newest recorded picture instead.
- `CAM-17` With **DVR** off, the recording fields are grayed out.
- `CAM-18` With **DVR** on, "Saving restarts recording." appears, and **Save** restarts the recording.
- `CAM-19` **Frame Rate** offers 30, 25, 20, 15, 10 and 5 frames per second.
- `CAM-20` **Detect Motion** shows the **Sensitivity** and **Noise Cancellation** sliders, each from 0 to 11, with the value beside the name (for example "8 / 11").
- `CAM-21` A save that fails shows "Couldn't save:" and the reason, and the dialog stays open. **Cancel** closes it without saving.
- `CAM-22` With no camera attached, the dialog says "No camera found on this machine." in place of the camera fields.
- `CAM-35` The **Recording** section ends with a line on FFmpeg: "Uses FFmpeg, found on this device, for the live picture, recordings, still pictures and clips." and **About FFmpeg**, or "FFmpeg isn’t on this device. Without it, Camera can’t show or record anything. Camera never installs it for you." **About FFmpeg** opens **Made by others · Camera**. A Newbound without that notice shows the line alone.

Recording

- `CAM-23` With **DVR** on, Camera records all the time, in 2-second pieces, with one still picture for each piece.
- `CAM-24` Recordings, pictures, events and saved clips older than 2 days are deleted. Camera checks every minute.
- `CAM-25` The **DVR** tab says "DVR is off. Turn it on in ⚙ Settings." or "No recordings yet." when there is nothing to show.
- `CAM-26` The **DVR** tab opens at the newest recording, and its date and time lists only offer recorded times.
- `CAM-27` **Duration** goes from 5 seconds to 5 minutes. The row of small pictures shows one for every 2 seconds, and clicking one shows it large.
- `CAM-28` The play button plays the chosen clip. The download button saves it as an MP4 file.

Motion events

- `CAM-29` With **Detect Motion** on, Camera compares each new still picture with the one before, and records a motion event while they differ by more than **Sensitivity** allows.
- `CAM-30` The **Events** tab shows the newest 500 events as small pictures with date and time. Clicking one plays it, from 2 seconds before to 2 seconds after.
- `CAM-31` The **Events** tab says "Motion detection is off. Turn it on in ⚙ Settings." or "No motion events yet." when there is nothing to show.

Everywhere else

- `CAM-32` The **Peers** dashboard can show a **Camera/DVR** tile for another device's camera (⋮ → **Add Control** → **Camera/DVR**), with the same tabs and **Settings**.
- `CAM-33` **Alert settings**, under the bell, has two switches for Camera, both off by default: **Motion seen**, at most one a minute, and **Camera went offline**, once each time the camera stops.
- `CAM-34` Camera finds Raspberry Pi ribbon-cable cameras (listed as "Raspberry Pi - " and the sensor name) and USB cameras on Linux, cameras on a Mac (not its screens), and cameras on Windows.

## Your data

- Everything stays on the device with the camera. Recordings, still pictures, motion events and saved clips are in the **Storage Directory**, by default `runtime/camera/storage` in the Newbound folder.
- The settings are in `runtime/camera/botd.properties` in the Newbound folder.
- Camera records video only. It never records sound.
- Old recordings are deleted after 2 days. Nothing is kept longer unless you change that setting.
- When you watch from another device, the video goes directly over the encrypted connection between the two devices. No other server handles it.
- The preview in **Settings** uses short-lived picture files in the system's temporary folder. Each one is deleted after 10 seconds.

## What it doesn't do yet

- One camera for each device. **Select Camera** chooses which one.
- No sound.
- The number of days to keep, the bitrate and the V4L2 encoder can only be changed in `runtime/camera/botd.properties`, not in **Settings**.
- The old recordings are deleted only if **DVR** was on when Newbound started. If you turn on **DVR** later, restart Newbound once so that old recordings are deleted.
- After you change **Storage Directory**, the recordings in the old folder stay there. Camera no longer shows them or deletes them.
- **Select Rotation** turns still pictures and clips, but the code doesn't turn the live video.
- **Frame Rate** is grayed out while **DVR** is off, even though it also applies to the live picture.
- The **DVR** tab knows the recorded time range from when the page opened. To see newer recordings, reload the page (or open and close **Settings**).
- The box next to **Duration** shows the length, but typing in it changes nothing. Use the slider.
- A clip is built once and kept. If you ask again for the same time range, you get the same file, even if more of that range was recorded since.
- After "No camera found", Camera doesn't notice a newly connected camera until you reload the page.
- When the camera stops sending video, the live video stops moving but says nothing. Only the still picture shows the no-signal card.

## Made by others

Camera uses FFmpeg, a free program we didn't write (third-party software). It turns the camera's video into the live picture, recordings, still pictures and clips. Camera never downloads or installs it: it runs the copy already on the device. **About FFmpeg** in **Settings**, or ⚙ › This app › **Made by others**, says what it is, why it's here, and what it can and can't do.

## If something goes wrong

| What you see | What to do |
|---|---|
| "No camera found on this machine." | Check the cable. On Linux, install `v4l-utils` for USB cameras. On a Raspberry Pi camera, check that `rpicam-vid` works. Then reload the page. |
| "Choose a camera in ⚙." | Open **Settings**, choose the camera and press **Save**. |
| A message that `ffmpeg` isn't installed | Install it as the message says, then restart Newbound. |
| "FFmpeg isn’t on this device." in **Settings** | Install it (see Before you start), then open **Settings** again. If it still says so, restart Newbound. |
| A message that macOS didn't let Newbound open the camera | Allow the camera for the app Newbound runs in, in System Settings > Privacy & Security > Camera. Then restart Newbound. |
| "Can't reach *name*." | The other device is offline or not connected. Check it in **Peers**. |
| The no-signal card, or a live picture that doesn't move | The camera stopped sending video. Camera keeps trying. Check the cable and the power. |
| The picture refreshes every 2 seconds instead of moving | The browser couldn't play the video stream. Reload the page to try again. |
| "DVR is off. Turn it on in ⚙ Settings." | Turn on **DVR** in **Settings** and press **Save**. |
| "No recordings yet." | Wait a few seconds after turning on **DVR**, then reload the page. |
| "Motion detection is off. Turn it on in ⚙ Settings." | Turn on **DVR** and **Detect Motion** in **Settings**. |
| Too many motion events | Move **Sensitivity** lower or **Noise Cancellation** higher. |
| No motion events when something moved | Move **Sensitivity** higher. |
| "Couldn't save:" and a reason | Fix what the reason says, then save again. If the camera is on another device, check that the device is connected. |
| The disk is filling up | Restart Newbound with **DVR** on, so that old recordings are deleted. Or set **Storage Directory** to a folder on a bigger disk. |
