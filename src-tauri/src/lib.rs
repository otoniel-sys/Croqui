mod biblioteca;

use biblioteca::{Config, ConfigLida, ImagemDaPasta};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

fn arquivo_config(app: &AppHandle) -> Result<PathBuf, String> {
    let pasta = app.path().app_config_dir().map_err(|e| e.to_string())?;
    Ok(pasta.join("biblioteca.json"))
}

fn pasta_miniaturas(app: &AppHandle) -> Result<PathBuf, String> {
    let pasta = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    Ok(pasta.join("miniaturas"))
}

/// Roda trabalho de disco fora da linha principal, para a janela não travar.
async fn em_segundo_plano<T: Send + 'static>(
    tarefa: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(tarefa).await.map_err(|e| e.to_string())?
}

/// Libera a pasta para a interface exibir as imagens dela.
fn liberar_pasta(app: &AppHandle, pasta: &str) -> Result<(), String> {
    app.asset_protocol_scope().allow_directory(pasta, true).map_err(|e| e.to_string())
}

#[tauri::command]
async fn listar_imagens(app: AppHandle, pasta: String) -> Result<Vec<ImagemDaPasta>, String> {
    let caminho = PathBuf::from(&pasta);
    let imagens = em_segundo_plano(move || biblioteca::listar_imagens_em(&caminho)).await?;
    liberar_pasta(&app, &pasta)?;
    Ok(imagens)
}

#[tauri::command]
async fn miniatura(app: AppHandle, caminho: String) -> Result<String, String> {
    let cache = pasta_miniaturas(&app)?;
    let destino = em_segundo_plano(move || biblioteca::criar_miniatura(Path::new(&caminho), &cache)).await?;
    Ok(destino.to_string_lossy().into_owned())
}

#[tauri::command]
async fn ler_config(app: AppHandle) -> Result<ConfigLida, String> {
    let arquivo = arquivo_config(&app)?;
    let lida = em_segundo_plano(move || Ok(biblioteca::ler_config_de(&arquivo))).await?;
    for pasta in &lida.config.pastas {
        // Uma pasta que sumiu não impede as outras; a interface mostra o erro ao listá-la.
        let _ = liberar_pasta(&app, &pasta.caminho);
    }
    Ok(lida)
}

#[tauri::command]
async fn salvar_config(app: AppHandle, config: Config) -> Result<(), String> {
    let arquivo = arquivo_config(&app)?;
    em_segundo_plano(move || biblioteca::salvar_config_em(&arquivo, &config)).await
}

pub fn run() {
    tauri::Builder::default()
        // O arquivo escolhido na janela de abrir é liberado para o protocolo de imagens.
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let cache = pasta_miniaturas(app.handle())?;
            std::fs::create_dir_all(&cache)?;
            app.asset_protocol_scope().allow_directory(&cache, true)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![listar_imagens, miniatura, ler_config, salvar_config])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o Croqui");
}
