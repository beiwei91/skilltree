use serde_json::{json, Value};
use std::{
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::{ipc::Channel, AppHandle, State};
use tauri_plugin_updater::{Error, Update, Updater, UpdaterExt};

#[derive(Default)]
pub struct Pending(Mutex<Option<Update>>);

const API: &str = "https://api.github.com/repos/beiwei91/skilltree/releases";
const PAGE: &str = "https://github.com/beiwei91/skilltree/releases/latest";
const RETRIES: u32 = 3;
const TIMEOUT: Duration = Duration::from_secs(12);
const INVALID: &str = "版本信息不完整或格式有误。请打开发布页查看最新版本。";
const TIMEOUT_MSG: &str = "等待 GitHub 响应超时。请稍后重试，或打开发布页手动下载。";
const CONNECTION: &str = "无法连接 GitHub。请检查网络，或稍后再试。";

fn installer_url(version: &str) -> String {
    format!("https://github.com/beiwei91/skilltree/releases/download/v{version}/SkillTree_{version}_x64-setup.exe")
}

#[tauri::command]
pub fn open_releases() -> Result<(), String> {
    std::process::Command::new("explorer.exe")
        .arg(PAGE)
        .spawn()
        .map(|_| ())
        .map_err(|_| format!("请在浏览器中打开 {PAGE}"))
}

fn http_message(e: reqwest::Error) -> &'static str {
    if e.is_timeout() {
        TIMEOUT_MSG
    } else if e.is_decode() {
        INVALID
    } else if e.status().is_some_and(|s| matches!(s.as_u16(), 403 | 429)) {
        "GitHub 暂时限制了访问次数。请稍后重试，或打开发布页。"
    } else if e.is_status() {
        "GitHub 暂时无法提供更新文件。请稍后重试。"
    } else {
        CONNECTION
    }
}

fn check_message(e: Error) -> &'static str {
    match e {
        Error::Reqwest(e) => http_message(e),
        Error::ReleaseNotFound => "未找到正式版的更新文件。请打开发布页查看。",
        _ => INVALID,
    }
}

fn api_asset(release: &Value) -> Result<(&str, u64), &'static str> {
    let tag = release["tag_name"]
        .as_str()
        .and_then(|s| s.strip_prefix('v'))
        .ok_or(INVALID)?;
    let id = release["assets"]
        .as_array()
        .and_then(|items| items.iter().find(|a| a["name"] == "latest.json"))
        .and_then(|a| a["id"].as_u64())
        .ok_or(INVALID)?;
    Ok((tag, id))
}

// Only accept an asset ID from GitHub, never a server-supplied API hostname.
async fn api_check(updater: &Updater) -> Result<Option<Update>, &'static str> {
    let client = reqwest::Client::builder()
        .user_agent("SkillTree-Desktop")
        .timeout(TIMEOUT)
        .build()
        .map_err(http_message)?;
    let release: Value = client
        .get(format!("{API}/latest"))
        .send()
        .await
        .map_err(http_message)?
        .error_for_status()
        .map_err(http_message)?
        .json()
        .await
        .map_err(http_message)?;
    let (tag, id) = api_asset(&release)?;
    if tag == env!("CARGO_PKG_VERSION") {
        return Ok(None);
    }
    let manifest: Value = client
        .get(format!("{API}/assets/{id}"))
        .header("Accept", "application/octet-stream")
        .send()
        .await
        .map_err(http_message)?
        .error_for_status()
        .map_err(http_message)?
        .json()
        .await
        .map_err(http_message)?;
    if manifest["version"] != tag {
        return Err(INVALID);
    }
    updater.restore_update(manifest).map_err(check_message)
}

