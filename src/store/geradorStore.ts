/**
 * Gera um mapa: escolhe os locais lidos que combinam com a descrição, faz uma chamada de texto à IA
 * e monta o plano que ela devolve (fundo, props, tokens e imagens) direto no editor.
 */
import { create } from 'zustand';
import type { ItemBiblioteca } from '../biblioteca/itens';
import { agruparLocais } from '../biblioteca/locais';
import { montarFundo, montarMapaGerado, type ImagemDeToken } from '../gerador/montar';
import { escolherCandidatos, lerRespostaPlano, montarPedidoPlano } from '../gerador/plano';
import { escolherImagensDeProp, vocabularioDeProps } from '../gerador/props';
import { escolherImagens } from '../gerador/tokens';
import { conexaoDe, modeloParaGerar } from '../ia/conexao';
import { grupoDaCota, nivelDe, nomeDaCota, piorJanela, textoDoAviso } from '../ia/cota';
import { recusaDoLogin } from '../ia/programas';
import { eErroIa, pedirIa, situacaoAssinatura, type Provedor } from '../platform/ia';
import { garantirTokenGenerico } from '../platform/tokenGenerico';
import { mensagemDe, useAvisoStore } from './avisoStore';
import { useBancoStore } from './bancoStore';
import { useBibliotecaStore } from './bibliotecaStore';
import { useCotaStore } from './cotaStore';
import { useMapaStore } from './mapaStore';

export type FaseGerador = 'parado' | 'pedindo' | 'montando';

export type OpcoesGerar = {
  povoar: boolean;
  /** Pedir props do banco (sangue, símbolos, velas…) postos no chão. */
  decorar: boolean;
  /** O usuário já disse que quer gerar mesmo sem confirmar que o login é do plano. */
  aceitaLoginDesconhecido?: boolean;
  /** O usuário já confirmou que quer gerar com a cota em 90% ou mais. */
  aceitaCotaAlta?: boolean;
};

type GeradorStore = {
  fase: FaseGerador;
  /** Quando o pedido começou, em milissegundos, para o cronômetro. */
  inicio: number | null;
  erro: string | null;
  /** `true` se o mapa foi aberto no editor. */
  gerar: (descricao: string, opcoes: OpcoesGerar) => Promise<boolean>;
  /** A resposta que chegar depois é descartada. */
  cancelar: () => void;
};

/** Pedido que foi cancelado ou trocado por outro. */
class Cancelado extends Error {}

const contar = (n: number, um: string, varios: string) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);
const paraImagem = ({ caminho, larguraPx, alturaPx }: ItemBiblioteca): ImagemDeToken => ({
  arquivo: caminho,
  larguraPx,
  alturaPx,
});

/** "Mapa gerado com 3 tokens e 2 props." */
function primeiraLinha(tokens: number, props: number): string {
  const partes = [
    ...(tokens > 0 ? [contar(tokens, 'token', 'tokens')] : []),
    ...(props > 0 ? [contar(props, 'prop', 'props')] : []),
  ];
  return partes.length === 0 ? 'Mapa gerado.' : `Mapa gerado com ${partes.join(' e ')}.`;
}

function itensDaBiblioteca(): ItemBiblioteca[] {
  return Object.values(useBibliotecaStore.getState().conteudo).flatMap((estado) =>
    estado.estado === 'pronta' ? estado.itens : [],
  );
}

/** Login e cota da assinatura. Devolve o motivo da recusa, ou `null` se pode gerar. */
async function recusaDaAssinatura(provedor: Provedor, modelo: string, opcoes: OpcoesGerar): Promise<string | null> {
  const situacao = await situacaoAssinatura(provedor).catch(() => 'desconhecido' as const);
  const recusa = recusaDoLogin(provedor, situacao, opcoes.aceitaLoginDesconhecido ?? false);
  if (recusa) return recusa;
  const cota = await useCotaStore.getState().atualizar(provedor);
  const pior = cota && piorJanela(cota);
  if (!pior) return null;
  const nivel = nivelDe(pior.usado);
  if (nivel === 'esgotada') return textoDoAviso(nomeDaCota(grupoDaCota(provedor, modelo)), pior, new Date());
  if (nivel === 'critico' && !opcoes.aceitaCotaAlta) {
    return `A cota está em ${Math.floor(pior.usado)}%. Confirme para gerar mesmo assim.`;
  }
  return null;
}

