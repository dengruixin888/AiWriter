#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // WebView storage and native library preferences must follow the same profile.
    if let Some(profile) = std::env::var_os("AIWRITER_PROFILE_DIR").map(std::path::PathBuf::from) {
        if profile.is_absolute() {
            std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", profile.join("webview"));
        }
    }
    aiwriter_client_lib::run();
}
