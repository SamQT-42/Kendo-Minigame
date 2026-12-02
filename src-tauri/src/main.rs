// Hide the console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

// The whole game lives in ../web. This program only opens a window and shows it.
fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("IPPON! could not start");
}
