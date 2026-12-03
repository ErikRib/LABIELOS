/**
 * LABIELOS — Verificação de banco
 * Módulo: scripts/verificar-banco.js
 * Objetivo: Verificar acesso ao banco com operações somente de leitura.
 * Responsabilidades: Conectar, executar ping, contar documentos e fechar o cliente.
 * Integração: Usa banco.js; é executado por npm run db:check.
 * Tecnologias e conceitos: async/await, consultas e tratamento de falhas sem revelar credenciais.
 */

// Obtém o cliente e as referências às coleções, sem recriar os dados existentes.
import { conectarBanco, nomesColecoes } from "../banco.js";
try {
  const { client: cliente, database: banco } = await conectarBanco();
  try {
    console.log('MongoDB: ping confirmado. Verificação somente de leitura.');
    // Confere os vínculos restantes antes de invalidar o acesso do membro.
    for (const nome of nomesColecoes) console.log(`${nome}: ${await banco.collection(nome).countDocuments({})}`);
  } finally { 
    await cliente.close(); 
  }
} catch (erro) { 
  console.error('Falha na conexão MongoDB:', erro.name, '(detalhes sensíveis omitidos)'); 
  process.exitCode = 1; 
}
