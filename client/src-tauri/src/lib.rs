mod commands;

use tauri::Manager;

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            if let (Some(window), Some(icon)) = (app.get_webview_window("main"), app.default_window_icon()) {
                let _ = window.set_icon(icon.clone());
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::app_environment,
            commands::book_archive::local_backup_write,
            commands::book_archive::local_backup_read,
            commands::book_archive::local_backup_export,
            commands::book_archive::local_library_import_books,
            commands::emit_model_catalog_updated,
            commands::local_secret_get,
            commands::local_secret_set,
            commands::local_secret_delete,
            commands::provider_http_request,
            commands::local_project_root,
            commands::local_project_read,
            commands::local_project_write,
            commands::local_project_delete,
            commands::get_book_access,
            commands::set_book_access,
            commands::open_library_directory,
            commands::local_library_current,
            commands::local_library_scan,
            commands::local_library_snapshot,
            commands::local_library_tree,
            commands::local_library_set_last_opened,
            commands::local_library_read,
            commands::local_library_write,
            commands::local_library_create_folder,
            commands::local_library_rename_folder,
            commands::local_library_delete_folder,
            commands::local_library_list_trash,
            commands::local_library_restore_trash,
            commands::local_library_clear_trash,
            commands::local_library_create_book,
            commands::local_library_rename_book,
            commands::local_library_delete_book,
            commands::local_library_create_file,
            commands::local_library_delete_file,
            commands::local_library_rename_file,
            commands::local_session_list,
            commands::local_session_create,
            commands::local_session_set_mode,
            commands::local_session_rename,
            commands::local_session_delete,
            commands::local_session_messages,
            commands::local_session_append,
            commands::local_session_delete_messages
        ])
        .run(tauri::generate_context!())
        .expect("error while running AiWriter");
}