#[tauri::command]
pub async fn check_update(
    app: AppHandle,
    pending: State<'_, Pending>,
    progress: Channel<Value>,
) -> Result<Option<Value>, String> {
    let updater = app
        .updater_builder()
        .timeout(TIMEOUT)
        .build()
        .map_err(|_| "无法读取更新设置。请重新安装正式版。")?;
    let mut attempt = 0;
    let result = loop {
        let api = attempt % 2 == 1;
        progress
            .send(json!({"attempt":attempt,"api":api}))
            .map_err(|_| "已停止检查")?;
        let result = if api {
            api_check(&updater).await
        } else {
            updater.check().await.map_err(check_message)
        };
        match result {
            Ok(value) => break value,
            Err(e) if attempt == RETRIES => return Err(e.into()),
            Err(_) => {
                attempt += 1;
                tokio::time::sleep(Duration::from_millis(500 * attempt as u64)).await;
            }
        }
    };
    if let Some(update) = &result {
        if update.download_url.as_str() != installer_url(&update.version)
            || update.signature.trim().is_empty()
        {
            return Err(INVALID.into());
        }
    }
    let info = result
        .as_ref()
        .map(|u| json!({"version":u.version,"notes":u.body}));
    *pending.0.lock().map_err(|_| "请重新检查更新")? = result;
    Ok(info)
}

async fn download(
    update: &Update,
    progress: &Channel<Value>,
    attempt: u32,
) -> Result<Vec<u8>, Error> {
    let start = Instant::now();
    let mut last = Duration::ZERO;
    let mut bytes = 0usize;
    let _ = progress.send(json!({"attempt":attempt,"bytes":0}));
    update.download(|chunk,total|{
        bytes+=chunk;
        let elapsed=start.elapsed();
        if elapsed-last>=Duration::from_millis(180) || Some(bytes as u64)==total {
            last=elapsed;
            let _=progress.send(json!({"attempt":attempt,"bytes":bytes,"total":total,"speed":bytes as f64/elapsed.as_secs_f64().max(0.001)}));
        }
    },||{let _=progress.send(json!({"verifying":true}));}).await
}

#[tauri::command]
pub async fn install_update(
    version: String,
    pending: State<'_, Pending>,
    progress: Channel<Value>,
) -> Result<(), String> {
    let mut update = pending
        .0
        .lock()
        .map_err(|_| "请重新检查更新")?
        .take()
        .filter(|u| u.version == version)
        .ok_or("版本已变化，请重新检查")?;
    update.timeout = Some(Duration::from_secs(180));
    for attempt in 0..=RETRIES {
        match download(&update, &progress, attempt).await {
            Ok(bytes) => {
                return update
                    .install(bytes)
                    .map_err(|_| "未能启动安装程序。请关闭其他 SkillTree 窗口后重试。".into())
            }
            Err(Error::Reqwest(e)) if attempt == RETRIES => return Err(http_message(e).into()),
            Err(Error::Network(_)) if attempt == RETRIES => {
                return Err("无法下载安装包，请打开发布页手动下载。".into())
            }
            Err(Error::Reqwest(_) | Error::Network(_)) => {
                tokio::time::sleep(Duration::from_secs(1)).await
            }
            Err(_) => return Err("安装包未通过签名或版本检查，已停止安装。请重新检查更新。".into()),
        }
    }
    Err(CONNECTION.into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn api_requires_a_release_tag_and_manifest_id() {
        let mut release = json!({"tag_name":"v2.0.2","assets":[{"name":"setup.exe","id":10},{"name":"latest.json","id":42}]});
        assert_eq!(api_asset(&release), Ok(("2.0.2", 42)));
        release["assets"][1]["id"] = json!("https://example.org");
        assert_eq!(api_asset(&release), Err(INVALID));
        assert_eq!(api_asset(&json!({})), Err(INVALID));
    }

    #[test]
    fn invalid_release_is_not_reported_as_network_failure() {
        assert_eq!(
            check_message(Error::TargetNotFound("windows".into())),
            INVALID
        );
        assert_ne!(check_message(Error::ReleaseNotFound), CONNECTION);
        assert_eq!(RETRIES, 3);
    }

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
