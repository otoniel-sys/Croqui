import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Button } from '../components/ui/Button';
import { Campo } from '../components/ui/Campo';
import { ColorInput } from '../components/ui/ColorInput';
import { Input } from '../components/ui/Input';
import { NumberInput } from '../components/ui/NumberInput';
import { Select } from '../components/ui/Select';
import { FUNDO_PADRAO, criarMapa, gerarId, nomeDoArquivo } from '../model/criar';
import { GRADE_MAX, GRADE_MIN, type Fundo } from '../model/esquema';
import {
  DISTORCAO_TOLERADA,
  distorcao,
  sugerirGrade,
  sugerirRepeticaoTextura,
  type SugestaoGrade,
} from '../model/sugerirGrade';
import { carregarImagem, escolherImagem } from '../platform/imagens';
import { useAvisoStore } from '../store/avisoStore';
import { useMapaStore } from '../store/mapaStore';
import { useUiStore } from '../store/uiStore';
import { Modal } from '../components/ui/Modal';
import css from './NovoMapa.module.css';

/** O mosaico só sai do Gerar mapa. */
type TipoFundo = Exclude<Fundo['tipo'], 'mosaico'>;

const OPCOES_FUNDO: readonly { valor: TipoFundo; rotulo: string }[] = [
  { valor: 'imagem', rotulo: 'Battlemap pronto (uma imagem)' },
  { valor: 'textura', rotulo: 'Textura repetida' },
  { valor: 'cor', rotulo: 'Cor lisa' },
];

const COR_INICIAL = FUNDO_PADRAO.tipo === 'cor' ? FUNDO_PADRAO.cor : '#5f5d55';
const NOME_PADRAO = 'Mapa sem nome';

type ImagemEscolhida = { caminho: string; larguraPx: number; alturaPx: number };
type Carga =
  | { estado: 'nenhuma' }
  | { estado: 'carregando' }
  | { estado: 'erro' }
  | { estado: 'pronta'; imagem: ImagemEscolhida };

async function lerImagem(caminho: string): Promise<ImagemEscolhida> {
  const carregada = await carregarImagem(caminho);
  return { caminho, larguraPx: carregada.naturalWidth, alturaPx: carregada.naturalHeight };
}

const limitarGrade = (n: number) => Math.min(GRADE_MAX, Math.max(GRADE_MIN, Math.round(n)));

function textoDaSugestao(sugestao: SugestaoGrade, imagem: ImagemEscolhida): string {
  const recusado = sugestao.nomeRecusado;
  if (recusado) {
    const como = sugestao.origem === 'pixels' ? 'pelos pixels' : 'por estimativa';
    return `O nome diz ${recusado.colunas}x${recusado.linhas}, mas a imagem não tem essa proporção. Usei ${sugestao.colunas} × ${sugestao.linhas} ${como}.`;
  }
  switch (sugestao.origem) {
    case 'nome':
      return 'Tamanho lido do nome do arquivo.';
    case 'pixels':
      return `A imagem tem quadrados de ${imagem.larguraPx / sugestao.colunas} px.`;
    case 'estimativa':
      return 'Tamanho estimado. Confira com a grade desenhada na imagem.';
  }
}

