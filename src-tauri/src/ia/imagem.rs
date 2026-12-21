//! Imagem do mapa preparada para a IA: reduzida para gastar poucos tokens, com a grade em
//! magenta e os números das colunas e linhas na margem, para a IA dizer onde fica cada coisa.

use crate::biblioteca::{MEMORIA_MAXIMA, VEZ_DAS_GRANDES, abrir_leitor, precisa_esperar_a_vez};
use image::{Rgb, RgbImage};
use std::path::Path;

/// Margem em cima e à esquerda, onde ficam os números.
pub const MARGEM: u32 = 32;
/// Lado maior comum: a leitura sai tão boa quanto a de uma imagem maior e gasta menos tokens.
const LADO_COMUM: u32 = 1568;
/// Mapa com muitos quadrados passa do lado comum até cada quadrado ter este tamanho.
const QUADRADO_MINIMO: u32 = 24;
/// Limites de imagem do Claude: lado maior e blocos de 28 px.
const LADO_MAXIMO: u32 = 2576;
const BLOCO: u32 = 28;
const BLOCOS_MAXIMOS: u32 = 4784;
const QUALIDADE_JPEG: u8 = 85;
const MAGENTA: Rgb<u8> = Rgb([255, 0, 255]);
const BRANCO: Rgb<u8> = Rgb([255, 255, 255]);
const PRETO: Rgb<u8> = Rgb([0, 0, 0]);
/// Fonte de bitmap 3×5: cada linha é um número de 3 bits, o bit mais alto à esquerda.
const DIGITOS: [[u8; 5]; 10] = [
    [0b111, 0b101, 0b101, 0b101, 0b111],
    [0b010, 0b110, 0b010, 0b010, 0b111],
    [0b111, 0b001, 0b111, 0b100, 0b111],
    [0b111, 0b001, 0b111, 0b001, 0b111],
    [0b101, 0b101, 0b111, 0b001, 0b001],
    [0b111, 0b100, 0b111, 0b001, 0b111],
    [0b111, 0b100, 0b111, 0b101, 0b111],
    [0b111, 0b001, 0b010, 0b010, 0b010],
    [0b111, 0b101, 0b111, 0b101, 0b111],
    [0b111, 0b101, 0b111, 0b001, 0b111],
];
const ESCALA: u32 = 2;
const ESPACO_ENTRE_DIGITOS: u32 = 2;
/// Quadrado a partir do qual cabe número em toda coluna; abaixo disso, só de 5 em 5.
const QUADRADO_COM_TODOS_OS_NUMEROS: u32 = 24;
const ERRO_ABRIR: &str = "Não foi possível abrir a imagem do mapa.";

/// Lado maior da imagem pronta, com a margem.
fn lado_alvo(largura: u32, altura: u32, colunas: u32, linhas: u32) -> u32 {
    let escala = |quadrados: u32, tamanho: u32| f64::from(quadrados * QUADRADO_MINIMO) / f64::from(tamanho);
    let escala = escala(colunas, largura).max(escala(linhas, altura));
    let miolo = (f64::from(largura.max(altura)) * escala).ceil() as u32;
    miolo.saturating_add(MARGEM).clamp(LADO_COMUM, LADO_MAXIMO)
}

fn cabe(miolo_l: u32, miolo_a: u32, lado: u32) -> bool {
    let (l, a) = (miolo_l + MARGEM, miolo_a + MARGEM);
    l.max(a) <= lado && l.div_ceil(BLOCO) * a.div_ceil(BLOCO) <= BLOCOS_MAXIMOS
}

fn altura_para(largura_miolo: u32, largura: u32, altura: u32) -> u32 {
    ((u64::from(largura_miolo) * u64::from(altura) + u64::from(largura) / 2) / u64::from(largura)).max(1) as u32
}

/// Tamanho do miolo (sem a margem) para que miolo + margem caiba no lado alvo e em 4784 blocos
/// de 28 px. Mantém a proporção; imagem que já cabe não cresce.
pub fn tamanho_reduzido(largura: u32, altura: u32, colunas: u32, linhas: u32) -> (u32, u32) {
    let lado = lado_alvo(largura, altura, colunas, linhas);
    if cabe(largura, altura, lado) {
        return (largura, altura);
    }
    // Maior largura de miolo que ainda cabe (busca binária).
    let (mut cabe_ate, mut passa) = (1, largura);
    while passa - cabe_ate > 1 {
        let meio = cabe_ate + (passa - cabe_ate) / 2;
        if cabe(meio, altura_para(meio, largura, altura), lado) {
            cabe_ate = meio;
        } else {
            passa = meio;
        }
    }
    (cabe_ate, altura_para(cabe_ate, largura, altura))
}

