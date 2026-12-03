/**
 * LABIELOS — Índices do MongoDB
 * Módulo: scripts/criar-indices.js
 * Objetivo: Criar ou confirmar os índices previstos no contrato existente.
 * Responsabilidades: Definir unicidade, acelerar consultas e permitir expiração automática por TTL.
 * Integração: É uma ferramenta manual; não é chamada ao iniciar o servidor.
 * Tecnologias e conceitos: Índices, filtros parciais e TTL; não apaga nem recria coleções.
 */

// Obtém o cliente e as referências às coleções, sem recriar os dados existentes.
import { conectarBanco } from "../banco.js";
const { client: cliente, collections: colecoes } = await conectarBanco();
try {
  // Confirma um índice para acelerar consultas, impor unicidade ou expirar registros, conforme as opções declaradas.
  await colecoes.usuarios.createIndex({ email: 1 }, { unique: true });
  // Confirma um índice para acelerar consultas, impor unicidade ou expirar registros, conforme as opções declaradas.
  await colecoes.organizacoes.createIndex({ cnpj: 1 }, { unique: true, partialFilterExpression: { status: 'active' } });
  // Confirma um índice para acelerar consultas, impor unicidade ou expirar registros, conforme as opções declaradas.
  await colecoes.memberships.createIndex({ user_id: 1 }); 
  // Confirma um índice para acelerar consultas, impor unicidade ou expirar registros, conforme as opções declaradas.
  await colecoes.memberships.createIndex({ org_id: 1 });
  // Confirma um índice para acelerar consultas, impor unicidade ou expirar registros, conforme as opções declaradas.
  await colecoes.solicitacoes.createIndex({ protocolo: 1 }, { unique: true });
  // Confirma um índice para acelerar consultas, impor unicidade ou expirar registros, conforme as opções declaradas.
  for (const chave of ['requerente_org_id', 'atribuido_org_id']) await colecoes.solicitacoes.createIndex({ [chave]: 1 });
  // Confirma um índice para acelerar consultas, impor unicidade ou expirar registros, conforme as opções declaradas.
  for (const nome of ['materiais', 'impressoras']) await colecoes[nome].createIndex({ org_id: 1 });
  // Confirma um índice para acelerar consultas, impor unicidade ou expirar registros, conforme as opções declaradas.
  for (const nome of ['sessoes', 'codigos_recuperacao', 'codigos_verificacao_cadastro']) await colecoes[nome].createIndex({ expira_em: 1 }, { expireAfterSeconds: 0 });
  console.log('Índices confirmados. Nenhuma coleção foi apagada ou recriada.');
} finally { 
  await cliente.close(); 
}
