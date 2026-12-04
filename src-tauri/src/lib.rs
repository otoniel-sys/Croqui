mod biblioteca;

pub fn run() {
    tauri::Builder::default()
        // O arquivo escolhido na janela de abrir é liberado para o protocolo de imagens.
        .plugin(tauri_plugin_dialog::init())
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o Croqui");
}
