use ndata::dataobject::DataObject;
use flowlang::datastore::DataStore;
use flowlang::flowlang::system::time::time;

pub fn execute(o: DataObject) -> DataObject {
    ::flowlang::rustcmd::guard(&o, &[], || {
        moon()
    })
}

pub fn moon() -> DataObject {
// The Camera moon in another device's Peers (data/camera/_ASSETS/moons.json, scope
// peer): a red dot while this device's camera records. The same rule status uses
// (a keyframe in the last 4 s, kept in memory by on_capture) without status's walk
// of the keyframe folders: a pure read of the globals, nothing else.
let apps = DataStore::globals().get_object("system").get_object("apps");
let recording = apps.try_get_object("camera").ok()
  .and_then(|m| m.try_get_int("last_keyframe").ok())
  .map(|t| time() - t < 4000)
  .unwrap_or(false);
let mut d = DataObject::new();
d.put_boolean("show", recording);
if recording { d.put_string("mark", "rec"); } else { d.put_null("mark"); }
let mut r = DataObject::new();
r.put_string("status", "ok");
r.put_object("data", d);
r

}
