/**
 * LABIELOS — Execução dos testes no Atlas
 * Módulo: scripts/testar-atlas.js
 * Objetivo: Executar os testes HTTP usando apenas bancos temporários.
 * Responsabilidades: Iniciar um processo Node de teste e ativar a configuração de isolamento.
 * Integração: O arquivo testes/api.test.js cria e remove seus próprios bancos de teste.
 * Tecnologias e conceitos: Processos filhos, variáveis de ambiente e códigos de saída.
 */

// Inicia os testes opcionais em outro processo, habilitando explicitamente os bancos temporários.
import { spawn } from 'node:child_process';
// Localiza api.test.js para o processo de teste, sem depender do diretório do terminal.
import { fileURLToPath } from 'node:url';
// URL separa caminho e parâmetros da requisição, em vez de comparar o endereço inteiro como texto.
const arquivoTeste = fileURLToPath(new URL("../testes/api.test.js", import.meta.url));
// O processo filho executa a suíte com a flag de Atlas; não troca o banco usado normalmente pelo sistema.
const processoFilho = spawn(process.execPath, ['--test', arquivoTeste], { stdio: 'inherit', env: { ...process.env, LABIELOS_TEST_ATLAS: 'true' } });
processoFilho.on('error', () => { 
  console.error('Não foi possível iniciar os testes.'); 
  process.exitCode = 1; 
});
processoFilho.on('exit', codigo => { 
  process.exitCode = codigo ?? 1; 
});
