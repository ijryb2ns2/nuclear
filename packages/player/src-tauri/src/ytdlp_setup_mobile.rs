use std::path::PathBuf;
use tauri::{command, AppHandle};

pub async fn ensure_binary(_app_handle: &AppHandle) -> Result<PathBuf, String> {
    Err("yt-dlp subprocess is not supported on mobile (iOS/Android).".into())
}

#[command]
#[specta::specta]
pub async fn ytdlp_ensure_installed(_app_handle: AppHandle) -> Result<bool, String> {
    Ok(false)
}
