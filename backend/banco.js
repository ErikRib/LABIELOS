/**
 * LABIELOS — Banco de dados
 * Módulo: banco.js
 * Objetivo: Conectar a aplicação ao MongoDB configurado.
 * Responsabilidades: Criar o cliente, confirmar a conexão e obter referências às 12 coleções.
 * Integração: Entrega as coleções aos controladores; não cria dados na inicialização.
 * Tecnologias e conceitos: Driver oficial mongodb, BSON, Promise e async/await.
 */

// Abre a conexão com o Atlas e mantém o acesso às coleções usadas pelos controladores.
import { MongoClient } from 'mongodb';
// Usa ./configuracao.js para carregar configurações sem escrever no arquivo .env.
import { configuracao } from "./configuracao.js";

// São os nomes existentes no Atlas. Referenciar uma coleção pelo driver não apaga seus documentos nem modifica seu formato.
export const nomesColecoes = ['solicitacoes', 'materiais', 'impressoras', 'organizacoes',
  'fornecedores', 'usuarios', 'sessoes', 'memberships', 'contadores', 'codigos_recuperacao',
  'codigos_verificacao_cadastro', 'fotos_perfil'];

/**
 * Abrir a conexão com o MongoDB configurado.
 * Processamento: Cria MongoClient, aguarda a conexão e executa ping.
 * @returns Objeto com cliente, banco e referências às coleções.
 * Falhas: Configuração ausente, credenciais inválidas ou rede indisponível.
 */
export async function conectarBanco() {
  if (!configuracao.mongoUri) throw new Error('Configure MONGO_URI no arquivo backend/.env.');
  // O cliente do driver administra as conexões; a URI vem do ambiente e não é escrita no código.
  const cliente = new MongoClient(configuracao.mongoUri, { serverSelectionTimeoutMS: 10000 });
  try {
    // await espera a Promise de conexão: operações de banco só podem continuar depois dessa etapa.
    await cliente.connect();
    const banco = cliente.db(configuracao.database);
    // O ping confirma acesso ao servidor MongoDB sem inserir, atualizar ou excluir documentos.
    await banco.command({ ping: 1 });
    // As chaves client/database/collections são a interface interna já usada entre módulos; os valores locais têm nomes em português.
    return { client: cliente, database: banco, collections: Object.fromEntries(nomesColecoes.map(nomeColecao => [nomeColecao, banco.collection(nomeColecao)])) };
  } catch (erro) { 
    await cliente.close(); 
    throw erro; 
  }
}
