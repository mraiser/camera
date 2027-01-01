use ndata::dataobject::DataObject;
use flowlang::datastore::DataStore;
use ndata::databytes::DataBytes;
use flowlang::flowlang::system::unique_session_id::unique_session_id;
use ndata::data::Data;
use crate::camera::camera::settings::settings;
use crate::camera::camera::available::is_libcamera;
use crate::camera::camera::start_recording::start_live;
use std::thread;
use std::process::Command;
use std::process::Stdio;
use core::time::Duration;
use std::io::Read;
use std::io::Write;

pub fn execute(o: DataObject) -> DataObject {
    ::flowlang::rustcmd::guard(&o, &[], || {
        live()
    })
}

pub fn live() -> DataBytes {
let system = DataStore::globals().get_object("system");
let meta = system.get_object("apps").get_object("camera");

// No capture running (DVR off): open the camera for viewers (start_live).
// No camera chosen yet: the platform 404 sentinel, and the tile falls
// back to its no-camera / snapshot states.
if !meta.has("pid") && !start_live() {
  return DataBytes::from_bytes(&"404".as_bytes().to_vec());
}
if !meta.has("streams") {
  return DataBytes::from_bytes(&"404".as_bytes().to_vec());
}

let mut streams = meta.get_object("streams");

let inputstream = DataBytes::new();
let id = unique_session_id();
streams.put_bytes(&id, inputstream.clone());

let outputstream = DataBytes::new();
outputstream.set_mime_type(Some("video/mp4".to_string()));
let o2 = outputstream.clone();

thread::spawn(move || {
  let settings = settings(Data::DNull);
  let fps = settings.get_int("framerate");
  let device = settings.get_string("device");
  let format = settings.get_string("format");
  let video_encoder = match settings.has("video_encoder") {
    true => settings.get_string("video_encoder"),
    _ => "copy".to_string()
  };

  // The fan-out carries whatever the capture process emits: an H.264
  // elementary stream for libcamera, v4l2-H264, or an h264 encoder;
  // MJPEG when an MJPG source is passed through. H.264 remuxes with
  // -c copy (no transcode on the Pi); anything else must be encoded
  // for the browser.
  let h264 = is_libcamera(&device) || format == "H264".to_string() || video_encoder == "h264".to_string();

  let mut args:Vec<String> = Vec::new();
  // low delay: no input buffering, and no 5 s of probing a raw H.264 pipe
  // before the first byte goes out (ffmpeg still reads on until it has
  // the SPS, which --inline repeats at every keyframe)
  args.push("-fflags".to_string()); args.push("nobuffer".to_string());
  args.push("-flags".to_string()); args.push("low_delay".to_string());
  args.push("-analyzeduration".to_string()); args.push("100000".to_string());
  args.push("-framerate".to_string()); args.push(fps.to_string());
  if h264 { args.push("-f".to_string()); args.push("h264".to_string()); }
  else if format == "MJPG".to_string() { args.push("-f".to_string()); args.push("mjpeg".to_string()); }
  args.push("-i".to_string()); args.push("-".to_string());
  if h264 {
    args.push("-c:v".to_string()); args.push("copy".to_string());
  }
  else {
    args.push("-c:v".to_string()); args.push("libx264".to_string());
    args.push("-preset".to_string()); args.push("ultrafast".to_string());
    args.push("-tune".to_string()); args.push("zerolatency".to_string());
    args.push("-pix_fmt".to_string()); args.push("yuv420p".to_string());
    // a keyframe every second: the mp4 is fragmented at keyframes, and
    // x264's default (one per 250 frames) delivered the picture to the
    // browser in ~8 s bursts (a USB MJPEG camera, DVR off)
    args.push("-g".to_string()); args.push(fps.max(1).to_string());
    args.push("-keyint_min".to_string()); args.push(fps.max(1).to_string());
    args.push("-sc_threshold".to_string()); args.push("0".to_string());
  }
  // one fragment per frame, written out at once: the browser gets each
  // frame as it is made, not a keyframe-to-keyframe chunk 1-2 s late
  args.push("-movflags".to_string()); args.push("frag_every_frame+empty_moov+default_base_moof".to_string());
  args.push("-flush_packets".to_string()); args.push("1".to_string());
  args.push("-f".to_string()); args.push("mp4".to_string());
  args.push("-".to_string());

  print!("{}", "ffmpeg"); for el in &args { print!(" {}", el); } println!("");

  let cmd = Command::new("ffmpeg")
    .args(args)
    .stdin(Stdio::piped())
    .stderr(Stdio::null())
    .stdout(Stdio::piped())
    .spawn();
  if cmd.is_err() {
    streams.remove_property(&id);
    inputstream.close_read();
    o2.close_write();
    return;
  }
  let mut child = cmd.unwrap();
  let mut stdin = child.stdin.take().unwrap();
  let mut stdout = child.stdout.take().unwrap();

  // ffmpeg stdout -> HTTP consumer. When the appserver loses the socket
  // it close_read()s the response DataBytes and write() returns false -
  // that is the teardown signal. A stalled-but-open client is caught by
  // the buffer cap instead.
  let pump = thread::spawn(move || {
    let mut buf = [0; 409600];
    loop {
      let x = stdout.read(&mut buf);
      if x.is_err() { break; }
      let x = x.unwrap();
      if x == 0 { break; }
      if !o2.write(&buf[0..x]) { break; }
      if o2.current_len() > 33554432 { break; }
    }
    o2.close_write();
  });

  // capture fan-out -> ffmpeg stdin. When the pump ends it drops ffmpeg
  // stdout, ffmpeg dies on the broken pipe, and this write fails.
  println!("Live viewer connected");
  // An H.264 viewer joins the capture mid-stream: skip to the next SPS
  // (--inline repeats it with every keyframe, once a second) so ffmpeg
  // starts on a picture it can decode. Without this, the short probe above
  // ends before it has seen one and ffmpeg gives up ("dimensions not set").
  let find_sps = |b:&[u8]| -> Option<usize> {
    let mut i = 0;
    while i + 3 < b.len() {
      if b[i] == 0 && b[i+1] == 0 && b[i+2] == 1 && (b[i+3] & 0x1f) == 7 { return Some(i); }
      i += 1;
    }
    None
  };
  let mut synced = !h264;
  let mut pending:Vec<u8> = Vec::new();
  let beat = Duration::from_millis(10);
  while inputstream.is_read_open() {
    let vec = inputstream.read(409600);
    if vec.len() > 0 {
      let data = if synced { vec } else {
        pending.extend_from_slice(&vec);
        match find_sps(&pending) {
          Some(i) => { synced = true; pending.split_off(i) }
          None => {
            // keep a start code split across two reads
            let n = pending.len();
            pending = pending.split_off(n - n.min(3));
            continue;
          }
        }
      };
      if stdin.write_all(&data).is_err() { break; }
    }
    else {
      if pump.is_finished() { break; }
      thread::sleep(beat);
    }
  }

  let _x = child.kill();
  let _x = child.wait();
  let _x = pump.join();

  // deregister from the capture fan-out - the pre-MSE version leaked one
  // dead consumer per view
  streams.remove_property(&id);
  inputstream.close_read();
  println!("Live viewer disconnected");
});

outputstream
}
