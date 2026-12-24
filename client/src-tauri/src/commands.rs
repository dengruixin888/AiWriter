#[path = "book_archive.rs"]
pub mod book_archive;

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use uuid::Uuid;

#[derive(Debug, Serialize)]
pub struct ProviderHttpResponse {
    pub status: u16,
    pub body: String,
}

/// Sends provider requests from the native desktop process so WebView CORS
/// preflight handling cannot block OpenAI-compatible services.
#[tauri::command]
pub async fn provider_http_request(
    method: String,
    url: String,
    api_key: Option<String>,
    body: Option<String>,
) -> Result<ProviderHttpResponse, String> {
    let parsed_url = reqwest::Url::parse(url.trim()).map_err(|error| error.to_string())?;
    match parsed_url.scheme() {
        "http" | "https" => {}
        _ => return Err("模型服务地址必须使用 http 或 https".to_string()),
    }
    let method = reqwest::Method::from_bytes(method.trim().as_bytes())
        .map_err(|error| error.to_string())?;
    let client = reqwest::Client::new();
    let mut request = client.request(method, parsed_url);
    request = request.header(reqwest::header::ACCEPT, "application/json");
    if let Some(key) = api_key.filter(|value| !value.trim().is_empty()) {
        request = request.bearer_auth(key.trim());
    }
    if let Some(payload) = body {
        request = request
            .header(reqwest::header::CONTENT_TYPE, "application/json")
            .body(payload);
    }
    let response = request.send().await.map_err(|error| error.to_string())?;
    let status = response.status().as_u16();
    let body = response.text().await.map_err(|error| error.to_string())?;
    Ok(ProviderHttpResponse { status, body })
}

#[derive(Debug, Serialize)]
pub struct ClientEnvironment {
    pub app_version: String,
    pub platform: String,
    pub data_dir: String,
}

#[tauri::command]
pub fn emit_model_catalog_updated(
    app: tauri::AppHandle,
    catalog: serde_json::Value,
) -> Result<(), String> {
    use tauri::Emitter;
    app.emit("llm-catalog-updated", catalog)
        .map_err(|error| error.to_string())
}

fn data_dir() -> PathBuf {
    if let Some(profile) = profile_dir() {
        return profile;
    }
    if let Some(exe_dir) = std::env::current_exe()
        .ok()
        .and_then(|path| path.parent().map(|dir| dir.to_path_buf()))
    {
        return exe_dir;
    }
    dirs::data_local_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("AiWriter")
}
fn profile_dir() -> Option<PathBuf> {
    std::env::var_os("AIWRITER_PROFILE_DIR")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
}

