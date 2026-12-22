import { useEffect, useRef, useState } from 'react';
import { Image as ImagemKonva, Layer, Shape, Stage } from 'react-konva';
import type { KonvaEventObject } from 'konva/lib/Node';
import { Button } from '../components/ui/Button';
import { EmptyState, ErrorState, Loading } from '../components/ui/Estados';
import { Modal } from '../components/ui/Modal';
import { useLocais } from '../biblioteca/useLocais';
import { corDoTema } from '../editor/corDoTema';
import { useImagem } from '../editor/useImagem';
import { gradeDoLocal, leituraDoLocal, type LeituraMapa } from '../gerador/leitura';
import { pintarLinha, quadradoNoPonto, type Quadrado } from '../gerador/revisao';
import { mensagemDe, useAvisoStore } from '../store/avisoStore';
import { useBancoStore } from '../store/bancoStore';
import { useUiStore } from '../store/uiStore';
import css from './ReverLeitura.module.css';

/** Véu sobre os quadrados bloqueados: dá para ver o mapa por baixo. */
const OPACIDADE_VEU = 0.5;

/** Tamanho da área onde o mapa cabe, acompanhando a janela. */
function useTamanho() {
  const ref = useRef<HTMLDivElement>(null);
  const [tamanho, setTamanho] = useState({ largura: 0, altura: 0 });
  useEffect(() => {
    const elemento = ref.current;
    if (!elemento) return;
    const observador = new ResizeObserver(([entrada]) => {
      if (entrada) setTamanho({ largura: entrada.contentRect.width, altura: entrada.contentRect.height });
    });
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);
  return { ref, ...tamanho };
}

type PropsMapa = {
  leitura: LeituraMapa;
  ocupacao: string[];
  /** Recebe a mudança como função: dois eventos antes de redesenhar não podem perder um quadrado. */
  onMudar: (mudar: (atual: string[]) => string[]) => void;
};

/** O mapa com a grade, o véu nos quadrados `#` e os cômodos. Clicar troca; arrastar pinta. */
function MapaDaLeitura({ leitura, ocupacao, onMudar }: PropsMapa) {
  const { ref, largura, altura } = useTamanho();
  const imagem = useImagem(leitura.arquivo);
  /** Valor que o primeiro quadrado do gesto ganhou; os outros recebem o mesmo. */
  const pincel = useRef<{ valor: '.' | '#'; ultimo: Quadrado } | null>(null);
  const { colunas, linhas } = leitura.grade;
  const lado = Math.max(1, Math.floor(Math.min(largura / colunas, altura / linhas)));

  const quadrado = (evento: KonvaEventObject<PointerEvent>) => {
    const ponto = evento.target.getStage()?.getPointerPosition();
    return ponto ? quadradoNoPonto(ponto.x, ponto.y, lado, colunas, linhas) : null;
  };
  const aoApertar = (evento: KonvaEventObject<PointerEvent>) => {
    const alvo = quadrado(evento);
    if (!alvo) return;
    const valor = ocupacao[alvo.linha]?.[alvo.coluna] === '#' ? '.' : '#';
    pincel.current = { valor, ultimo: alvo };
    onMudar((atual) => pintarLinha(atual, alvo, alvo, valor));
  };
  const aoMover = (evento: KonvaEventObject<PointerEvent>) => {
    const traco = pincel.current;
    const alvo = traco && quadrado(evento);
    if (!traco || !alvo) return;
    const { ultimo, valor } = traco;
    if (ultimo.coluna === alvo.coluna && ultimo.linha === alvo.linha) return;
    traco.ultimo = alvo;
    onMudar((atual) => pintarLinha(atual, ultimo, alvo, valor));
  };
  const soltar = () => {
    pincel.current = null;
  };

  return (
    <div ref={ref} className={css.area}>
      {imagem.estado === 'carregando' && <Loading texto="Abrindo o mapa…" />}
      {imagem.estado === 'erro' && (
        <p className={css.alerta}>Não foi possível abrir a imagem do mapa. O arquivo pode ter mudado de lugar.</p>
      )}
      {imagem.estado === 'pronta' && largura > 0 && (
        <Stage
          width={lado * colunas}
          height={lado * linhas}
          className={css.palco}
          onPointerDown={aoApertar}
          onPointerMove={aoMover}
          onPointerUp={soltar}
          onPointerLeave={soltar}
        >
          <Layer listening={false}>
            <ImagemKonva image={imagem.imagem} width={lado * colunas} height={lado * linhas} />
            {/* Uma forma só para todos os quadrados: um mapa de 100 × 100 tem 10 mil. */}
            <Shape
              sceneFunc={(contexto) => {
                contexto.save();
                contexto.globalAlpha = OPACIDADE_VEU;
                contexto.fillStyle = corDoTema('--cor-primaria');
                ocupacao.forEach((linha, y) => {
                  for (let x = 0; x < linha.length; x++) {
                    if (linha[x] === '#') contexto.fillRect(x * lado, y * lado, lado, lado);
                  }
                });
                contexto.globalAlpha = 1;
                contexto.strokeStyle = corDoTema('--cor-borda');
                contexto.lineWidth = 1;
                contexto.beginPath();
                for (let x = 0; x <= colunas; x++) {
                  contexto.moveTo(x * lado + 0.5, 0);
                  contexto.lineTo(x * lado + 0.5, linhas * lado);
                }
                for (let y = 0; y <= linhas; y++) {
                  contexto.moveTo(0, y * lado + 0.5);
                  contexto.lineTo(colunas * lado, y * lado + 0.5);
                }
                contexto.stroke();
                contexto.strokeStyle = corDoTema('--cor-selecao');
                contexto.fillStyle = corDoTema('--cor-selecao');
                contexto.lineWidth = 2;
                contexto.font = `600 ${Math.max(10, Math.min(14, lado * 0.45))}px ${corDoTema('--fonte-titulo')}`;
                contexto.textBaseline = 'top';
                for (const comodo of leitura.comodos) {
                  contexto.strokeRect(comodo.x * lado + 1, comodo.y * lado + 1, comodo.w * lado - 2, comodo.h * lado - 2);
                  contexto.fillText(comodo.nome, comodo.x * lado + 4, comodo.y * lado + 4, comodo.w * lado - 8);
                }
                contexto.restore();
              }}
            />
          </Layer>
        </Stage>
      )}
    </div>
  );
}

/** Corrige a ocupação que a IA leu: onde peças podem ou não ficar. */
export function ReverLeitura({ localId }: { localId: string }) {
  const fechar = useUiStore((estado) => estado.fecharDialogo);
  const locais = useLocais();
  const leituras = useBancoStore((estado) => estado.leituras);
  const local = locais.find((l) => l.id === localId);
  const leitura = local ? leituraDoLocal(local, leituras) : null;
  const [ocupacao, setOcupacao] = useState<string[] | null>(leitura?.ocupacao ?? null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  if (!local || !leitura || !ocupacao) {
    return (
      <Modal titulo="Rever leitura" onFechar={fechar} acoes={<Button onClick={fechar}>Fechar</Button>}>
        <EmptyState
          titulo="Este local ainda não foi lido"
          texto="Leia o local em Ler o banco; depois dá para conferir e corrigir o que a IA viu."
        />
      </Modal>
    );
  }

  const mudou = ocupacao.join('\n') !== leitura.ocupacao.join('\n');
  const total = leitura.grade.colunas * leitura.grade.linhas;
  const livres = ocupacao.reduce((soma, linha) => soma + linha.split('').filter((c) => c === '.').length, 0);
  const recusado = gradeDoLocal(local).nomeRecusado;

  const salvar = async () => {
    setSalvando(true);
    setErro(null);
    try {
      await useBancoStore.getState().revisarLeitura(leitura.id, ocupacao);
      useAvisoStore.getState().avisar('sucesso', `Leitura de ${local.nome} revista.`);
      fechar();
    } catch (falha) {
      setErro(mensagemDe(falha));
      setSalvando(false);
    }
  };

  return (
    <Modal
      titulo="Rever leitura"
      larga
      onFechar={fechar}
      acoes={
        <>
          <Button variante="ghost" disabled={!mudou || salvando} onClick={() => setOcupacao(leitura.ocupacao)}>
            Desfazer tudo
          </Button>
          <Button onClick={fechar}>Cancelar</Button>
          <Button variante="primary" disabled={!mudou || salvando} onClick={() => void salvar()}>
            {salvando ? 'Salvando…' : 'Salvar'}
          </Button>
        </>
      }
    >
      <div className={css.corpo}>
        <MapaDaLeitura
          leitura={leitura}
          ocupacao={ocupacao}
          onMudar={(mudar) => setOcupacao((atual) => atual && mudar(atual))}
        />
        <aside className={css.lado} aria-label="Sobre o local">
          <h3 className={css.nome}>{local.nome}</h3>
          <p className={css.descricao}>{leitura.descricao}</p>
          {leitura.etiquetas.length > 0 && (
            <ul className={css.etiquetas} aria-label="Etiquetas">
              {leitura.etiquetas.map((etiqueta) => (
                <li key={etiqueta}>{etiqueta}</li>
              ))}
            </ul>
          )}
          <p className={css.contagem}>
            {livres} de {total} quadrados livres
            <span className={css.nota}>
              {leitura.grade.colunas} × {leitura.grade.linhas}
              {leitura.revisadoEm !== undefined &&
                `, revista em ${new Date(leitura.revisadoEm).toLocaleDateString('pt-BR')}`}
            </span>
          </p>
          <p className={css.nota}>
            Os quadrados em vermelho são onde nenhuma peça fica. Clique para trocar; arraste para pintar vários.
          </p>
          {recusado && (
            <p className={css.alerta}>
              O nome diz {recusado.colunas}x{recusado.linhas}, mas a imagem não tem essa proporção. Se a grade não
              bate com o mapa, ponha o tamanho certo no nome da pasta e leia de novo.
            </p>
          )}
          {erro && (
            <ErrorState titulo="Não foi possível salvar" texto={erro} onTentarDeNovo={() => void salvar()} />
          )}
        </aside>
      </div>
    </Modal>
  );
}
