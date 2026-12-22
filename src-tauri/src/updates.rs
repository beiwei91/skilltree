use serde_json::{json, Value};
use std::{sync::Mutex, time::Duration};
use tauri::{AppHandle, State};
use tauri_plugin_updater::{Update, UpdaterExt};

#[derive(Default)]
pub struct Pending(Mutex<Option<Update>>);

fn installer_url(version: &str) -> String {
    format!("https://github.com/beiwei91/skilltree/releases/download/v{version}/SkillTree_{version}_x64-setup.exe")
}

#[tauri::command]
pub async fn check_update(
    app: AppHandle,
    pending: State<'_, Pending>,
) -> Result<Option<Value>, String> {
    let updater = app
        .updater_builder()
        .timeout(Duration::from_secs(25))
        .build()
        .map_err(|_| "更新配置不可用")?;
    let result = updater
        .check()
        .await
        .map_err(|_| "无法获取更新信息，请检查 GitHub 连接或稍后重试")?;
    if let Some(update) = &result {
        if update.download_url.as_str() != installer_url(&update.version) {
            return Err("安装包地址与正式发布版本不匹配".into());
        }
    }
    let info = result
        .as_ref()
        .map(|u| json!({"version":u.version,"notes":u.body}));
    *pending.0.lock().map_err(|_| "更新状态不可用")? = result;
    Ok(info)
}

#[tauri::command]
pub async fn install_update(version: String, pending: State<'_, Pending>) -> Result<(), String> {
    let mut update = pending
        .0
        .lock()
        .map_err(|_| "更新状态不可用")?
        .take()
        .filter(|u| u.version == version)
        .ok_or("版本已变化，请重新检查")?;
    update.timeout = Some(Duration::from_secs(300));
    // Only the native updater handles installer bytes. download verifies the embedded public key.
    let bytes = update
        .download(|_, _| {}, || {})
        .await
        .map_err(|_| "下载失败或签名校验未通过，未执行安装。请重新检查更新")?;
    update
        .install(bytes)
        .map_err(|_| "无法启动安装程序，请关闭其他 SkillTree 窗口后重试")
        .map_err(String::from)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn release_contract() {
        let config: Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let version = env!("CARGO_PKG_VERSION");
        assert_eq!(config["version"], version);
        let updater = &config["plugins"]["updater"];
        assert_eq!(updater["requireSignedVersion"], true);
        assert_eq!(updater["windows"]["installMode"], "passive");
        assert_eq!(
            updater["endpoints"][0],
            "https://github.com/beiwei91/skilltree/releases/latest/download/latest.json"
        );
        assert_eq!(installer_url("2.0.1"),"https://github.com/beiwei91/skilltree/releases/download/v2.0.1/SkillTree_2.0.1_x64-setup.exe");
    }
}
