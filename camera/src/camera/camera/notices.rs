use ndata::dataobject::DataObject;
use ndata::dataarray::DataArray;
use std::path::PathBuf;

// ---- Made by others: the third-party software Camera uses (DESIGN.md §X.23: every app tells you what it uses that we didn't write) ----

/// "Mac", "Windows PC" or "device", for "on this …".
fn device_word() -> &'static str {
  match std::env::consts::OS { "macos" => "Mac", "windows" => "Windows PC", _ => "device" }
}

/// Where `Command::new("ffmpeg")` (live, start_recording) and `system_call` with "ffmpeg"
/// (available, snapshot, on_capture, play) would find FFmpeg, without running it. Unix: the
/// PATH (`/bin:/usr/bin` when there is none), the first file with an execute bit. Windows:
/// Newbound's own folder, the system folders, then the PATH, for ffmpeg.exe, the order Rust's
/// standard library searches.
fn ffmpeg_path() -> Option<PathBuf> {
  let mut dirs: Vec<PathBuf> = Vec::new();
  let path = std::env::var_os("PATH");
  if cfg!(windows) {
    if let Some(d) = std::env::current_exe().ok().and_then(|p| p.parent().map(|d| d.to_path_buf())) { dirs.push(d); }
    if let Some(root) = std::env::var_os("SystemRoot") {
      let root = PathBuf::from(root);
      dirs.push(root.join("System32"));
      dirs.push(root.join("System"));
      dirs.push(root);
    }
    if let Some(p) = &path { dirs.extend(std::env::split_paths(p)); }
  } else {
    match &path {
      Some(p) => dirs.extend(std::env::split_paths(p)),
      None => { dirs.push(PathBuf::from("/bin")); dirs.push(PathBuf::from("/usr/bin")); }
    }
  }
  let name = if cfg!(windows) { "ffmpeg.exe" } else { "ffmpeg" };
  dirs.into_iter().filter(|d| !d.as_os_str().is_empty()).map(|d| d.join(name)).find(|f| runnable(f))
}

#[cfg(unix)]
fn runnable(f: &PathBuf) -> bool {
  use std::os::unix::fs::PermissionsExt;
  std::fs::metadata(f).map(|m| m.is_file() && m.permissions().mode() & 0o111 != 0).unwrap_or(false)
}
#[cfg(not(unix))]
fn runnable(f: &PathBuf) -> bool { f.is_file() }

fn ffmpeg_item(at: &str, d: &str) -> DataObject {
  let os = std::env::consts::OS;
  // what FFmpeg reads the camera with here (available.rs, start_recording.rs)
  let reads = match os {
    "macos" => " On a Mac it also finds the cameras and reads the picture from them.".to_string(),
    "windows" => " On a Windows PC it also finds the cameras and reads the picture from them.".to_string(),
    _ => " It also reads the picture from a USB camera. A Raspberry Pi camera is read by the Pi\u{2019}s own camera tool (rpicam), not by FFmpeg.".to_string(),
  };
  let mut o = DataObject::new();
  o.put_string("id", "ffmpeg");
  o.put_string("name", "FFmpeg");
  o.put_string("tech", &format!("ffmpeg at {}", at));
  o.put_string("license", "LGPL or GPL");
  o.put_string("out", "No");
  o.put_boolean("outy", false);
  o.put_string("summary", &format!("Turns the camera\u{2019}s video into the live picture, recordings, still pictures and clips, on this {}.", d));
  o.put_string("what", "A free, widely used program for audio and video files.");
  o.put_string("why", &format!("Without it, Camera can\u{2019}t show or record anything. It turns the camera\u{2019}s video into the live picture in your browser, cuts recordings into 2-second pieces while DVR is on, makes a still picture from each piece (motion detection compares them), makes the preview in Camera settings, and joins pieces into a clip when you play or download one.{}", reads));
  o.put_string("how", &format!("Camera starts the ffmpeg at {} as its own program on this {}, one for each job: one for each live viewer, one for the recording while DVR is on, and one at a time for each still picture and clip. It hands FFmpeg the camera\u{2019}s video through a pipe from Newbound, or files Camera recorded. FFmpeg sends its work back through the pipe, or writes it in Camera\u{2019}s storage folder or this {}\u{2019}s temporary folder.", at, d, d));
  o.put_string("spy", &format!("FFmpeg can read from the internet when it\u{2019}s asked to, but Camera never asks. It gives FFmpeg only a camera on this {}, video through a pipe from Newbound, and files on this {}. When you watch from another device, Newbound carries the picture there, not FFmpeg.", d, d));
  o.put_string("license_text", "LGPL or GPL, depending on how this copy was built (most Linux copies are GPL). It runs as its own program, so its license doesn\u{2019}t reach Newbound\u{2019}s code or your recordings.");
  o.put_string("safe", &format!("We never download or install it. Camera runs the copy already on this {}, and starts it directly, never through a shell.", d));
  let mut n = DataArray::new();
  n.push_string("We can\u{2019}t vouch for a copy we didn\u{2019}t install. Get it from your system\u{2019}s installer or ffmpeg.org.");
  n.push_string("It\u{2019}s one of the most used programs of its kind, but it\u{2019}s still one we didn\u{2019}t write.");
  n.push_string(&format!("What Camera asks of FFmpeg was checked in Camera\u{2019}s code, not by watching this {}\u{2019}s network.", d));
  if os != "macos" && os != "windows" {
    n.push_string("The camera tools Camera also runs (rpicam on a Raspberry Pi, v4l2-ctl for USB cameras) are made by others too. This notice doesn\u{2019}t cover them yet.");
  }
  o.put_array("notes", n);
  o
}

pub fn execute(o: DataObject) -> DataObject {
    ::flowlang::rustcmd::guard(&o, &[], || {
        notices()
    })
}

pub fn notices() -> DataObject {
let d = device_word();
let mut items = DataArray::new();
if let Some(p) = ffmpeg_path() { items.push_object(ffmpeg_item(&p.display().to_string(), d)); }
let mut o = DataObject::new();
o.put_string("device", d);
o.put_string("term", "software");
o.put_array("before", DataArray::new());
o.put_string("line", "");
o.put_array("items", items);
o

}
