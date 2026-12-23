use super::*;
use std::fs;

#[derive(Deserialize)]
pub struct ArchiveBook {
    title: String,
    folders: Vec<String>,
    files: Vec<ArchiveFile>,
    sessions: Vec<ArchiveSession>,
    #[serde(default)]
    empty: bool,
}

#[derive(Deserialize)]
struct ArchiveFile {
    path: String,
    content: String,
}

#[derive(Deserialize)]
struct ArchiveSession {
    title: String,
    mode: String,
    messages: Vec<ArchiveMessage>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ArchiveMessage {
    role: String,
    content: String,
    created_at: u64,
}

fn backup_path(book_id: &str) -> Result<PathBuf, String> {
    let id = Uuid::parse_str(book_id).map_err(|_| "作品标识无效")?;
    let root = configured_library_root()?.ok_or("尚未选择小说目录")?;
    Ok(root
        .join(".aiwriter")
        .join("backups")
        .join(format!("{id}.zip")))
}

#[tauri::command]
pub fn local_backup_write(book_id: String, bytes: Vec<u8>) -> Result<(), String> {
    atomic_write(&backup_path(&book_id)?, &bytes)
}

#[tauri::command]
pub fn local_backup_read(book_id: String) -> Result<Vec<u8>, String> {
    fs::read(backup_path(&book_id)?).map_err(|_| "无法读取本机备份".to_string())
}

#[tauri::command]
pub async fn local_backup_export(
    filename: String,
    bytes: Vec<u8>,
) -> Result<Option<String>, String> {
    let name = Path::new(&filename)
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or("备份文件名无效")?;
    let chosen = rfd::AsyncFileDialog::new()
        .set_title("保存书稿备份")
        .add_filter("ZIP", &["zip"])
        .set_file_name(name)
        .save_file()
        .await;
    let Some(file) = chosen else { return Ok(None) };
    let path = file.path();
    if !path
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("zip"))
    {
        return Err("请保存为 .zip 文件".into());
    }
    atomic_write(path, &bytes)?;
    Ok(Some(path.display().to_string()))
}

fn import_sessions(book_id: &str, sessions: Vec<ArchiveSession>) -> Vec<LocalSession> {
    sessions
        .into_iter()
        .map(|source| {
            let id = Uuid::new_v4().to_string();
            let messages = source
                .messages
                .into_iter()
                .map(|message| LocalMessage {
                    id: Uuid::new_v4().to_string(),
                    session_id: id.clone(),
                    role: message.role,
                    content: message.content,
                    created_at: message.created_at,
                })
                .collect();
            LocalSession {
                id,
                book_id: book_id.to_string(),
                title: source.title,
                mode: Some(source.mode),
                created_at: now_ms(),
                updated_at: now_ms(),
                messages,
            }
        })
        .collect()
}

// Only publish complete book directories. On error, undo just the renames made here.
fn import_at(root: &Path, books: Vec<ArchiveBook>) -> Result<Vec<LibraryBook>, String> {
    if books.is_empty() {
        return Err("备份没有作品".into());
    }
    let mut manifest = read_manifest(root)?;
    let stage = root.join(format!(".aiwriter-import-{}", Uuid::new_v4()));
    fs::create_dir(&stage).map_err(|e| e.to_string())?;
    let mut published = Vec::new();
    let mut written_sessions = Vec::new();
    let result = (|| -> Result<Vec<LibraryBook>, String> {
        let mut imported = Vec::new();
        for book in books {
            validate_book_folder(&book.title)?;
            if book.title.contains(['/', '\\', ':']) || book.files.is_empty() != book.empty {
                return Err("备份中的作品无效".into());
            }
            let mut folder = book.title.clone();
            let mut suffix = 2;
            while root.join(&folder).try_exists().map_err(|e| e.to_string())?
                || stage.join(&folder).exists()
            {
                folder = format!("{} ({suffix})", book.title);
                suffix += 1;
            }
            let work = stage.join(&folder);
            fs::create_dir(&work).map_err(|e| e.to_string())?;
            for name in book.folders {
                fs::create_dir_all(work.join(visible_relative_path(&name)?))
                    .map_err(|e| e.to_string())?;
            }
            let mut word_count = 0;
            let mut chapter_count = 0;
            for file in book.files {
                let relative = visible_relative_path(&file.path)?;
                write_checked_file(&work, &relative, &file.content, "")?;
                word_count += file.content.chars().filter(|c| !c.is_whitespace()).count();
                if file.path.starts_with("正文/") || file.path == "正文.md" {
                    chapter_count += 1;
                }
            }
            let id = Uuid::new_v4().to_string();
            let sessions = import_sessions(&id, book.sessions);
            if !sessions.is_empty() {
                write_sessions(root, &id, &sessions)?;
                written_sessions.push(session_file(&id, root));
            }
            manifest.books.push(ManifestBook {
                id: id.clone(),
                folder: folder.clone(),
                managed: true,
            });
            imported.push(LibraryBook {
                id,
                title: folder.clone(),
                folder,
                word_count,
                chapter_count,
                updated_at: now_ms(),
            });
        }
        for book in &imported {
            let target = root.join(&book.folder);
            if target.try_exists().map_err(|e| e.to_string())? {
                return Err("导入目标已存在".into());
            }
            fs::rename(stage.join(&book.folder), &target).map_err(|e| e.to_string())?;
            published.push(target);
        }
        manifest.last_opened_book_id = Some(imported[0].id.clone());
        manifest.version = 1;
        write_manifest(root, &manifest)?;
        Ok(imported)
    })();
    if result.is_err() {
        for target in published {
            if let Some(name) = target.file_name() {
                let _ = fs::rename(&target, stage.join(name));
            }
        }
        for file in written_sessions {
            let _ = fs::remove_file(file);
        }
    }
    let _ = fs::remove_dir_all(&stage);
    result
}