fn desenhar_numero(img: &mut RgbImage, numero: u32, centro_x: u32, centro_y: u32) {
    let texto = numero.to_string();
    let largura_digito = 3 * ESCALA;
    let n = texto.len() as u32;
    let largura = n * largura_digito + (n - 1) * ESPACO_ENTRE_DIGITOS;
    let altura = 5 * ESCALA;
    let x0 = centro_x.saturating_sub(largura / 2);
    let y0 = centro_y.saturating_sub(altura / 2);
    for (i, ch) in texto.bytes().enumerate() {
        let desenho = DIGITOS[usize::from(ch - b'0')];
        let xd = x0 + i as u32 * (largura_digito + ESPACO_ENTRE_DIGITOS);
        for (linha, bits) in desenho.iter().enumerate() {
            for coluna in 0..3u32 {
                if bits & (0b100 >> coluna) == 0 {
                    continue;
                }
                for dy in 0..ESCALA {
                    for dx in 0..ESCALA {
                        let (x, y) = (xd + coluna * ESCALA + dx, y0 + linha as u32 * ESCALA + dy);
                        if x < img.width() && y < img.height() {
                            img.put_pixel(x, y, BRANCO);
                        }
                    }
                }
            }
        }
    }
}

/// Posição em pixels (dentro do miolo) da borda `i` de `quantos` quadrados num lado de `tamanho` px.
fn borda(i: u32, quantos: u32, tamanho: u32) -> u32 {
    ((u64::from(i) * u64::from(tamanho)) / u64::from(quantos)) as u32
}

/// Pinta a margem de preto, as linhas da grade em magenta e os números. `img` já inclui a margem.
pub fn desenhar_grade(img: &mut RgbImage, colunas: u32, linhas: u32) {
    let (largura, altura) = img.dimensions();
    if largura <= MARGEM || altura <= MARGEM || colunas == 0 || linhas == 0 {
        return;
    }
    let (miolo_l, miolo_a) = (largura - MARGEM, altura - MARGEM);
    for y in 0..altura {
        for x in 0..largura {
            if x < MARGEM || y < MARGEM {
                img.put_pixel(x, y, PRETO);
            }
        }
    }
    for c in 0..=colunas {
        let x = (MARGEM + borda(c, colunas, miolo_l)).min(largura - 1);
        for y in MARGEM..altura {
            img.put_pixel(x, y, MAGENTA);
        }
    }
    for l in 0..=linhas {
        let y = (MARGEM + borda(l, linhas, miolo_a)).min(altura - 1);
        for x in MARGEM..largura {
            img.put_pixel(x, y, MAGENTA);
        }
    }
    let todas_colunas = miolo_l / colunas >= QUADRADO_COM_TODOS_OS_NUMEROS;
    for c in 0..colunas {
        if todas_colunas || c % 5 == 0 {
            let centro = MARGEM + (borda(c, colunas, miolo_l) + borda(c + 1, colunas, miolo_l)) / 2;
            desenhar_numero(img, c, centro, MARGEM / 2);
        }
    }
    let todas_linhas = miolo_a / linhas >= QUADRADO_COM_TODOS_OS_NUMEROS;
    for l in 0..linhas {
        if todas_linhas || l % 5 == 0 {
            let centro = MARGEM + (borda(l, linhas, miolo_a) + borda(l + 1, linhas, miolo_a)) / 2;
            desenhar_numero(img, l, MARGEM / 2, centro);
        }
    }
}

