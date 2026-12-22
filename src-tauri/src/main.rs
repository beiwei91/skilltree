#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde_json::{json, Value};
use std::sync::Mutex;
use tauri::{Manager, State};
mod updates;

type Db = Mutex<Connection>;

fn initialize(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch("BEGIN IMMEDIATE;
        CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK(id=1), rev INTEGER NOT NULL, data TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS snapshots (id TEXT PRIMARY KEY, created INTEGER NOT NULL, label TEXT NOT NULL, data TEXT NOT NULL);
        COMMIT;")
}

fn current(conn: &Connection) -> rusqlite::Result<Option<(i64, String)>> {
    conn.query_row("SELECT rev,data FROM workspace WHERE id=1", [], |r| {
        Ok((r.get(0)?, r.get(1)?))
    })
    .optional()
}

fn commit(
    conn: &mut Connection,
    rev: i64,
    data: String,
    label: Option<String>,
    initial: Option<String>,
    id: String,
    now: i64,
) -> Result<(), String> {
    let tx = conn
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(err)?;
    let old = current(&tx).map_err(err)?;
    if old.as_ref().map_or(0, |v| v.0) != rev {
        return Err("其他窗口已修改数据，请重新载入后重试".into());
    }
    let latest: Option<i64> = tx
        .query_row("SELECT max(created) FROM snapshots", [], |r| r.get(0))
        .map_err(err)?;
    if label.is_some() || latest.is_none_or(|t| now.saturating_sub(t) > 86400000) {
        if let Some(before) = old.map(|v| v.1).or(initial) {
            tx.execute(
                "INSERT INTO snapshots VALUES(?,?,?,?)",
                params![id, now, label.as_deref().unwrap_or("自动快照"), before],
            )
            .map_err(err)?;
            tx.execute("DELETE FROM snapshots WHERE rowid NOT IN (SELECT rowid FROM snapshots ORDER BY created DESC,rowid DESC LIMIT 40)", []).map_err(err)?;
        }
    }
    tx.execute(
        "INSERT OR REPLACE INTO workspace VALUES(1,?,?)",
        params![rev + 1, data],
    )
    .map_err(err)?;
    tx.commit().map_err(err)
}

fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

#[tauri::command]
fn read_workspace(db: State<Db>) -> Result<Option<(i64, String)>, String> {
    let conn = db.lock().map_err(err)?;
    current(&conn).map_err(err)
}

#[tauri::command]
fn write_workspace(
    db: State<Db>,
    rev: i64,
    data: String,
    label: Option<String>,
    initial: Option<String>,
    id: String,
    now: i64,
) -> Result<(), String> {
    let mut conn = db.lock().map_err(err)?;
    commit(&mut conn, rev, data, label, initial, id, now)
}

#[tauri::command]
fn history(db: State<Db>) -> Result<Vec<Value>, String> {
    let conn = db.lock().map_err(err)?;
    let mut stmt = conn
        .prepare("SELECT id,created,label,data FROM snapshots ORDER BY created DESC,rowid DESC")
        .map_err(err)?;
    let rows = stmt.query_map([], |r| {
        Ok(json!({"id":r.get::<_,String>(0)?, "created":r.get::<_,i64>(1)?, "label":r.get::<_,String>(2)?, "data":r.get::<_,String>(3)?}))
    }).map_err(err)?;
    rows.collect::<rusqlite::Result<_>>().map_err(err)
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(updates::Pending::default())
        .setup(|app| {
            let dir = app.path().app_local_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let conn = Connection::open(dir.join("skilltree.sqlite3"))?;
            initialize(&conn)?;
            app.manage(Mutex::new(conn));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            read_workspace,
            write_workspace,
            history,
            updates::check_update,
            updates::open_releases,
            updates::install_update
        ])
        .run(tauri::generate_context!())
        .expect("SkillTree 启动失败");
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn conflicts_and_history() {
        let mut c = Connection::open_in_memory().unwrap();
        initialize(&c).unwrap();
        assert_eq!(current(&c).unwrap(), None);
        for i in 0..45 {
            commit(
                &mut c,
                i,
                i.to_string(),
                Some("test".into()),
                None,
                i.to_string(),
                i,
            )
            .unwrap();
        }
        assert!(commit(&mut c, 0, "stale".into(), None, None, "x".into(), 50).is_err());
        assert_eq!(current(&c).unwrap(), Some((45, "44".into())));
        assert_eq!(
            c.query_row("SELECT count(*) FROM snapshots", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            40
        );
    }
}