fn credential_entry(key: &str) -> Result<keyring::Entry, String> {
    let service = match profile_dir() {
        Some(path) => {
            use std::hash::{DefaultHasher, Hash, Hasher};
            let mut hash = DefaultHasher::new();
            path.hash(&mut hash);
            format!("AiWriter-{:016x}", hash.finish())
        }
        None => "AiWriter".to_string(),
    };
    keyring::Entry::new(&service, &sanitize_key(key)).map_err(|error| error.to_string())
}
fn sanitize_key(value: &str) -> String {
    value
        .chars()
        .map(|character| {
            if character.is_ascii_alphanumeric() || character == '-' || character == '_' {
                character
            } else {
                '_'
            }
        })
        .collect()
}
fn project_file(project_id: &str) -> PathBuf {
    data_dir()
        .join("projects")
        .join(format!("{}.json", sanitize_key(project_id)))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BookAccess {
    pub full: bool,
    pub revision: u64,
}

fn book_access_file(book_id: &str) -> PathBuf {
    data_dir()
        .join("book-access")
        .join(format!("{}.json", sanitize_key(book_id)))
}

#[tauri::command]
pub fn get_book_access(book_id: String) -> Result<BookAccess, String> {
    match std::fs::read_to_string(book_access_file(&book_id)) {
        Ok(content) => serde_json::from_str(&content).map_err(|error| error.to_string()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(BookAccess {
            full: true,
            revision: 0,
        }),
        Err(error) => Err(error.to_string()),
    }
}

#[tauri::command]
pub fn set_book_access(
    book_id: String,
    full: bool,
    expected_revision: u64,
) -> Result<BookAccess, String> {
    let current = get_book_access(book_id.clone())?;
    if current.revision != expected_revision {
        return Err("授权状态已在别处变化，请刷新后再试".to_string());
    }
    let next = BookAccess {
        full,
        revision: current.revision.saturating_add(1),
    };
    let path = book_access_file(&book_id);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    let content = serde_json::to_string(&next).map_err(|error| error.to_string())?;
    atomic_write(&path, content.as_bytes())?;
    Ok(next)
}

#[tauri::command]
pub fn app_environment() -> ClientEnvironment {
    ClientEnvironment {
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        platform: std::env::consts::OS.to_string(),
        data_dir: data_dir().display().to_string(),
    }
}

#[tauri::command]
pub fn local_secret_get(key: String) -> Result<Option<String>, String> {
    let entry = credential_entry(&key)?;
    match entry.get_password() {
        Ok(value) => Ok(Some(value)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(error) => Err(error.to_string()),
    }
}

#[tauri::command]
pub fn local_secret_set(key: String, value: String) -> Result<(), String> {
    let entry = credential_entry(&key)?;
    entry
        .set_password(&value)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn local_secret_delete(key: String) -> Result<(), String> {
    let entry = credential_entry(&key)?;
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => (),
        Err(error) => return Err(error.to_string()),
    }
    Ok(())
}

#[tauri::command]
pub fn local_project_root() -> String {
    data_dir().join("projects").display().to_string()
}

#[tauri::command]
pub fn local_project_read(project_id: String) -> Result<Option<String>, String> {
    let path = project_file(&project_id);
    match std::fs::read_to_string(path) {
        Ok(value) => Ok(Some(value)),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error.to_string()),
    }
}

#[tauri::command]
pub fn local_project_write(project_id: String, content: String) -> Result<(), String> {
    let path = project_file(&project_id);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    atomic_write(&path, content.as_bytes())
}

#[tauri::command]
pub fn local_project_delete(project_id: String) -> Result<(), String> {
    match std::fs::remove_file(project_file(&project_id)) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.to_string()),
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryBook {
    pub id: String,
    pub title: String,
    pub folder: String,
    pub word_count: usize,
    pub chapter_count: usize,
    pub updated_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct LibraryManifest {
    version: u32,
    books: Vec<ManifestBook>,
    last_opened_book_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ManifestBook {
    id: String,
    folder: String,
    #[serde(default)]
    managed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryScan {
    pub root: String,
    pub books: Vec<LibraryBook>,
    pub skipped: usize,
    pub last_opened_book_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryFile {
    pub path: String,
    pub modified_at: String,
    pub size: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryTreeNode {
    pub name: String,
    pub path: String,
    pub kind: String,
    pub revision: Option<String>,
    pub size: Option<u64>,
    pub children: Vec<LibraryTreeNode>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalFileRevision {
    pub content: String,
    pub modified_at: String,
    pub size: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryTrashEntry {
    pub id: String,
    pub name: String,
    pub group: String,
    pub kind: String,
    pub deleted_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LocalTrashRecord {
    id: String,
    original_path: String,
    deleted_at: u64,
}

const TRASH_RETENTION_MS: u64 = 30 * 24 * 60 * 60 * 1000;
const LIBRARY_ROOT_GROUP: &str = "小说目录";

#[derive(Debug, Clone, Serialize, Deserialize)]
struct LocalSession {
    id: String,
    book_id: String,
    title: String,
    created_at: u64,
    updated_at: u64,
    #[serde(default)]
    mode: Option<String>,
    messages: Vec<LocalMessage>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct LocalMessage {
    id: String,
    session_id: String,
    role: String,
    content: String,
    created_at: u64,
}

fn library_config_file() -> PathBuf {
    data_dir().join("library-root.txt")
}
fn library_manifest_file(root: &Path) -> PathBuf {
    root.join(".aiwriter").join("manifest.json")
}
fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

fn configured_library_root() -> Result<Option<PathBuf>, String> {
    match std::fs::read_to_string(library_config_file()) {
        Ok(value) => {
            let trimmed = value.trim();
            if !trimmed.is_empty() {
                let path = PathBuf::from(trimmed);
                if path.is_dir() {
                    return Ok(Some(path));
                }
            }
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
        Err(error) => return Err(error.to_string()),
    }
    let default_root = data_dir().join("books");
    std::fs::create_dir_all(&default_root).map_err(|error| error.to_string())?;
    Ok(Some(default_root))
}

fn set_library_root(root: &Path) -> Result<(), String> {
    let path = library_config_file();
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    atomic_write(&path, root.display().to_string().as_bytes())
}

fn read_manifest(root: &Path) -> Result<LibraryManifest, String> {
    match std::fs::read_to_string(library_manifest_file(root)) {
        Ok(value) => serde_json::from_str(&value).map_err(|error| error.to_string()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(LibraryManifest {
            version: 1,
            ..Default::default()
        }),
        Err(error) => Err(error.to_string()),
    }
}

fn write_manifest(root: &Path, manifest: &LibraryManifest) -> Result<(), String> {
    let dir = root.join(".aiwriter");
    std::fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    let path = library_manifest_file(root);
    let value = serde_json::to_string_pretty(manifest).map_err(|error| error.to_string())?;
    atomic_write(&path, value.as_bytes())
}

fn atomic_write(path: &Path, contents: &[u8]) -> Result<(), String> {
    let parent = path.parent().ok_or_else(|| "文件路径无效".to_string())?;
    std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    let temporary = parent.join(format!(".aiwriter-{}.tmp", Uuid::new_v4()));
    use std::io::Write;
    let mut out = std::fs::OpenOptions::new().write(true).create_new(true)
        .open(&temporary).map_err(|error| error.to_string())?;
    let result = out.write_all(contents).and_then(|_| out.sync_all());
    drop(out);
    // Same-directory replacement: never unlink the last known good copy first.
    let result = result.and_then(|_| std::fs::rename(&temporary, path));
    if result.is_err() { let _ = std::fs::remove_file(&temporary); }
    result.map_err(|error| error.to_string())
}

fn valid_relative_path(value: &str) -> Result<PathBuf, String> {
    if value.len() > 512 || value.chars().any(|ch| ch.is_control()) {
        return Err("文件路径无效".into());
    }
    let normalized = value.replace('\\', "/");
    if normalized.trim().is_empty() || normalized.starts_with('/') || normalized.contains(':') {
        return Err("文件路径无效".into());
    }
    let mut path = PathBuf::new();
    for part in normalized.split('/') {
        if part.is_empty() {
            continue;
        }
        if part == "." || part == ".." || part.ends_with('.') || part.ends_with(' ') {
            return Err("文件路径无效".into());
        }
        let lower = part.trim().to_ascii_lowercase();
        let base = lower.split('.').next().unwrap_or("");
        if matches!(
            base,
            "con" | "prn" | "aux" | "nul"
                | "com1" | "com2" | "com3" | "com4" | "com5" | "com6" | "com7" | "com8" | "com9"
                | "lpt1" | "lpt2" | "lpt3" | "lpt4" | "lpt5" | "lpt6" | "lpt7" | "lpt8" | "lpt9"
        ) {
            return Err("文件路径包含系统保留名称".into());
        }
        path.push(part);
    }
    if path.components().next().is_none() {
        return Err("文件路径无效".into());
    }
    Ok(path)
}

fn is_reparse_point(metadata: &std::fs::Metadata) -> bool {
    if metadata.file_type().is_symlink() {
        return true;
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x0400;
        if (metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT) != 0 {
            return true;
        }
    }
    false
}

fn ensure_book_writable(book_id: &str) -> Result<(), String> {
    let access = get_book_access(book_id.to_string())?;
    if !access.full {
        return Err("BOOK_READ_ONLY: 当前作品处于只读保护状态，已拦截写操作".into());
    }
    Ok(())
}

const MAX_LOCAL_WRITE_BYTES: usize = 2 * 1024 * 1024;

fn book_from_manifest(
    root: &Path,
    manifest: &LibraryManifest,
    book_id: &str,
) -> Result<(ManifestBook, PathBuf), String> {
    let book = manifest
        .books
        .iter()
        .find(|item| item.id == book_id)
        .cloned()
        .ok_or_else(|| "作品不存在".to_string())?;
    let folder = valid_relative_path(&book.folder)?;
    if folder.components().count() != 1
        || !matches!(
            folder.components().next(),
            Some(std::path::Component::Normal(_))
        )
        || book.folder.starts_with('.')
    {
        return Err("作品目录路径无效".into());
    }
    let path = root.join(&folder);
    let metadata = std::fs::symlink_metadata(&path).map_err(|error| {
        if error.kind() == std::io::ErrorKind::NotFound {
            "作品目录不存在".to_string()
        } else {
            error.to_string()
        }
    })?;
    if metadata.file_type().is_symlink() {
        return Err("作品目录不能是符号链接".into());
    }
    if !metadata.is_dir() {
        return Err("作品目录不存在".into());
    }
    Ok((book, path))
}

fn file_modified(path: &Path) -> String {
    path.metadata()
        .ok()
        .and_then(|metadata| metadata.modified().ok())
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map(|value| value.as_nanos().to_string())
        .unwrap_or_default()
}

fn file_io_error(error: std::io::Error) -> String {
    if error.kind() == std::io::ErrorKind::NotFound {
        "文件不存在".into()
    } else {
        error.to_string()
    }
}

fn metadata_or_missing(path: &Path) -> Result<std::fs::Metadata, String> {
    match path.metadata() {
        Ok(metadata) => Ok(metadata),
        Err(error) => Err(file_io_error(error)),
    }
}

fn collect_text_files(
    root: &Path,
    current: &Path,
    files: &mut Vec<(String, String, u64)>,
) -> Result<(), String> {
    for entry in std::fs::read_dir(current).map_err(|error| error.to_string())? {
        let entry = entry.map_err(|error| error.to_string())?;
        let path = entry.path();
        let file_type = entry.file_type().map_err(|error| error.to_string())?;
        if file_type.is_symlink() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        if name == ".aiwriter" || name.starts_with('.') {
            continue;
        }
        if file_type.is_dir() {
            collect_text_files(root, &path, files)?;
            continue;
        }
        let extension = path
            .extension()
            .and_then(|value| value.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if extension != "md" && extension != "txt" {
            continue;
        }
        let relative = path
            .strip_prefix(root)
            .map_err(|error| error.to_string())?
            .to_string_lossy()
            .replace('\\', "/");
        let metadata = path.metadata().map_err(|error| error.to_string())?;
        files.push((relative, file_modified(&path), metadata.len()));
    }
    Ok(())
}

fn collect_library_tree(root: &Path, current: &Path) -> Result<Vec<LibraryTreeNode>, String> {
    let mut nodes = Vec::new();
    for entry in std::fs::read_dir(current).map_err(|error| error.to_string())? {
        let entry = entry.map_err(|error| error.to_string())?;
        let path = entry.path();
        let file_type = entry.file_type().map_err(|error| error.to_string())?;
        let name = entry.file_name().to_string_lossy().to_string();
        if file_type.is_symlink() || name.starts_with('.') || name == ".aiwriter" {
            continue;
        }
        let relative = path
            .strip_prefix(root)
            .map_err(|error| error.to_string())?
            .to_string_lossy()
            .replace('\\', "/");
        if file_type.is_dir() {
            nodes.push(LibraryTreeNode {
                name,
                path: relative,
                kind: "directory".into(),
                revision: None,
                size: None,
                children: collect_library_tree(root, &path)?,
            });
            continue;
        }
        let extension = path
            .extension()
            .and_then(|value| value.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if extension != "md" && extension != "txt" {
            continue;
        }
        let metadata = path.metadata().map_err(|error| error.to_string())?;
        nodes.push(LibraryTreeNode {
            name,
            path: relative,
            kind: "file".into(),
            revision: Some(file_modified(&path)),
            size: Some(metadata.len()),
            children: Vec::new(),
        });
    }
    nodes.sort_by(|left, right| {
        let left_directory = left.kind == "directory";
        let right_directory = right.kind == "directory";
        right_directory
            .cmp(&left_directory)
            .then_with(|| left.name.to_ascii_lowercase().cmp(&right.name.to_ascii_lowercase()))
            .then_with(|| left.name.cmp(&right.name))
    });
    Ok(nodes)
}

fn visible_relative_path(value: &str) -> Result<PathBuf, String> {
    let path = valid_relative_path(value)?;
    if path.components().any(|component| {
        component
            .as_os_str()
            .to_string_lossy()
            .starts_with('.')
    }) {
        return Err("目录路径无效".into());
    }
    Ok(path)
}

fn checked_book_directory(
    book_root: &Path,
    relative: &Path,
    allow_missing_leaf: bool,
) -> Result<PathBuf, String> {
    let parts = relative.components().collect::<Vec<_>>();
    if parts.is_empty() {
        return Err("不能对作品根目录执行此操作".into());
    }
    let mut path = book_root.to_path_buf();
    for (index, part) in parts.iter().enumerate() {
        path.push(part.as_os_str());
        match std::fs::symlink_metadata(&path) {
            Ok(metadata) if metadata.file_type().is_symlink() => {
                return Err("目录路径不能经过符号链接".into())
            }
            Ok(metadata) if !metadata.is_dir() => return Err("路径不是目录".into()),
            Ok(_) => {}
            Err(error)
                if error.kind() == std::io::ErrorKind::NotFound
                    && allow_missing_leaf
                    && index + 1 == parts.len() => {}
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                return Err("目录不存在".into())
            }
            Err(error) => return Err(error.to_string()),
        }
    }
    Ok(path)
}

fn create_book_directory(book_root: &Path, relative: &Path) -> Result<(), String> {
    let relative = visible_relative_path(&relative.to_string_lossy())?;
    let target = checked_book_directory(book_root, &relative, true)?;
    if target.exists() {
        return Err("目录已存在".into());
    }
    std::fs::create_dir(target).map_err(|error| error.to_string())
}

fn rename_book_directory(book_root: &Path, from: &Path, to: &Path) -> Result<(), String> {
    let from = visible_relative_path(&from.to_string_lossy())?;
    let to = visible_relative_path(&to.to_string_lossy())?;
    if from == to {
        return Ok(());
    }
    if to.starts_with(&from) {
        return Err("不能将目录移动到自身内部".into());
    }
    let source = checked_book_directory(book_root, &from, false)?;
    let target = checked_book_directory(book_root, &to, true)?;
    if target.exists() {
        return Err("目标目录已存在".into());
    }
    if let Some(parent) = to.parent().filter(|parent| !parent.as_os_str().is_empty()) {
        checked_book_directory(book_root, parent, false)?;
    }
    std::fs::rename(source, target).map_err(|error| error.to_string())
}

fn trash_book_directory(
    library_root: &Path,
    book_id: &str,
    book_root: &Path,
    relative: &Path,
) -> Result<String, String> {
    let relative = visible_relative_path(&relative.to_string_lossy())?;
    let source = checked_book_directory(book_root, &relative, false)?;
    move_to_trash(library_root, book_id, &source, &relative)
}

fn move_to_trash(library_root: &Path, book_id: &str, source: &Path, relative: &Path) -> Result<String, String> {
    let trash = book_trash_directory(library_root, book_id);
    std::fs::create_dir_all(&trash).map_err(|error| error.to_string())?;
    let id = Uuid::new_v4().to_string();
    let entry = trash.join(&id);
    std::fs::create_dir(&entry).map_err(|error| error.to_string())?;
    let record = LocalTrashRecord {
        id: id.clone(),
        original_path: relative.to_string_lossy().replace('\\', "/"),
        deleted_at: now_ms(),
    };
    let value = serde_json::to_vec_pretty(&record).map_err(|error| error.to_string())?;
    if let Err(error) = std::fs::write(entry.join("entry.json"), value) {
        let _ = std::fs::remove_dir_all(&entry);
        return Err(error.to_string());
    }
    if let Err(error) = std::fs::rename(source, entry.join("payload")) {
        let _ = std::fs::remove_dir_all(&entry);
        return Err(error.to_string());
    }
    Ok(id)
}

fn book_trash_directory(library_root: &Path, book_id: &str) -> PathBuf {
    library_root
        .join(".aiwriter")
        .join("trash")
        .join(sanitize_key(book_id))
}

fn trash_entry_directory(library_root: &Path, book_id: &str, id: &str) -> PathBuf {
    book_trash_directory(library_root, book_id).join(id)
}

fn list_book_trash(
    library_root: &Path,
    book_id: &str,
) -> Result<Vec<LibraryTrashEntry>, String> {
    let trash = book_trash_directory(library_root, book_id);
    let entries = match std::fs::read_dir(&trash) {
        Ok(entries) => entries,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => return Err(error.to_string()),
    };
    let now = now_ms();
    let mut result = Vec::new();
    for item in entries {
        let item = item.map_err(|error| error.to_string())?;
        if !item.file_type().map_err(|error| error.to_string())?.is_dir() {
            continue;
        }
        let entry = item.path();
        let record_path = entry.join("entry.json");
        let record = match std::fs::read(&record_path)
            .ok()
            .and_then(|value| serde_json::from_slice::<LocalTrashRecord>(&value).ok())
        {
            Some(record) if record.id == item.file_name().to_string_lossy() => record,
            _ => continue,
        };
        if now.saturating_sub(record.deleted_at) >= TRASH_RETENTION_MS {
            let _ = std::fs::remove_dir_all(&entry);
            continue;
        }
        let relative = match visible_relative_path(&record.original_path) {
            Ok(relative)
                if std::fs::symlink_metadata(entry.join("payload"))
                    .map(|metadata| (metadata.is_dir() || metadata.is_file()) && !metadata.file_type().is_symlink())
                    .unwrap_or(false) =>
            {
                relative
            }
            _ => continue,
        };
        result.push(LibraryTrashEntry {
            id: record.id,
            name: relative.to_string_lossy().replace('\\', "/"),
            group: LIBRARY_ROOT_GROUP.to_string(),
            kind: if book_id == "_books" { "book" } else if entry.join("payload").is_file() { "file" } else { "folder" }.into(),
            deleted_at: record.deleted_at,
        });
    }
    result.sort_by(|left, right| right.deleted_at.cmp(&left.deleted_at));
    Ok(result)
}

fn ensure_book_directory_chain(book_root: &Path, relative: &Path) -> Result<PathBuf, String> {
    let relative = visible_relative_path(&relative.to_string_lossy())?;
    let mut current = book_root.to_path_buf();
    for part in relative.components() {
        current.push(part.as_os_str());
        match std::fs::symlink_metadata(&current) {
            Ok(metadata) if metadata.file_type().is_symlink() => {
                return Err("目录路径不能经过符号链接".into())
            }
            Ok(metadata) if !metadata.is_dir() => return Err("路径不是目录".into()),
            Ok(_) => {}
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                std::fs::create_dir(&current).map_err(|error| error.to_string())?;
            }
            Err(error) => return Err(error.to_string()),
        }
    }
    Ok(current)
}

fn restore_book_directory(
    library_root: &Path,
    book_id: &str,
    book_root: &Path,
    id: &str,
) -> Result<(), String> {
    Uuid::parse_str(id).map_err(|_| "回收站条目无效".to_string())?;
    let entry = trash_entry_directory(library_root, book_id, id);
    let record: LocalTrashRecord = serde_json::from_slice(
        &std::fs::read(entry.join("entry.json")).map_err(|error| error.to_string())?,
    )
    .map_err(|error| error.to_string())?;
    if record.id != id {
        return Err("回收站条目无效".into());
    }
    if now_ms().saturating_sub(record.deleted_at) >= TRASH_RETENTION_MS {
        let _ = std::fs::remove_dir_all(&entry);
        return Err("回收站条目已过期".into());
    }
    let relative = visible_relative_path(&record.original_path)?;
    if let Some(parent) = relative.parent().filter(|path| !path.as_os_str().is_empty()) {
        ensure_book_directory_chain(book_root, parent)?;
    }
    let target = book_root.join(&relative);
    match std::fs::symlink_metadata(&target) {
        Ok(_) => return Err("恢复位置已存在".into()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
        Err(error) => return Err(error.to_string()),
    }
    let payload = entry.join("payload");
    if !std::fs::symlink_metadata(&payload)
        .map(|metadata| (metadata.is_dir() || metadata.is_file()) && !metadata.file_type().is_symlink())
        .unwrap_or(false)
    {
        return Err("回收站目录内容不存在".into());
    }
    std::fs::rename(payload, target).map_err(|error| error.to_string())?;
    let _ = std::fs::remove_dir_all(entry);
    Ok(())
}

fn clear_book_trash(library_root: &Path, book_id: &str) -> Result<(), String> {
    match std::fs::remove_dir_all(book_trash_directory(library_root, book_id)) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.to_string()),
    }
}

fn scan_root(root: &Path) -> Result<LibraryScan, String> {
    if !root.is_dir() {
        return Err("小说目录不存在".into());
    }
    let mut manifest = read_manifest(root)?;
    let mut known = HashMap::new();
    for book in &manifest.books {
        known.insert(book.folder.clone(), (book.id.clone(), book.managed));
    }
    let mut books = Vec::new();
    let mut skipped = 0;
    let mut folders = Vec::new();
    for entry in std::fs::read_dir(root).map_err(|error| error.to_string())? {
        let entry = entry.map_err(|error| error.to_string())?;
        let folder = entry.file_name().to_string_lossy().to_string();
        if !entry
            .file_type()
            .map_err(|error| error.to_string())?
            .is_dir()
            || folder == ".aiwriter"
            || folder.starts_with('.')
        {
            continue;
        }
        folders.push(folder);
    }
    folders.sort_by_key(|folder| folder.to_ascii_lowercase());
    let mut next_manifest = Vec::new();
    for folder in folders {
        let book_root = root.join(&folder);
        let mut files = Vec::new();
        collect_text_files(&book_root, &book_root, &mut files)?;
        let (id, was_managed) = known
            .get(&folder)
            .cloned()
            .unwrap_or_else(|| (Uuid::new_v4().to_string(), false));
        // A recognized book may have had its last chapter moved to the trash.
        // Old manifests also assigned IDs to unrelated empty directories.
        let managed = was_managed || !files.is_empty()
            || manifest.last_opened_book_id.as_deref() == Some(id.as_str())
            || session_file(&id, root).is_file()
            || book_trash_directory(root, &id).is_dir();
        next_manifest.push(ManifestBook {
            id: id.clone(),
            folder: folder.clone(),
            managed,
        });
        if !managed {
            skipped += 1;
            continue;
        }
        let word_count = files
            .iter()
            .filter_map(|(path, _, _)| std::fs::read_to_string(book_root.join(path)).ok())
            .map(|text| {
                text.chars()
                    .filter(|character| !character.is_whitespace())
                    .count()
            })
            .sum();
        let chapter_count = files
            .iter()
            .filter(|(path, _, _)| {
                path.starts_with("正文/") || path.starts_with("正文\\") || path.ends_with("正文.md")
            })
            .count();
        let updated_at = files
            .iter()
            .filter_map(|(_, modified, _)| {
                modified.parse::<u64>().ok().map(|value| value / 1_000_000)
            })
            .max()
            .unwrap_or(0);
        books.push(LibraryBook {
            id,
            title: folder.clone(),
            folder,
            word_count,
            chapter_count,
            updated_at,
        });
    }
    manifest.version = 1;
    manifest.books = next_manifest;
    if manifest
        .last_opened_book_id
        .as_ref()
        .is_some_and(|id| !books.iter().any(|book| &book.id == id))
    {
        manifest.last_opened_book_id = None;
    }
    write_manifest(root, &manifest)?;
    Ok(LibraryScan {
        root: root.display().to_string(),
        books,
        skipped,
        last_opened_book_id: manifest.last_opened_book_id,
    })
}

fn scan_book_files(root: &Path, book_id: &str) -> Result<Vec<LibraryFile>, String> {
    let manifest = read_manifest(root)?;
    let (_, book_root) = book_from_manifest(root, &manifest, book_id)?;
    let mut paths = Vec::new();
    collect_text_files(&book_root, &book_root, &mut paths)?;
    Ok(paths
        .into_iter()
        .map(|(path, modified_at, size)| LibraryFile {
            path,
            modified_at,
            size,
        })
        .collect())
}

fn safe_book_file(book_root: &Path, relative: &Path) -> Result<PathBuf, String> {
    let parts = relative.components().collect::<Vec<_>>();
    let mut path = book_root.to_path_buf();
    let canonical_root = std::fs::canonicalize(book_root).ok();
    for (index, part) in parts.iter().enumerate() {
        path.push(part.as_os_str());
        match std::fs::symlink_metadata(&path) {
            Ok(metadata) => {
                let kind = metadata.file_type();
                if is_reparse_point(&metadata) {
                    return Err("SYMLINK_ESCAPE_BLOCKED: 小说文件路径不能经过符号链接或目录联接".into());
                }
                if index + 1 < parts.len() && !kind.is_dir() {
                    return Err("文件路径无效".into());
                }
                if index + 1 == parts.len() && !kind.is_file() && kind.is_dir() {
                    return Err("文件路径指向目录".into());
                }
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => return Err(error.to_string()),
        }
    }
    if let Some(root_canon) = canonical_root {
        let mut ancestor = path.as_path();
        while !ancestor.exists() {
            match ancestor.parent() {
                Some(parent) => ancestor = parent,
                None => break,
            }
        }
        if let Ok(canon_ancestor) = std::fs::canonicalize(ancestor) {
            if !canon_ancestor.starts_with(&root_canon) {
                return Err("PATH_OUTSIDE_PROJECT: 路径超出当前作品目录边界".into());
            }
        }
    }
    let extension = path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if extension != "md" && extension != "txt" {
        return Err("仅支持 Markdown 和 TXT 文件".into());
    }
    Ok(path)
}

fn write_checked_file(
    book_root: &Path,
    relative: &Path,
    content: &str,
    expected_modified_at: &str,
) -> Result<LocalFileRevision, String> {
    if content.len() > MAX_LOCAL_WRITE_BYTES {
        return Err("FILE_TOO_LARGE: 单次写入内容超过 2 MB 上限".into());
    }
    let file = safe_book_file(book_root, relative)?;
    if file.exists() {
        let current = file_modified(&file);
        if expected_modified_at.is_empty() || current != expected_modified_at {
            return Err("文件已被外部修改；当前编辑内容仍保留，请重新载入后再保存".into());
        }
    } else if !expected_modified_at.is_empty() {
        return Err("文件已被外部删除；当前编辑内容仍保留".into());
    }
    if let Some(parent) = file.parent() {
        std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    atomic_write(&file, content.as_bytes())?;
    let metadata = metadata_or_missing(&file)?;
    Ok(LocalFileRevision {
        content: content.to_string(),
        modified_at: file_modified(&file),
        size: metadata.len(),
    })
}

fn copy_dir_recursive_append(src: &Path, dst: &Path) -> Result<(), String> {
    std::fs::create_dir_all(dst).map_err(|error| error.to_string())?;
    for entry in std::fs::read_dir(src).map_err(|error| error.to_string())? {
        let entry = entry.map_err(|error| error.to_string())?;
        let file_type = entry.file_type().map_err(|error| error.to_string())?;
        let src_path = entry.path();
        let dst_path = dst.join(entry.file_name());
        if file_type.is_dir() {
            copy_dir_recursive_append(&src_path, &dst_path)?;
        } else if file_type.is_file() && !dst_path.exists() {
            std::fs::copy(&src_path, &dst_path).map_err(|error| error.to_string())?;
        }
    }
    Ok(())
}

fn unique_append_dir(root: &Path, base_name: &str) -> PathBuf {
    let candidate = root.join(base_name);
    if !candidate.exists() {
        return candidate;
    }
    let mut index = 2u32;
    loop {
        let next = root.join(format!("{} ({})", base_name, index));
        if !next.exists() {
            return next;
        }
        index += 1;
    }
}

#[tauri::command]
pub fn open_library_directory() -> Result<Option<LibraryScan>, String> {
    let selected = rfd::FileDialog::new()
        .set_title("加载小说")
        .pick_folder();
    let Some(source_root) = selected else {
        return Ok(None);
    };
    let source_scan = scan_root(&source_root)?;
    if source_scan.books.is_empty() {
        return Err(format!(
            "没有发现包含 .md 或 .txt 文件的小说目录；已跳过 {} 个空目录",
            source_scan.skipped
        ));
    }
    let storage_root = configured_library_root()?.unwrap_or_else(|| data_dir().join("books"));
    std::fs::create_dir_all(&storage_root).map_err(|error| error.to_string())?;

    let same_dir = std::fs::canonicalize(&source_root).ok()
        == std::fs::canonicalize(&storage_root).ok();
    if !same_dir {
        for book in &source_scan.books {
            let src_book_dir = source_root.join(&book.folder);
            if !src_book_dir.is_dir() {
                continue;
            }
            let target_book_dir = unique_append_dir(&storage_root, &book.folder);
            copy_dir_recursive_append(&src_book_dir, &target_book_dir)?;
        }
    }

    set_library_root(&storage_root)?;
    let final_scan = scan_root(&storage_root)?;
    Ok(Some(final_scan))
}

#[tauri::command]
pub fn local_library_current() -> Result<Option<LibraryScan>, String> {
    configured_library_root()?.map_or(Ok(None), |root| scan_root(&root).map(Some))
}

#[tauri::command]
pub fn local_library_scan() -> Result<Option<LibraryScan>, String> {
    local_library_current()
}

#[tauri::command]
pub fn local_library_snapshot(book_id: String) -> Result<Vec<LibraryFile>, String> {
    let root = configured_library_root()?.ok_or_else(|| "尚未选择小说目录".to_string())?;
    scan_book_files(&root, &book_id)
}

#[tauri::command]
pub fn local_library_tree(book_id: String) -> Result<Vec<LibraryTreeNode>, String> {
    let root = configured_library_root()?.ok_or_else(|| "尚未选择小说目录".to_string())?;
    let manifest = read_manifest(&root)?;
    let (_, book_root) = book_from_manifest(&root, &manifest, &book_id)?;
    collect_library_tree(&book_root, &book_root)
}

#[tauri::command]
pub fn local_library_create_folder(book_id: String, path: String) -> Result<(), String> {
    let root = configured_library_root()?.ok_or_else(|| "尚未选择小说目录".to_string())?;
    let manifest = read_manifest(&root)?;
    let (_, book_root) = book_from_manifest(&root, &manifest, &book_id)?;
    create_book_directory(&book_root, Path::new(&path))
}

#[tauri::command]
pub fn local_library_rename_folder(
    book_id: String,
    from: String,
    to: String,
) -> Result<(), String> {
    let root = configured_library_root()?.ok_or_else(|| "尚未选择小说目录".to_string())?;
    let manifest = read_manifest(&root)?;
    let (_, book_root) = book_from_manifest(&root, &manifest, &book_id)?;
    rename_book_directory(&book_root, Path::new(&from), Path::new(&to))
}

#[tauri::command]
pub fn local_library_delete_folder(book_id: String, path: String) -> Result<String, String> {
    let root = configured_library_root()?.ok_or_else(|| "尚未选择小说目录".to_string())?;
    let manifest = read_manifest(&root)?;
    let (_, book_root) = book_from_manifest(&root, &manifest, &book_id)?;
    trash_book_directory(&root, &book_id, &book_root, Path::new(&path))
}

#[tauri::command]
pub fn local_library_list_trash(book_id: String) -> Result<Vec<LibraryTrashEntry>, String> {
    let root = configured_library_root()?.ok_or_else(|| "尚未选择小说目录".to_string())?;
    if book_id == "_books" { return list_book_trash(&root, "_books"); }
    let manifest = read_manifest(&root)?;
    book_from_manifest(&root, &manifest, &book_id)?;
    list_book_trash(&root, &book_id)
}

#[tauri::command]
pub fn local_library_restore_trash(book_id: String, id: String) -> Result<(), String> {
    let root = configured_library_root()?.ok_or_else(|| "尚未选择小说目录".to_string())?;
    if book_id == "_books" {
        Uuid::parse_str(&id).map_err(|e| e.to_string())?;
        let entry = trash_entry_directory(&root, "_books", &id);
        let metadata: LocalTrashRecord = serde_json::from_slice(&std::fs::read(entry.join("entry.json")).map_err(|e|e.to_string())?).map_err(|e|e.to_string())?;
        let original = std::fs::read_to_string(entry.join("book-id")).map_err(|e|e.to_string())?;
        let mut manifest = read_manifest(&root)?;
        if manifest.books.iter().any(|b| b.id == original || b.folder == metadata.original_path) {
            return Err("同名作品已存在，请先改名".into());
        }
        restore_book_directory(&root, "_books", &root, &id)?;
        manifest.books.push(ManifestBook { id: original, folder: metadata.original_path, managed: true });
        return write_manifest(&root, &manifest);
    }
    let manifest = read_manifest(&root)?;
    let (_, book_root) = book_from_manifest(&root, &manifest, &book_id)?;
    restore_book_directory(&root, &book_id, &book_root, &id)
}

#[tauri::command]
pub fn local_library_clear_trash(book_id: String) -> Result<(), String> {
    let root = configured_library_root()?.ok_or_else(|| "尚未选择小说目录".to_string())?;
    if book_id == "_books" { return clear_book_trash(&root, "_books"); }
    let manifest = read_manifest(&root)?;
    book_from_manifest(&root, &manifest, &book_id)?;
    clear_book_trash(&root, &book_id)
}

#[tauri::command]
pub fn local_library_set_last_opened(book_id: String) -> Result<(), String> {
    let root = configured_library_root()?.ok_or_else(|| "尚未选择小说目录".to_string())?;
    let mut manifest = read_manifest(&root)?;
    if !manifest.books.iter().any(|book| book.id == book_id) {
        return Err("作品不存在".into());
    }
    if manifest.last_opened_book_id.as_ref() == Some(&book_id) { return Ok(()); }
    manifest.last_opened_book_id = Some(book_id);
    write_manifest(&root, &manifest)
}

#[tauri::command]
pub fn local_library_read(book_id: String, path: String) -> Result<LocalFileRevision, String> {
    let root = configured_library_root()?.ok_or_else(|| "尚未选择小说目录".to_string())?;
    let manifest = read_manifest(&root)?;
    let (_, book_root) = book_from_manifest(&root, &manifest, &book_id)?;
    let relative = valid_relative_path(&path)?;
    let file = safe_book_file(&book_root, &relative)?;
    let metadata = metadata_or_missing(&file)?;
    if !metadata.is_file() {
        return Err("文件不存在".into());
    }
    Ok(LocalFileRevision {
        content: std::fs::read_to_string(&file).map_err(file_io_error)?,
        modified_at: file_modified(&file),
        size: metadata.len(),
    })
}

#[tauri::command]
pub fn local_library_write(
    book_id: String,
    path: String,
    content: String,
    expected_modified_at: String,
) -> Result<LocalFileRevision, String> {
    ensure_book_writable(&book_id)?;
    let root = configured_library_root()?.ok_or_else(|| "尚未选择小说目录".to_string())?;
    let manifest = read_manifest(&root)?;
    let (_, book_root) = book_from_manifest(&root, &manifest, &book_id)?;
    let relative = valid_relative_path(&path)?;
    write_checked_file(&book_root, &relative, &content, &expected_modified_at)
}

#[tauri::command]
pub fn local_library_rename_book(book_id: String, title: String) -> Result<LibraryBook, String> {
    let root = configured_library_root()?.ok_or_else(|| "尚未选择小说目录".to_string())?;
    let mut manifest = read_manifest(&root)?;
    let (mut book, old_path) = book_from_manifest(&root, &manifest, &book_id)?;
    let clean = title
        .trim()
        .chars()
        .map(|character| {
            if "\\/:*?\"<>|".contains(character) {
                '_'
            } else {
                character
            }
        })
        .collect::<String>()
        .trim()
        .to_string();
    validate_book_folder(&clean)?;
    if clean == book.folder {
        return scan_root(&root)?
            .books
            .into_iter()
            .find(|item| item.id == book_id)
            .ok_or_else(|| "作品不存在".into());
    }
    let new_path = root.join(&clean);
    if new_path.exists() {
        return Err("同名作品目录已存在".into());
    }
    std::fs::rename(&old_path, &new_path).map_err(|error| error.to_string())?;
    book.folder = clean;
    if let Some(item) = manifest.books.iter_mut().find(|item| item.id == book_id) {
        item.folder = book.folder.clone();
    }
    write_manifest(&root, &manifest)?;
    scan_root(&root)?
        .books
        .into_iter()
        .find(|item| item.id == book_id)
        .ok_or_else(|| "重命名后未能扫描到作品".into())
}

#[tauri::command]
pub fn local_library_create_book(title: String) -> Result<LibraryBook, String> {
    let root = match configured_library_root()? {
        Some(root) => root,
        None => rfd::FileDialog::new()
            .set_title("选择小说目录")
            .pick_folder()
            .ok_or_else(|| "未选择小说目录".to_string())?,
    };
    set_library_root(&root)?;
    let clean = title
        .trim()
        .chars()
        .map(|character| {
            if "\\/:*?\"<>|".contains(character) {
                '_'
            } else {
                character
            }
        })
        .collect::<String>()
        .trim()
        .to_string();
    let folder = if clean.is_empty() {
        "未命名新书".to_string()
    } else {
        clean
    };
    validate_book_folder(&folder)?;
    let mut candidate = folder.clone();
    let mut suffix = 2;
    while root.join(&candidate).exists() {
        candidate = format!("{} ({})", folder, suffix);
        suffix += 1;
    }
    let book_root = root.join(&candidate);
    std::fs::create_dir_all(&book_root).map_err(|error| error.to_string())?;
    std::fs::write(book_root.join("正文.md"), "").map_err(|error| error.to_string())?;
    let scan = scan_root(&root)?;
    scan.books
        .into_iter()
        .find(|book| book.folder == candidate)
        .ok_or_else(|| "新作品创建后未能扫描到".into())
}

fn validate_book_folder(folder: &str) -> Result<(), String> {
    if folder.is_empty() {
        return Err("作品名称不能为空".into());
    }
    if folder.starts_with('.') {
        return Err("作品名称不能使用保留目录名".into());
    }
    Ok(())
}

#[tauri::command]
pub fn local_library_delete_book(book_id: String) -> Result<(), String> {
    let root = configured_library_root()?.ok_or_else(|| "尚未选择小说目录".to_string())?;
    let manifest = read_manifest(&root)?;
    let (_, book_root) = book_from_manifest(&root, &manifest, &book_id)?;
    let relative = book_root.strip_prefix(&root).map_err(|e|e.to_string())?;
    let entry = move_to_trash(&root, "_books", &book_root, relative)?;
    let identity = trash_entry_directory(&root,"_books",&entry).join("book-id");
    if let Err(err) = atomic_write(&identity,book_id.as_bytes()) {
        restore_book_directory(&root,"_books",&root,&entry)?;
        return Err(err);
    }
    scan_root(&root).map(|_| ())
}

#[tauri::command]
pub fn local_library_create_file(
    book_id: String,
    path: String,
) -> Result<LocalFileRevision, String> {
    local_library_write(book_id, path, String::new(), String::new())
}

#[tauri::command]
pub fn local_library_delete_file(
    book_id: String,
    path: String,
    expected_modified_at: String,
) -> Result<(), String> {
    ensure_book_writable(&book_id)?;
    let root = configured_library_root()?.ok_or_else(|| "尚未选择小说目录".to_string())?;
    let manifest = read_manifest(&root)?;
    let (_, book_root) = book_from_manifest(&root, &manifest, &book_id)?;
    let file = safe_book_file(&book_root, &valid_relative_path(&path)?)?;
    if file.exists() && file_modified(&file) != expected_modified_at {
        return Err("文件已被外部修改；未删除文件".into());
    }
    if file.exists() {
        move_to_trash(&root, &book_id, &file, &valid_relative_path(&path)?)?;
    }
    Ok(())
}

#[tauri::command]
pub fn local_library_rename_file(
    book_id: String,
    from: String,
    to: String,
    expected_modified_at: String,
) -> Result<(), String> {
    ensure_book_writable(&book_id)?;
    let root = configured_library_root()?.ok_or_else(|| "尚未选择小说目录".to_string())?;
    let manifest = read_manifest(&root)?;
    let (_, book_root) = book_from_manifest(&root, &manifest, &book_id)?;
    let source = safe_book_file(&book_root, &valid_relative_path(&from)?)?;
    let target = safe_book_file(&book_root, &valid_relative_path(&to)?)?;
    if !source.is_file() {
        return Err("文件不存在".into());
    }
    if file_modified(&source) != expected_modified_at {
        return Err("文件已被外部修改；未重命名文件".into());
    }
    if target.exists() {
        return Err("目标文件已存在".into());
    }
    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    std::fs::rename(source, target).map_err(|error| error.to_string())
}

fn session_file(book_id: &str, root: &Path) -> PathBuf {
    root.join(".aiwriter")
        .join("sessions")
        .join(format!("{}.json", sanitize_key(book_id)))
}
fn read_sessions(root: &Path, book_id: &str) -> Result<Vec<LocalSession>, String> {
    match std::fs::read_to_string(session_file(book_id, root)) {
        Ok(value) => serde_json::from_str(&value).map_err(|error| error.to_string()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(Vec::new()),
        Err(error) => Err(error.to_string()),
    }
}
fn write_sessions(root: &Path, book_id: &str, sessions: &[LocalSession]) -> Result<(), String> {
    let file = session_file(book_id, root);
    let value = serde_json::to_string_pretty(sessions).map_err(|error| error.to_string())?;
    atomic_write(&file, value.as_bytes())
}

#[tauri::command]
pub fn local_session_list(book_id: String) -> Result<Vec<serde_json::Value>, String> {
    let root = configured_library_root()?.ok_or_else(|| "尚未选择小说目录".to_string())?;
    let mut sessions = read_sessions(&root, &book_id)?;
    let mut changed = false;
    for session in &mut sessions {
        changed |= normalize_session_messages(session);
        if session.mode.is_none() {
            session.mode = Some(infer_session_mode(session));
            changed = true;
        }
    }
    if changed {
        write_sessions(&root, &book_id, &sessions)?;
    }
    Ok(sessions.into_iter().map(|session| serde_json::json!({"id": session.id, "bookId": session.book_id, "title": session.title, "mode": session.mode.unwrap_or_else(|| "CHAT".into()), "preview": session.messages.last().map(|message| message.content.chars().take(120).collect::<String>()).unwrap_or_default(), "msgCount": session.messages.len(), "updatedAt": session.updated_at})).collect())
}

#[tauri::command]
pub fn local_session_create(book_id: String, title: String) -> Result<serde_json::Value, String> {
    let root = configured_library_root()?.ok_or_else(|| "尚未选择小说目录".to_string())?;
    let mut sessions = read_sessions(&root, &book_id)?;
    let now = now_ms();
    let session = LocalSession {
        id: Uuid::new_v4().to_string(),
        book_id: book_id.clone(),
        title: if title.trim().is_empty() {
            "新对话".into()
        } else {
            title
        },
        created_at: now,
        updated_at: now,
        mode: Some("CHAT".into()),
        messages: Vec::new(),
    };
    let result = serde_json::json!({"id": session.id, "bookId": book_id, "title": session.title, "mode": "CHAT", "preview": "", "msgCount": 0, "updatedAt": now});
    sessions.insert(0, session);
    write_sessions(&root, &book_id, &sessions)?;
    Ok(result)
}

#[tauri::command]
pub fn local_session_set_mode(session_id: String, mode: String) -> Result<String, String> {
    let normalized = mode.trim().to_ascii_uppercase();
    if normalized != "CHAT" && normalized != "AGENT" { return Err("模式必须是 CHAT 或 AGENT".into()); }
    let (root, book_id) = locate_session(&session_id)?;
    let mut sessions = read_sessions(&root, &book_id)?;
    let session = sessions.iter_mut().find(|session| session.id == session_id).ok_or_else(|| "会话不存在".to_string())?;
    session.mode = Some(normalized.clone());
    session.updated_at = now_ms();
    write_sessions(&root, &book_id, &sessions)?;
    Ok(normalized)
}

fn infer_session_mode(session: &LocalSession) -> String {
    if session.messages.iter().any(|message| message.role.eq_ignore_ascii_case("TOOL") || message.content.contains("Skill") || message.content.contains("工具调用")) { "AGENT".into() } else { "CHAT".into() }
}

#[tauri::command]
pub fn local_session_rename(session_id: String, title: String) -> Result<(), String> {
    let (root, book_id) = locate_session(&session_id)?;
    let mut sessions = read_sessions(&root, &book_id)?;
    let session = sessions
        .iter_mut()
        .find(|session| session.id == session_id)
        .ok_or_else(|| "会话不存在".to_string())?;
    session.title = title;
    session.updated_at = now_ms();
    write_sessions(&root, &book_id, &sessions)
}

#[tauri::command]
pub fn local_session_delete(session_id: String) -> Result<(), String> {
    let (root, book_id) = locate_session(&session_id)?;
    let mut sessions = read_sessions(&root, &book_id)?;
    sessions.retain(|session| session.id != session_id);
    write_sessions(&root, &book_id, &sessions)
}

#[tauri::command]
pub fn local_session_messages(session_id: String) -> Result<Vec<serde_json::Value>, String> {
    let (root, book_id) = locate_session(&session_id)?;
    let mut sessions = read_sessions(&root, &book_id)?;
    let session = sessions
        .iter_mut()
        .find(|session| session.id == session_id)
        .ok_or_else(|| "会话不存在".to_string())?;
    let changed = normalize_session_messages(session);
    let messages = session.messages.iter().map(|message| serde_json::json!({"id": message.id, "sessionId": message.session_id, "role": message.role, "content": message.content, "createdAt": message.created_at})).collect();
    if changed {
        write_sessions(&root, &book_id, &sessions)?;
    }
    Ok(messages)
}

#[tauri::command]
pub fn local_session_append(
    session_id: String,
    role: String,
    content: String,
    message_id: Option<String>,
) -> Result<(), String> {
    let (root, book_id) = locate_session(&session_id)?;
    let mut sessions = read_sessions(&root, &book_id)?;
    let session = sessions
        .iter_mut()
        .find(|session| session.id == session_id)
        .ok_or_else(|| "会话不存在".to_string())?;
    let now = now_ms();
    let message = LocalMessage {
        id: message_id
            .filter(|id| !id.trim().is_empty())
            .unwrap_or_else(|| Uuid::new_v4().to_string()),
        session_id,
        role,
        content,
        created_at: now,
    };
    upsert_session_message(session, message);
    session.updated_at = now;
    write_sessions(&root, &book_id, &sessions)
}

fn upsert_session_message(session: &mut LocalSession, mut message: LocalMessage) {
    // Streaming chat persists cumulative snapshots under one stable message ID.
    // Replace that snapshot in place instead of appending another React message.
    let message_id = message.id.clone();
    if let Some(existing) = session
        .messages
        .iter_mut()
        .find(|item| item.id == message_id)
    {
        message.created_at = existing.created_at;
        *existing = message;

        let mut retained = false;
        session.messages.retain(|item| {
            if item.id != message_id {
                true
            } else if retained {
                false
            } else {
                retained = true;
                true
            }
        });
    } else {
        session.messages.push(message);
    }
}

fn normalize_session_messages(session: &mut LocalSession) -> bool {
    let original_len = session.messages.len();
    let messages = std::mem::take(&mut session.messages);
    for message in messages {
        upsert_session_message(session, message);
    }
    session.messages.len() != original_len
}

#[tauri::command]
pub fn local_session_delete_messages(
    session_id: String,
    message_ids: Vec<String>,
) -> Result<usize, String> {
    let (root, book_id) = locate_session(&session_id)?;
    let mut sessions = read_sessions(&root, &book_id)?;
    let session = sessions
        .iter_mut()
        .find(|session| session.id == session_id)
        .ok_or_else(|| "会话不存在".to_string())?;
    let removed = remove_session_messages(session, &message_ids);
    if removed > 0 {
        session.updated_at = now_ms();
        write_sessions(&root, &book_id, &sessions)?;
    }
    Ok(removed)
}

fn remove_session_messages(session: &mut LocalSession, message_ids: &[String]) -> usize {
    let before = session.messages.len();
    session
        .messages
        .retain(|message| !message_ids.iter().any(|id| id == &message.id));
    before - session.messages.len()
}

fn locate_session(session_id: &str) -> Result<(PathBuf, String), String> {
    let root = configured_library_root()?.ok_or_else(|| "尚未选择小说目录".to_string())?;
    let sessions_dir = root.join(".aiwriter").join("sessions");
    let entries = match std::fs::read_dir(sessions_dir) {
        Ok(entries) => entries,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            return Err("会话不存在".into())
        }
        Err(error) => return Err(error.to_string()),
    };
    for entry in entries {
        let entry = entry.map_err(|error| error.to_string())?;
        if !entry
            .file_type()
            .map_err(|error| error.to_string())?
            .is_file()
        {
            continue;
        }
        let Ok(value) = std::fs::read_to_string(entry.path()) else {
            continue;
        };
        let Ok(sessions) = serde_json::from_str::<Vec<LocalSession>>(&value) else {
            continue;
        };
        if let Some(session) = sessions.iter().find(|session| session.id == session_id) {
            return Ok((root, session.book_id.clone()));
        }
    }
    Err("会话不存在".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_root() -> PathBuf {
        let path = std::env::temp_dir().join(format!("aiwriter-library-test-{}", Uuid::new_v4()));
        std::fs::create_dir_all(&path).unwrap();
        path
    }

    #[test]
    fn file_trash_preserves_contents_and_never_overwrites_on_restore() {
        let library = temp_root();
        let book = library.join("book");
        std::fs::create_dir(&book).unwrap();
        let file = book.join("chapter.md");
        atomic_write(&file, b"draft").unwrap();
        atomic_write(&file, b"edited").unwrap();
        let id = move_to_trash(&library, "book", &file, Path::new("chapter.md")).unwrap();
        assert_eq!(list_book_trash(&library,"book").unwrap()[0].kind,"file");
        atomic_write(&file, b"new").unwrap();
        assert!(restore_book_directory(&library,"book",&book,&id).is_err());
        assert_eq!(std::fs::read(&file).unwrap(),b"new");
        std::fs::rename(&file,book.join("new.md")).unwrap();
        restore_book_directory(&library,"book",&book,&id).unwrap();
        assert_eq!(std::fs::read(&file).unwrap(),b"edited");
        std::fs::remove_dir_all(library).unwrap();
    }

    #[test]
    fn relative_paths_reject_traversal_and_accept_nested_files() {
        assert!(valid_relative_path("../outside.md").is_err());
        assert_eq!(
            valid_relative_path("正文\\第一章.md").unwrap(),
            PathBuf::from("正文/第一章.md")
        );
    }

    #[test]
    fn missing_file_io_maps_to_a_readable_not_found_error() {
        let error = std::io::Error::new(std::io::ErrorKind::NotFound, "os error 3");
        assert_eq!(file_io_error(error), "文件不存在");
    }

    #[test]
    fn manifest_book_folder_must_be_a_visible_direct_child() {
        let root = temp_root();
        std::fs::create_dir(root.join("小说甲")).unwrap();
        let manifest = LibraryManifest {
            books: vec![ManifestBook {
                id: "book".into(),
                folder: "小说甲".into(),
                managed: true,
            }],
            ..Default::default()
        };
        assert!(book_from_manifest(&root, &manifest, "book").is_ok());

        let nested = LibraryManifest {
            books: vec![ManifestBook {
                id: "book".into(),
                folder: "小说甲/章节".into(),
                managed: true,
            }],
            ..Default::default()
        };
        assert!(book_from_manifest(&root, &nested, "book").is_err());

        let hidden = LibraryManifest {
            books: vec![ManifestBook {
                id: "book".into(),
                folder: ".aiwriter".into(),
                managed: true,
            }],
            ..Default::default()
        };
        assert!(book_from_manifest(&root, &hidden, "book").is_err());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn scan_keeps_ids_for_empty_work_folders_and_reports_them() {
        let root = temp_root();
        std::fs::create_dir_all(root.join("小说甲")).unwrap();
        std::fs::write(root.join("小说甲").join("正文.md"), "第一章").unwrap();
        std::fs::create_dir_all(root.join("小说乙")).unwrap();

        let first = scan_root(&root).unwrap();
        let id = first
            .books
            .iter()
            .find(|book| book.folder == "小说甲")
            .unwrap()
            .id
            .clone();
        assert_eq!(first.skipped, 1);

        std::fs::remove_file(root.join("小说甲").join("正文.md")).unwrap();
        let after_delete = scan_root(&root).unwrap();
        assert_eq!(after_delete.skipped, 1);
        assert_eq!(after_delete.books.len(), 1);
        assert_eq!(after_delete.books[0].id, id);
        assert_eq!(after_delete.books[0].chapter_count, 0);

        std::fs::write(root.join("小说乙").join("notes.txt"), "资料").unwrap();
        let second = scan_root(&root).unwrap();
        assert_eq!(
            second
                .books
                .iter()
                .find(|book| book.folder == "小说甲")
                .unwrap()
                .id,
            id
        );
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn checked_write_preserves_external_content_on_timestamp_conflict() {
        let root = temp_root();
        let path = PathBuf::from("正文.md");
        let initial = write_checked_file(&root, &path, "original", "").unwrap();
        std::fs::write(root.join(&path), "external edit").unwrap();

        assert!(write_checked_file(&root, &path, "editor buffer", &initial.modified_at).is_err());
        assert_eq!(
            std::fs::read_to_string(root.join(&path)).unwrap(),
            "external edit"
        );
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn missing_session_directory_is_an_empty_session_list() {
        let root = temp_root();
        assert!(read_sessions(&root, "book").unwrap().is_empty());
        assert!(!root.join(".aiwriter").join("sessions").exists());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn session_message_removal_keeps_every_unselected_message() {
        let mut session = LocalSession {
            id: "session".into(),
            book_id: "book".into(),
            title: "会话".into(),
            created_at: 1,
            updated_at: 1,
            mode: Some("AGENT".into()),
            messages: ["user-1", "assistant-1", "user-2"]
                .into_iter()
                .map(|id| LocalMessage {
                    id: id.into(),
                    session_id: "session".into(),
                    role: "USER".into(),
                    content: id.into(),
                    created_at: 1,
                })
                .collect(),
        };

        assert_eq!(
            remove_session_messages(&mut session, &["user-1".into(), "assistant-1".into()]),
            2
        );
        assert_eq!(
            session
                .messages
                .iter()
                .map(|message| message.id.as_str())
                .collect::<Vec<_>>(),
            ["user-2"]
        );
        assert_eq!(
            remove_session_messages(&mut session, &["missing".into()]),
            0
        );
    }

    #[test]
    fn session_message_upsert_replaces_stream_snapshots_and_collapses_duplicates() {
        let mut session = LocalSession {
            id: "session".into(),
            book_id: "book".into(),
            title: "会话".into(),
            created_at: 1,
            updated_at: 1,
            mode: Some("CHAT".into()),
            messages: vec![
                LocalMessage {
                    id: "user-1".into(),
                    session_id: "session".into(),
                    role: "USER".into(),
                    content: "问题".into(),
                    created_at: 1,
                },
                LocalMessage {
                    id: "assistant-1".into(),
                    session_id: "session".into(),
                    role: "ASSISTANT".into(),
                    content: "第一段".into(),
                    created_at: 2,
                },
                LocalMessage {
                    id: "assistant-1".into(),
                    session_id: "session".into(),
                    role: "ASSISTANT".into(),
                    content: "第一段第二段".into(),
                    created_at: 3,
                },
            ],
        };

        assert!(normalize_session_messages(&mut session));
        assert_eq!(session.messages.len(), 2);
        assert_eq!(session.messages[1].content, "第一段第二段");

        upsert_session_message(
            &mut session,
            LocalMessage {
                id: "assistant-1".into(),
                session_id: "session".into(),
                role: "ASSISTANT".into(),
                content: "完整回答".into(),
                created_at: 4,
            },
        );

        assert_eq!(session.messages.len(), 2);
        assert_eq!(session.messages[1].id, "assistant-1");
        assert_eq!(session.messages[1].content, "完整回答");
        assert_eq!(session.messages[1].created_at, 2);
    }

    #[test]
    fn library_tree_keeps_empty_nested_directories_and_only_lists_text_files() {
        let root = temp_root();
        std::fs::create_dir_all(root.join("正文")).unwrap();
        std::fs::create_dir_all(root.join("空目录").join("更深一层")).unwrap();
        std::fs::create_dir_all(root.join(".private")).unwrap();
        std::fs::write(root.join("正文").join("第一章.md"), "正文").unwrap();
        std::fs::write(root.join("正文").join("cover.png"), "image").unwrap();
        std::fs::write(root.join(".private").join("hidden.md"), "hidden").unwrap();

        let tree = collect_library_tree(&root, &root).unwrap();
        assert_eq!(tree.iter().map(|node| node.name.as_str()).collect::<Vec<_>>(), ["正文", "空目录"]);
        let body = &tree[0];
        assert_eq!(body.kind, "directory");
        assert_eq!(body.path, "正文");
        assert_eq!(body.children.len(), 1);
        assert_eq!(body.children[0].kind, "file");
        assert_eq!(body.children[0].name, "第一章.md");
        assert_eq!(body.children[0].path, "正文/第一章.md");
        assert_eq!(tree[1].children[0].path, "空目录/更深一层");
        assert!(tree[1].children[0].children.is_empty());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn directory_mutations_create_and_rename_nested_paths_without_overwriting() {
        let root = temp_root();
        std::fs::create_dir_all(root.join("设定")).unwrap();
        std::fs::create_dir_all(root.join("正文")).unwrap();

        create_book_directory(&root, Path::new("设定/人物")).unwrap();
        assert!(root.join("设定").join("人物").is_dir());
        assert!(create_book_directory(&root, Path::new("设定/人物")).is_err());
        assert!(create_book_directory(&root, Path::new("缺失/子目录")).is_err());
        assert!(create_book_directory(&root, Path::new("../越界")).is_err());

        rename_book_directory(&root, Path::new("设定/人物"), Path::new("设定/角色")).unwrap();
        assert!(!root.join("设定").join("人物").exists());
        assert!(root.join("设定").join("角色").is_dir());
        assert!(rename_book_directory(&root, Path::new("设定"), Path::new("正文")).is_err());
        assert!(rename_book_directory(
            &root,
            Path::new("设定"),
            Path::new("设定/角色/子目录")
        )
        .is_err());
        assert!(rename_book_directory(&root, Path::new("设定"), Path::new("")).is_err());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn directory_delete_retains_the_entire_directory_under_library_trash() {
        let library = temp_root();
        let book = library.join("小说甲");
        std::fs::create_dir_all(book.join("设定").join("人物")).unwrap();
        std::fs::write(book.join("设定").join("人物").join("主角.md"), "人物设定").unwrap();

        let id = trash_book_directory(&library, "book-id", &book, Path::new("设定")).unwrap();
        assert!(!book.join("设定").exists());
        let listed = list_book_trash(&library, "book-id").unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].id, id);
        assert_eq!(listed[0].kind, "folder");
        assert_eq!(listed[0].name, "设定");
        let retained = trash_entry_directory(&library, "book-id", &id).join("payload");
        assert_eq!(
            std::fs::read_to_string(retained.join("人物").join("主角.md")).unwrap(),
            "人物设定"
        );
        restore_book_directory(&library, "book-id", &book, &id).unwrap();
        assert_eq!(
            std::fs::read_to_string(book.join("设定").join("人物").join("主角.md")).unwrap(),
            "人物设定"
        );
        assert!(list_book_trash(&library, "book-id").unwrap().is_empty());
        std::fs::remove_dir_all(library).unwrap();
    }

    #[test]
    fn directory_trash_expires_after_thirty_days_and_can_be_cleared() {
        let library = temp_root();
        let book = library.join("小说甲");
        std::fs::create_dir_all(book.join("旧目录")).unwrap();
        std::fs::create_dir_all(book.join("新目录")).unwrap();
        let expired_id = trash_book_directory(&library, "book-id", &book, Path::new("旧目录")).unwrap();
        let live_id = trash_book_directory(&library, "book-id", &book, Path::new("新目录")).unwrap();
        let expired_record = trash_entry_directory(&library, "book-id", &expired_id).join("entry.json");
        let mut record: LocalTrashRecord = serde_json::from_slice(&std::fs::read(&expired_record).unwrap()).unwrap();
        record.deleted_at = now_ms().saturating_sub(TRASH_RETENTION_MS + 1);
        std::fs::write(expired_record, serde_json::to_vec(&record).unwrap()).unwrap();

        let listed = list_book_trash(&library, "book-id").unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].id, live_id);
        assert!(!trash_entry_directory(&library, "book-id", &expired_id).exists());
        clear_book_trash(&library, "book-id").unwrap();
        assert!(list_book_trash(&library, "book-id").unwrap().is_empty());
        std::fs::remove_dir_all(library).unwrap();
    }

    #[test]
    fn folder_restore_conflict_keeps_the_trash_entry() {
        let library = temp_root();
        let book = library.join("小说甲");
        std::fs::create_dir_all(book.join("设定")).unwrap();
        let id = trash_book_directory(&library, "book-id", &book, Path::new("设定")).unwrap();
        std::fs::create_dir(book.join("设定")).unwrap();

        assert!(restore_book_directory(&library, "book-id", &book, &id).is_err());
        assert_eq!(list_book_trash(&library, "book-id").unwrap().len(), 1);
        std::fs::remove_dir_all(library).unwrap();
    }

    #[test]
    fn directory_mutations_reject_symlink_traversal() {
        let root = temp_root();
        let outside = temp_root();
        std::fs::create_dir_all(outside.join("外部目录")).unwrap();
        #[cfg(windows)]
        let linked = std::os::windows::fs::symlink_dir(&outside, root.join("链接"));
        #[cfg(unix)]
        let linked = std::os::unix::fs::symlink(&outside, root.join("链接"));
        if linked.is_ok() {
            assert!(create_book_directory(&root, Path::new("链接/新目录")).is_err());
            assert!(rename_book_directory(&root, Path::new("链接"), Path::new("改名")).is_err());
            assert!(trash_book_directory(&root, "book-id", &root, Path::new("链接")).is_err());
            assert!(!outside.join("新目录").exists());
        }
        std::fs::remove_dir_all(root).unwrap();
        std::fs::remove_dir_all(outside).unwrap();
    }
}
