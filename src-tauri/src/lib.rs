mod banco;
mod biblioteca;
mod ia;
mod projeto;

use biblioteca::{Config, ConfigLida, ImagemDaPasta};
use ia::Provedor;
use ia::cofre::{self, Cofre, CofreWindows};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

fn arquivo_config(app: &AppHandle) -> Result<PathBuf, String> {
    let pasta = app.path().app_config_dir().map_err(|e| e.to_string())?;
    Ok(pasta.join("biblioteca.json"))
}

fn arquivo_banco(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(arquivo_config(app)?.with_file_name("banco.json"))
}

fn pasta_tokens_genericos(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(arquivo_config(app)?.with_file_name("tokens-genericos"))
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

/// Grava o token genérico e libera a pasta dele para o editor exibir. Devolve o caminho com `/`.
#[tauri::command]
async fn salvar_token_generico(app: AppHandle, nome: String, png: Vec<u8>) -> Result<String, String> {
    let pasta = pasta_tokens_genericos(&app)?;
    let liberar = pasta.to_string_lossy().into_owned();
    let destino = em_segundo_plano(move || banco::salvar_token_generico_em(&pasta, &nome, &png)).await?;
    liberar_pasta(&app, &liberar)?;
    Ok(destino.to_string_lossy().replace('\\', "/"))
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
    let lida = em_segundo_plano(move || biblioteca::ler_config_de(&arquivo)).await?;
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

#[tauri::command]
async fn ler_banco(app: AppHandle) -> Result<banco::Banco, String> {
    let arquivo = arquivo_banco(&app)?;
    em_segundo_plano(move || banco::ler_banco_de(&arquivo)).await
}

#[tauri::command]
async fn salvar_leitura(app: AppHandle, id: String, leitura: serde_json::Value) -> Result<(), String> {
    let arquivo = arquivo_banco(&app)?;
    em_segundo_plano(move || banco::salvar_leitura_em(&arquivo, &id, leitura)).await
}

#[tauri::command]
async fn esquecer_leitura(app: AppHandle, id: String) -> Result<(), String> {
    let arquivo = arquivo_banco(&app)?;
    em_segundo_plano(move || banco::esquecer_leitura_em(&arquivo, &id)).await
}

#[tauri::command]
async fn salvar_projeto(
    caminho: String,
    mapa: serde_json::Value,
    copias: HashMap<String, String>,
) -> Result<projeto::Salvo, String> {
    em_segundo_plano(move || projeto::salvar_projeto_em(Path::new(&caminho), mapa, &copias)).await
}

#[tauri::command]
async fn ler_projeto(app: AppHandle, caminho: String) -> Result<projeto::ProjetoLido, String> {
    let lido = em_segundo_plano(move || projeto::ler_projeto_de(Path::new(&caminho))).await?;
    for arquivo in projeto::imagens_encontradas(&lido) {
        app.asset_protocol_scope().allow_file(&arquivo).map_err(|e| e.to_string())?;
    }
    Ok(lido)
}

#[tauri::command]
fn existe_arquivo(caminho: String) -> bool {
    Path::new(&caminho).is_file()
}

/// Guarda a chave no cofre do Windows. Nenhum comando devolve a chave.
#[tauri::command]
async fn guardar_chave(provedor: Provedor, chave: String) -> Result<(), String> {
    em_segundo_plano(move || cofre::guardar_chave_em(&CofreWindows, provedor, &chave)).await
}

#[tauri::command]
async fn apagar_chave(provedor: Provedor) -> Result<(), String> {
    em_segundo_plano(move || CofreWindows.apagar(provedor)).await
}

#[tauri::command]
async fn chaves_guardadas() -> Result<Vec<Provedor>, String> {
    em_segundo_plano(|| Ok(cofre::chaves_guardadas_em(&CofreWindows))).await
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
        .invoke_handler(tauri::generate_handler![
            listar_imagens,
            miniatura,
            ler_config,
            salvar_config,
            ler_banco,
            salvar_leitura,
            esquecer_leitura,
            salvar_token_generico,
            ler_projeto,
            salvar_projeto,
            existe_arquivo,
            guardar_chave,
            apagar_chave,
            chaves_guardadas,
            ia::testar_ia,
            ia::pedir_ia,
            ia::situacao_assinatura,
            ia::cota_ia
        ])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o Croqui");
}