/** `imagemInicial`: mapa clicado na biblioteca, já usado como fundo. */
export function NovoMapa({ imagemInicial }: { imagemInicial: string | null }) {
  const fechar = useUiStore((estado) => estado.fecharDialogo);
  const abrirMapa = useMapaStore((estado) => estado.abrirMapa);
  const avisar = useAvisoStore((estado) => estado.avisar);

  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState<TipoFundo>('imagem');
  const [cor, setCor] = useState(COR_INICIAL);
  const [carga, setCarga] = useState<Carga>(imagemInicial ? { estado: 'carregando' } : { estado: 'nenhuma' });
  const [repeticao, setRepeticao] = useState(2);
  const [colunas, setColunas] = useState(30);
  const [linhas, setLinhas] = useState(20);
  const [sugestao, setSugestao] = useState<SugestaoGrade | null>(null);

  const imagem = carga.estado === 'pronta' ? carga.imagem : null;

  const aplicarSugestao = (escolhida: ImagemEscolhida) => {
    const nova = sugerirGrade(escolhida.larguraPx, escolhida.alturaPx, escolhida.caminho);
    setColunas(nova.colunas);
    setLinhas(nova.linhas);
    setSugestao(nova);
  };

  // A imagem pode demorar a abrir: o tipo vale o da hora em que ela chega, não o do clique.
  const tipoAtual = useRef(tipo);
  const mudarTipo = (novo: TipoFundo) => {
    tipoAtual.current = novo;
    setTipo(novo);
    if (novo === 'imagem' && imagem) aplicarSugestao(imagem);
  };

  /** Imagem já aberta: preenche grade e nome (sem apagar um nome digitado enquanto abria). */
  const usarImagem = (escolhida: ImagemEscolhida) => {
    setCarga({ estado: 'pronta', imagem: escolhida });
    setRepeticao(sugerirRepeticaoTextura(escolhida.larguraPx));
    if (tipoAtual.current === 'imagem') {
      aplicarSugestao(escolhida);
      setNome((atual) => (atual.trim() === '' ? nomeDoArquivo(escolhida.caminho) : atual));
    }
  };

  // Mapa vindo da biblioteca: a carga já começa em "carregando" (estado inicial acima).
  const usarImagemInicial = useEffectEvent(usarImagem);
  useEffect(() => {
    if (!imagemInicial) return;
    lerImagem(imagemInicial).then(usarImagemInicial, () => setCarga({ estado: 'erro' }));
  }, [imagemInicial]);

  const escolher = async () => {
    let caminho: string | null;
    try {
      caminho = await escolherImagem('Escolher imagem do fundo');
    } catch {
      avisar('erro', 'Não foi possível abrir a janela de arquivos. Ela só funciona no app do Croqui.');
      return;
    }
    if (!caminho) return;

    setCarga({ estado: 'carregando' });
    try {
      usarImagem(await lerImagem(caminho));
    } catch {
      setCarga({ estado: 'erro' });
    }
  };

  const criar = () => {
    try {
      let fundo: Fundo = { tipo: 'cor', cor };
      const imagens = [];
      if (tipo !== 'cor' && imagem) {
        const id = gerarId();
        imagens.push({ id, arquivo: imagem.caminho, larguraPx: imagem.larguraPx, alturaPx: imagem.alturaPx });
        fundo = tipo === 'textura' ? { tipo, imagemId: id, quadrados: repeticao } : { tipo, imagemId: id };
      }
      abrirMapa(criarMapa({ nome: nome.trim() || NOME_PADRAO, colunas, linhas, fundo, imagens }));
      fechar();
    } catch (erro) {
      avisar('erro', `Não foi possível criar o mapa. ${erro instanceof Error ? erro.message : ''}`);
    }
  };

  const podeCriar = tipo === 'cor' || imagem !== null;

  // Aviso de imagem esticada, só para battlemap pronto.
  const esticada = tipo === 'imagem' && imagem ? distorcao(imagem.larguraPx, imagem.alturaPx, colunas, linhas) : 0;
  const linhasSemDistorcao = imagem ? limitarGrade((colunas * imagem.alturaPx) / imagem.larguraPx) : linhas;
  const sugestaoValendo =
    tipo === 'imagem' && imagem && sugestao?.colunas === colunas && sugestao.linhas === linhas ? sugestao : null;

  return (
    <Modal
      titulo="Novo mapa"
      onFechar={fechar}
      acoes={
        <>
          <Button onClick={fechar}>Cancelar</Button>
          <Button variante="primary" onClick={criar} disabled={!podeCriar}>
            Criar mapa
          </Button>
        </>
      }
    >
      <Input rotulo="Nome" value={nome} placeholder={NOME_PADRAO} onChange={(e) => setNome(e.target.value)} />
      <Select rotulo="Fundo" valor={tipo} opcoes={OPCOES_FUNDO} onChange={mudarTipo} />

      {tipo === 'cor' ? (
        <ColorInput rotulo="Cor do piso" valor={cor} onChange={setCor} />
      ) : (
        <Campo rotulo={tipo === 'imagem' ? 'Imagem do mapa' : 'Imagem da textura'}>
          <div className={css.arquivo}>
            <Button tamanho="sm" onClick={escolher} disabled={carga.estado === 'carregando'}>
              Escolher imagem
            </Button>
            <SituacaoImagem carga={carga} />
          </div>
        </Campo>
      )}

      {tipo === 'textura' && (
        <NumberInput
          rotulo="Repetir a cada quantos quadrados"
          valor={repeticao}
          min={0.5}
          max={GRADE_MAX}
          passo={0.5}
          onChange={setRepeticao}
        />
      )}

      <div className={css.dupla}>
        <NumberInput rotulo="Colunas" valor={colunas} min={GRADE_MIN} max={GRADE_MAX} inteiro onChange={setColunas} />
        <NumberInput rotulo="Linhas" valor={linhas} min={GRADE_MIN} max={GRADE_MAX} inteiro onChange={setLinhas} />
      </div>

      {sugestaoValendo && imagem && <p className={css.nota}>{textoDaSugestao(sugestaoValendo, imagem)}</p>}

      {esticada > DISTORCAO_TOLERADA && (
        <div className={css.alerta} role="status">
          <p>
            Com {colunas} × {linhas} quadrados, a imagem vai ficar {Math.round(esticada * 100)}% esticada.
          </p>
          {linhasSemDistorcao !== linhas && (
            <Button tamanho="sm" variante="ghost" onClick={() => setLinhas(linhasSemDistorcao)}>
              Usar {linhasSemDistorcao} linhas
            </Button>
          )}
        </div>
      )}
    </Modal>
  );
}

function SituacaoImagem({ carga }: { carga: Carga }) {
  switch (carga.estado) {
    case 'nenhuma':
      return <span className={css.suave}>Nenhuma imagem escolhida</span>;
    case 'carregando':
      return <span className={css.suave}>Abrindo a imagem…</span>;
    case 'erro':
      return <span className={css.erro}>Não foi possível abrir essa imagem. Escolha outra.</span>;
    case 'pronta':
      return (
        <span className={css.nomeArquivo} title={carga.imagem.caminho}>
          {nomeDoArquivo(carga.imagem.caminho)}
          <span className={css.suave}>
            {carga.imagem.larguraPx} × {carga.imagem.alturaPx} px
          </span>
        </span>
      );
  }
}