export const useGeradorStore = create<GeradorStore>()((set, get) => {
  /** Muda a cada pedido e ao cancelar: a resposta de um pedido velho é descartada. */
  let pedidoAtual = 0;

  return {
    fase: 'parado',
    inicio: null,
    erro: null,

    gerar: async (descricao, opcoes) => {
      if (get().fase !== 'parado') return false;
      const recusar = (erro: string) => {
        set({ fase: 'parado', inicio: null, erro });
        return false;
      };

      const { ia, favoritos } = useBibliotecaStore.getState();
      const provedor = ia.provedor;
      const modelo = provedor ? modeloParaGerar(ia, provedor) : null;
      if (!provedor || !modelo) return recusar('Escolha o provedor e o modelo em Configurações de IA.');
      const banco = useBancoStore.getState();
      if (banco.progresso) return recusar('Espere a leitura do banco terminar.');
      const itens = itensDaBiblioteca();
      const locais = agruparLocais(itens.filter((item) => item.categoria === 'mapas'));
      const candidatos = escolherCandidatos(descricao, locais, banco.leituras);
      if (candidatos.length === 0) return recusar('Nenhum local lido no banco. Leia alguns em Ler o banco.');

      const meu = ++pedidoAtual;
      const conferir = () => {
        if (meu !== pedidoAtual) throw new Cancelado();
      };
      set({ fase: 'pedindo', inicio: Date.now(), erro: null });
      const conexao = conexaoDe(ia, provedor);

      try {
        if (conexao === 'assinatura') {
          const recusa = await recusaDaAssinatura(provedor, modelo, opcoes);
          conferir();
          if (recusa) return recusar(recusa);
        }

        const opcoesPlano = { povoar: opcoes.povoar, decorar: opcoes.decorar };
        const itensProps = opcoes.decorar ? itens.filter((item) => item.categoria === 'props') : [];
        const vocabulario = vocabularioDeProps(itensProps);
        const resposta = await pedirIa(
          montarPedidoPlano(descricao, opcoesPlano, candidatos, vocabulario, provedor, modelo, conexao),
        );
        conferir();
        if (conexao === 'assinatura') {
          if (resposta.cota) useCotaStore.getState().receber(provedor, resposta.cota);
          else void useCotaStore.getState().atualizar(provedor);
        }
        const lido = lerRespostaPlano(resposta.texto, candidatos, opcoesPlano);
        if ('erro' in lido) return recusar(lido.erro);
        const { plano } = lido;
        set({ fase: 'montando' });

        const tokensDoBanco = itens.filter((item) => item.categoria === 'tokens');
        let genericos = 0;
        const imagens: ImagemDeToken[][] = [];
        for (const token of plano.tokens) {
          const achadas = escolherImagens(token, tokensDoBanco, favoritos);
          if (achadas.length > 0) {
            imagens.push(achadas.map(paraImagem));
          } else {
            genericos++;
            imagens.push([await garantirTokenGenerico(token.categoria, token.nome)]);
            conferir();
          }
        }

        // Prop sem imagem no banco fica de fora: não há prop genérico.
        const semImagem: string[] = [];
        const imagensProps = plano.props.map((prop) => {
          const achadas = escolherImagensDeProp(prop, itensProps, favoritos);
          if (achadas.length === 0) semImagem.push(prop.nome);
          return achadas.map(paraImagem);
        });

        const fundo = montarFundo(plano.leituras, plano.lado);
        const { mapa, avisos } = montarMapaGerado({
          nome: plano.nome,
          descricao: descricao.trim(),
          fundo,
          tokens: plano.tokens,
          imagens,
          props: plano.props,
          imagensProps,
        });
        conferir();
        // Não salvo: o resultado custou um pedido à IA, e trocar por outro mapa precisa perguntar.
        useMapaStore.getState().abrirMapa(mapa, null, { naoSalvo: true });

        const linhas = [
          primeiraLinha(mapa.tokens.length, mapa.props.length),
          ...plano.avisos,
          ...avisos,
        ];
        if (genericos > 0) {
          linhas.push(
            genericos === 1
              ? '1 token sem imagem no banco ficou com o token genérico.'
              : `${genericos} tokens sem imagem no banco ficaram com o token genérico.`,
          );
        }
        if (semImagem.length > 0) {
          linhas.push(
            semImagem.length === 1
              ? `1 prop sem imagem no banco ficou de fora: ${semImagem[0]}.`
              : `${semImagem.length} props sem imagem no banco ficaram de fora: ${semImagem.join(', ')}.`,
          );
        }
        useAvisoStore.getState().avisar('sucesso', linhas.join('\n'));
        set({ fase: 'parado', inicio: null, erro: null });
        return true;
      } catch (erro) {
        // Um pedido cancelado que falha depois não pode mexer no pedido que veio no lugar dele.
        if (erro instanceof Cancelado || meu !== pedidoAtual) return false;
        return recusar(eErroIa(erro) ? erro.mensagem : mensagemDe(erro));
      }
    },

    cancelar: () => {
      pedidoAtual++;
      set({ fase: 'parado', inicio: null, erro: null });
    },
  };
});
