/**
 * LABIELOS — Inicialização do servidor
 * Módulo: servidor.js
 * Objetivo: Iniciar e encerrar o servidor HTTP da aplicação.
 * Responsabilidades: Conectar o banco antes de escutar a porta e fechar recursos ao encerrar.
 * Integração: Reúne configuração, banco, rotas, HTTP e transações.
 * Tecnologias e conceitos: Node.js, eventos, Promise, sinais do processo e módulos ES.
 */

// Compara o arquivo executado com o módulo para iniciar a API apenas na execução direta.
import { pathToFileURL } from 'node:url';
// Usa ./configuracao.js para carregar configurações sem escrever no arquivo .env.
import { configuracao } from "./configuracao.js";
// Obtém o cliente e as referências às coleções, sem recriar os dados existentes.
import { conectarBanco } from "./banco.js";
// Usa ./utilitarios/http.js para implementar a camada HTTP manualmente, sem framework.
import { criarServidorHttp } from "./utilitarios/http.js";
// Usa ./rotas/indice.js para relacionar cada método e caminho HTTP ao controlador responsável.
import { rotas } from "./rotas/indice.js";
// Associa a conclusão da produção à mesma sessão de banco para manter estoque, demanda e impressora coerentes.
import { executarTransacao } from "./servicos/transacao.js";

/**
 * Colocar a API e o site no ar.
 * Processamento: Conecta o banco antes de escutar a porta e registra o encerramento.
 * @returns Servidor e função para encerrá-lo.
 * Falhas: Falha no banco, porta ocupada ou erro ao iniciar a escuta.
 */
export async function iniciarServidor() {
  // A função async retorna uma Promise; await pausa esta inicialização até o banco ficar disponível, sem parar todas as tarefas do Node.
  const conexao = await conectarBanco();
  // A mesma instância atende HTML/CSS/JS e /api; a configuração transaction entrega ao controlador a transação já existente.
  const servidor = criarServidorHttp(rotas, conexao.collections, { transaction: executarTransacao(conexao.client, conexao.database) });
  try {
    // Aguarda a abertura da porta antes de aceitar o início dos testes ou da operação HTTP.
    await new Promise((resolverPromise, rejeitarPromise) => { 
      servidor.once('error', rejeitarPromise); 
      // A escuta abre a porta HTTP; o evento de erro rejeita a Promise, por exemplo se a porta já estiver ocupada.
      servidor.listen(configuracao.port, configuracao.host, resolverPromise); 
    });
  // Se a porta falhar depois de conectar ao banco, fechamos o cliente para não deixar recursos abertos e relançamos a falha.
  } catch (erro) { 
    await conexao.client.close(); 
    throw erro; 
  }
  console.log(`[LABIELOS] http://${configuracao.host}:${servidor.address().port}/html/login.html — MongoDB conectado.`);
  let encerrando = false;
  /**
   * Encerrar os recursos da aplicação.
   * Processamento: Evita encerramento duplicado, para o HTTP e fecha o cliente MongoDB.
   * @returns Promise concluída após o encerramento.
   * Falhas: Falha no fechamento dos recursos.
   */
  const encerrar = async () => {
    if (encerrando) return; 
    encerrando = true;
    // Aguarda o encerramento HTTP para liberar as conexões usadas por esta instância.
    await new Promise(resolverPromise => servidor.close(resolverPromise)); 
    await conexao.client.close();
  };
  // SIGINT (Ctrl+C) e SIGTERM são sinais do processo; once registra o encerramento uma única vez por sinal.
  process.once('SIGINT', encerrar); 
  process.once('SIGTERM', encerrar);
  return { server: servidor, close: encerrar };
}
// Este teste distingue executar node servidor.js de importar iniciarServidor nos testes; importar não inicia a porta automaticamente.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  iniciarServidor().catch(erro => {
    // Não imprimir URI nem mensagens de driver que possam incluir credenciais.
    console.error('[LABIELOS] Falha ao iniciar:', erro.name, '— confira Node.js, MONGO_URI, rede e porta.'); 
    process.exitCode = 1;
  });
}
