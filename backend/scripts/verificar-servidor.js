/**
 * LABIELOS — Verificação do servidor
 * Módulo: scripts/verificar-servidor.js
 * Objetivo: Iniciar o servidor real, verificar GETs e encerrá-lo.
 * Responsabilidades: Testar arquivos públicos, saúde, bloqueio do .env e rota protegida sem cookie.
 * Integração: Usa servidor.js e o banco configurado apenas para conexão/leitura.
 * Tecnologias e conceitos: fetch, assert e finally para encerrar recursos mesmo em falha.
 */

// Inicia o servidor real, faz somente GETs públicos e o encerra.
// Confere as respostas públicas e os bloqueios de acesso observados na verificação HTTP.
import assert from 'node:assert/strict';
// Usa ../servidor.js para iniciar e encerrar o servidor HTTP da aplicação.
import { iniciarServidor as iniciar } from "../servidor.js";
const { server: servidor, close: encerrar } = await iniciar();
try {
  const urlBase = `http://127.0.0.1:${servidor.address().port}`;
  for (const [url, estadoHttp] of [['/api/health', 200], ['/html/login.html', 200], ['/js/api.js', 200], ['/css/style.css', 200], ['/backend/.env', 404], ['/api/me', 401]]) {
    // A verificação faz uma requisição HTTP ao servidor local; o perfil de banco é o configurado pelo cenário.
    const resposta = await fetch(urlBase + url); 
    await resposta.arrayBuffer();
    // Confere o status de cada GET; a URL identifica a consulta em caso de falha.
    assert.equal(resposta.status, estadoHttp, url); 
    console.log(`${url}: ${estadoHttp}`);
  }
  console.log('Servidor real e front-end estático verificados; nenhuma escrita no MongoDB.');
} finally { 
  await encerrar(); 
}
