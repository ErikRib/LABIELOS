/**
 * LABIELOS — Configuração
 * Módulo: configuracao.js
 * Objetivo: Carregar configurações sem escrever no arquivo .env.
 * Responsabilidades: Ler arquivos locais, respeitar a prioridade do processo e localizar o projeto.
 * Integração: Usado pelo banco, pelo servidor e pelos serviços.
 * Tecnologias e conceitos: Variáveis de ambiente, caminhos e leitura de arquivos.
 */

// Acesso a arquivos locais; aqui é usado para configuração, sem biblioteca extra.
import { existsSync, readFileSync } from 'node:fs';
// Interpreta o conteúdo do .env com parseEnv, sem uma dependência adicional.
import { parseEnv } from 'node:util';
// Localiza a raiz da aplicação a partir do endereço deste módulo.
import { fileURLToPath } from 'node:url';
// Resolve os caminhos de configuração, arquivos públicos e uploads.
import caminhos from 'node:path';

// A raiz é calculada a partir deste módulo; iniciar o programa por outra pasta não muda a localização do site e dos uploads.
export const raizProjeto = fileURLToPath(new URL('../', import.meta.url));
// Variáveis do processo têm prioridade; .env da raiz precede backend/.env.
// Primeiro lemos .env da raiz e depois backend/.env; o teste de undefined preserva valores já fornecidos ao processo.
for (const arquivo of [caminhos.join(raizProjeto, '.env'), caminhos.join(raizProjeto, 'backend', '.env')]) {
  if (existsSync(arquivo)) {
    for (const [chave, valor] of Object.entries(parseEnv(readFileSync(arquivo, 'utf8')))) {
      // A configuração vem do ambiente; valores já definidos no processo têm prioridade sobre os arquivos locais.
      if (process.env[chave] === undefined) process.env[chave] = valor;
    }
  }
}
export const configuracao = {
  // HOST define em quais interfaces o servidor escuta; o padrão local não publica o site em todas as interfaces da máquina.
  host: process.env.HOST || '127.0.0.1',
  // PORT vem como texto do ambiente e precisa ser convertido para número antes da escuta HTTP.
  port: Number(process.env.PORT || process.env.LABIELOS_PORT || 8000),
  // A string de conexão é sensível: fica somente no ambiente e nunca deve ser mostrada na interface ou em exemplos reais.
  mongoUri: process.env.MONGO_URI,
  // O padrão permanece labielos_db; ler este nome não cria ou recria o banco.
  database: process.env.MONGO_DB || 'labielos_db',
  // Se o front estiver em outra origem, cada endereço extra precisa ser declarado; não usamos origem curinga com cookies.
  origins: (process.env.CORS_ORIGINS || '').split(',').map(trecho => trecho.trim()).filter(Boolean),
  // Secure deve ser usado com HTTPS; em demonstração HTTP local, ele pode impedir o navegador de enviar o cookie.
  secureCookie: process.env.COOKIE_SECURE === 'true',
  // Esta opção preserva o modo acadêmico anterior; false impede devolver códigos de confirmação nas respostas.
  demoCodes: process.env.DEMO_CODES !== 'false',
  // O caminho dos uploads existentes permanece backend/uploads, independentemente dos nomes das pastas de código.
  uploadDir: caminhos.join(raizProjeto, 'backend', 'uploads'),
};