/// Abre o mapa, reduz, desenha a grade numerada e devolve um JPEG. Imagens grandes esperam a vez,
/// como as miniaturas, para não abrir duas de 14.000 px ao mesmo tempo.
pub fn preparar_para_ia(caminho: &Path, colunas: u32, linhas: u32) -> Result<Vec<u8>, String> {
    let erro = |_| ERRO_ABRIR.to_string();
    let (largura, altura) = abrir_leitor(caminho)
        .map_err(|_| ERRO_ABRIR.to_string())?
        .into_dimensions()
        .map_err(erro)?;
    let _vez = precisa_esperar_a_vez(largura, altura)
        .then(|| VEZ_DAS_GRANDES.lock().unwrap_or_else(|travada| travada.into_inner()));

    let mut leitor = abrir_leitor(caminho).map_err(|_| ERRO_ABRIR.to_string())?;
    let mut limites = image::Limits::default();
    limites.max_alloc = Some(MEMORIA_MAXIMA);
    leitor.limits(limites);
    let original = leitor.decode().map_err(erro)?;
    let (miolo_l, miolo_a) = tamanho_reduzido(largura, altura, colunas, linhas);
    let miolo = original.resize_exact(miolo_l, miolo_a, image::imageops::FilterType::Triangle).to_rgb8();
    drop(original);

    let mut final_ = RgbImage::from_pixel(miolo_l + MARGEM, miolo_a + MARGEM, PRETO);
    image::imageops::replace(&mut final_, &miolo, i64::from(MARGEM), i64::from(MARGEM));
    desenhar_grade(&mut final_, colunas, linhas);

    let mut jpeg = Vec::new();
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut jpeg, QUALIDADE_JPEG)
        .encode_image(&final_)
        .map_err(|_| ERRO_ABRIR.to_string())?;
    Ok(jpeg)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn confere_teto(l: u32, a: u32) {
        let (lt, at) = (l + MARGEM, a + MARGEM);
        assert!(lt.max(at) <= 2576, "{lt}x{at}");
        assert!(lt.div_ceil(28) * at.div_ceil(28) <= 4784, "{lt}x{at}");
    }

    #[test]
    fn imagem_pequena_nao_cresce() {
        assert_eq!(tamanho_reduzido(800, 600, 40, 30), (800, 600));
    }

    #[test]
    fn mapa_comum_vai_ate_1568() {
        let (l, a) = tamanho_reduzido(2993, 6000, 13, 26);
        assert_eq!(a + MARGEM, 1568);
        assert!((f64::from(l) / f64::from(a) - 2993.0 / 6000.0).abs() < 0.01);
        let (l, _) = tamanho_reduzido(12135, 7416, 40, 24);
        assert_eq!(l + MARGEM, 1568);
    }

    #[test]
    fn grade_grande_cresce_ate_24_px_por_quadrado() {
        let (l, a) = tamanho_reduzido(11200, 8400, 80, 60);
        assert!(l / 80 >= 24 && a / 60 >= 24, "{l}x{a}");
        assert!(l + MARGEM < 2000, "cresceu demais: {l}x{a}");
        confere_teto(l, a);
    }

    #[test]
    fn grade_enorme_respeita_o_teto() {
        let (l, a) = tamanho_reduzido(20000, 20000, 200, 200);
        confere_teto(l, a);
        assert!(l > 1568, "reduziu demais: {l}x{a}");
    }

    #[test]
    fn grade_desenha_linhas_nas_bordas_dos_quadrados() {
        let cinza = Rgb([100, 100, 100]);
        let mut img = RgbImage::from_pixel(100 + MARGEM, 50 + MARGEM, cinza);
        desenhar_grade(&mut img, 4, 2);
        assert_eq!(*img.get_pixel(MARGEM + 25, MARGEM + 10), MAGENTA);
        assert_eq!(*img.get_pixel(MARGEM + 12, MARGEM + 25), MAGENTA); // borda entre as linhas 0 e 1
        assert_eq!(*img.get_pixel(MARGEM + 12, MARGEM + 10), cinza);
    }

    #[test]
    fn margem_tem_numeros() {
        let mut img = RgbImage::from_pixel(100 + MARGEM, 50 + MARGEM, Rgb([100, 100, 100]));
        desenhar_grade(&mut img, 4, 2);
        // "0" centralizado acima da coluna 0 (de MARGEM a MARGEM + 25)
        let branco_em_cima = (MARGEM..MARGEM + 25).any(|x| (0..MARGEM).any(|y| *img.get_pixel(x, y) == BRANCO));
        assert!(branco_em_cima);
        let branco_a_esquerda = (0..MARGEM).any(|x| (MARGEM..MARGEM + 25).any(|y| *img.get_pixel(x, y) == BRANCO));
        assert!(branco_a_esquerda);
    }

    #[test]
    fn preparar_devolve_jpeg_com_margem() {
        let raiz = tempfile::tempdir().unwrap();
        let caminho = raiz.path().join("mapa.png");
        RgbImage::from_pixel(400, 300, Rgb([10, 200, 10])).save(&caminho).unwrap();

        let jpeg = preparar_para_ia(&caminho, 4, 3).unwrap();

        let lido = image::load_from_memory_with_format(&jpeg, image::ImageFormat::Jpeg).unwrap();
        assert_eq!((lido.width(), lido.height()), (432, 332));
    }

    #[test]
    fn preparar_arquivo_quebrado_da_erro_em_portugues() {
        let raiz = tempfile::tempdir().unwrap();
        let caminho = raiz.path().join("quebrado.png");
        std::fs::write(&caminho, "não é imagem").unwrap();
        assert_eq!(preparar_para_ia(&caminho, 4, 3), Err("Não foi possível abrir a imagem do mapa.".to_string()));
        assert_eq!(
            preparar_para_ia(&raiz.path().join("sumiu.png"), 4, 3),
            Err("Não foi possível abrir a imagem do mapa.".to_string())
        );
    }
}