#[tauri::command]
pub async fn local_library_import_books(
    books: Vec<ArchiveBook>,
) -> Result<Vec<LibraryBook>, String> {
    let root = match configured_library_root()? {
        Some(root) => root,
        None => rfd::AsyncFileDialog::new()
            .set_title("选择恢复书稿的目录")
            .pick_folder()
            .await
            .ok_or("未选择小说目录")?
            .path()
            .to_path_buf(),
    };
    let imported = import_at(&root, books)?;
    set_library_root(&root)?;
    Ok(imported)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn fixture(path: &str) -> ArchiveBook {
        serde_json::from_value(serde_json::json!({
            "title":"作品", "folders":["设定/空目录"], "files":[{"path":path,"content":"原稿\r\n"}],
            "sessions":[{"title":"大纲","mode":"chat","messages":[{"role":"user","content":"你好","createdAt":20}]}]
        })).unwrap()
    }
    #[test]
    fn empty_book_retains_identity_and_sessions_on_rescan() {
        let root = std::env::temp_dir().join(format!("aiwriter-empty-{}", Uuid::new_v4()));
        fs::create_dir_all(root.join("其他空目录")).unwrap();
        let mut book = fixture("正文.md");
        book.files.clear();
        assert!(import_at(&root, vec![book]).is_err());
        let mut book = fixture("正文.md");
        book.files.clear();
        book.empty = true;
        let imported = import_at(&root, vec![book, fixture("正文.md")]).unwrap();
        fs::remove_file(root.join(&imported[1].folder).join("正文.md")).unwrap();
        for _ in 0..2 {
            let scan = scan_root(&root).unwrap();
            assert_eq!(scan.skipped, 1);
            assert_eq!(scan.books.len(), 2);
            for item in &imported {
                assert!(scan.books.iter().any(|b| b.id == item.id && b.chapter_count == 0));
                assert_eq!(read_sessions(&root, &item.id).unwrap()[0].messages[0].content, "你好");
                assert!(root.join(&item.folder).join("设定/空目录").is_dir());
            }
        }
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn import_keeps_existing_books_and_rolls_back_invalid_batches() {
        let root = std::env::temp_dir().join(format!("aiwriter-import-{}", Uuid::new_v4()));
        fs::create_dir_all(root.join("作品")).unwrap();
        let books = import_at(&root, vec![fixture("正文/甲.md")]).unwrap();
        assert_eq!(books[0].title, "作品 (2)");
        assert_eq!(
            fs::read_to_string(root.join("作品 (2)/正文/甲.md")).unwrap(),
            "原稿\r\n"
        );
        assert!(root.join("作品 (2)/设定/空目录").is_dir());
        assert_eq!(
            read_sessions(&root, &books[0].id).unwrap()[0].messages[0].content,
            "你好"
        );
        assert!(import_at(&root, vec![fixture("a.md"), fixture("../escape.md")]).is_err());
        assert!(!root.join("作品 (3)").exists());
        assert_eq!(read_manifest(&root).unwrap().books.len(), 1);
        fs::remove_dir_all(root).unwrap();
    }
}
