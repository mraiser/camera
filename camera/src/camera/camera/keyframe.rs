use ndata::dataobject::DataObject;
use chrono::DateTime;
use chrono::Utc;
use chrono::TimeZone;
use chrono::Datelike;
use chrono::Timelike;
use std::path::Path;
use crate::camera::camera::settings::settings;
use ndata::data::Data;
use flowlang::datastore::DataStore;

pub fn execute(o: DataObject) -> DataObject {
    ::flowlang::rustcmd::guard(&o, &["timestamp"], || {
        let arg_0: String = o.get_string("timestamp");
        keyframe(arg_0)
    })
}

pub fn keyframe(timestamp: String) -> String {
// timestamp arrives raw off the URL (the DVR picker can emit NaN when
// the archive is empty): parse leniently, soft-fail to no-signal.
let timestamp = match timestamp.trim().parse::<i64>() {
  Ok(t) => t,
  Err(_) => { return DataStore::new().root.join("camera").join("_ASSETS").join("no_signal.jpg").into_os_string().into_string().unwrap(); }
};
let settings = settings(Data::DNull);
let storage = settings.get_string("storage");

let now:DateTime<Utc> = Utc.timestamp_millis_opt(timestamp).unwrap();
let year = now.year();
let month = now.month();
let day = now.day();
let hour = now.hour();
let minute = now.minute();
let second = now.second();
let index = second / 2;

Path::new(&storage)
	.join("keyframes")
    .join(year.to_string())
    .join(month.to_string())
    .join(day.to_string())
    .join(hour.to_string())
    .join(minute.to_string())
    .join(index.to_string()+".jpg")
    .into_os_string()
    .into_string()
    .unwrap()
}
