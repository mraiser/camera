use ndata::dataobject::DataObject;
use crate::camera::camera::settings::settings;
use ndata::data::Data;
use flowlang::datastore::DataStore;

pub fn execute(o: DataObject) -> DataObject {
    ::flowlang::rustcmd::guard(&o, &["nn_path"], || {
        let arg_0: String = o.get_string("nn_path");
        keyframes(arg_0)
    })
}

pub fn keyframes(nn_path: String) -> String {
let settings = settings(Data::DNull);
let storage = settings.get_string("storage");
// nn_path comes straight off the URL: serve only from inside the
// keyframes tree, never a traversal out of it
if nn_path.len() < 18 || nn_path.contains("..") {
  return DataStore::new().root.join("camera").join("_ASSETS").join("no_signal.jpg").into_os_string().into_string().unwrap();
}
let x = storage + "/keyframes/" + &nn_path[18..];
x
}
