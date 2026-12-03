/**
 * LABIELOS — Transação MongoDB
 * Módulo: servicos/transacao.js
 * Objetivo: Executar a conclusão da produção como um conjunto indivisível de operações.
 * Responsabilidades: Associar leituras/escritas à mesma sessão e encerrar a sessão ao terminar.
 * Integração: O servidor disponibiliza esta função ao controlador de solicitações.
 * Tecnologias e conceitos: Transação: ou todas as operações são confirmadas, ou nenhuma é mantida.
 */

// Reutiliza a lista de coleções da aplicação para montar as referências correspondentes neste módulo.
import { nomesColecoes } from "../banco.js";

// Somente as operações usadas na conclusão de produção. A sessão é explícita
// para que toda leitura/escrita desse fluxo participe da mesma transação.
/**
 * Preparar a execução atômica da conclusão.
 * Processamento: Abre uma sessão e injeta session nas operações usadas pelo fluxo.
 * @param cliente — cliente oficial MongoDB já conectado.
 * @param banco — referências às coleções ou banco MongoDB usado pelo chamador.
 * @returns Função assíncrona que devolve o resultado da ação confirmada.
 * Falhas: Falha da ação/conexão desfaz a transação; a sessão é encerrada no finally.
 */
export function executarTransacao(cliente, banco) {
  return async acao => {
    // Esta é uma sessão de banco para agrupar operações; ela é diferente da sessão de login guardada em cookie.
    const sessao = cliente.startSession();
    try {
      // O driver confirma todas as operações juntas; se alguma falhar, a transação é desfeita e pode ser repetida pelo driver.
      return await sessao.withTransaction(async () => {
        // Cada referência abaixo acrescenta a mesma opção session ao driver, para que as quatro operações participem da transação.
        const colecoesDaTransacao = Object.fromEntries(nomesColecoes.map(nome => {
          const colecao = banco.collection(nome);
          return [nome, {
              // Métodos do driver mantêm os nomes originais. Este wrapper repassa filtro/opções e acrescenta a sessão do banco.
              findOne: (filtro, opcoes = {}) => colecao.findOne(filtro, { ...opcoes, session: sessao }),
              updateOne: (filtro, atualizacao, opcoes = {}) => colecao.updateOne(filtro, atualizacao, { ...opcoes, session: sessao }),
              findOneAndUpdate: (filtro, atualizacao, opcoes = {}) => colecao.findOneAndUpdate(filtro, atualizacao, { ...opcoes, session: sessao }),
              countDocuments: (filtro, opcoes = {}) => colecao.countDocuments(filtro, { ...opcoes, session: sessao }),
            }];
        }));
        // O controlador executa sua conclusão com estas coleções; a Promise resultante é aguardada pelo withTransaction.
        return acao(colecoesDaTransacao);
      });
    } finally { 
      // Libera os recursos da sessão de banco, inclusive quando houve erro na operação.
      await sessao.endSession(); 
    }
  };
}
