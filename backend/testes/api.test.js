/**
 * LABIELOS — Testes HTTP e contrato
 * Módulo: testes/api.test.js
 * Objetivo: Verificar as rotas em um servidor local com dados descartáveis.
 * Responsabilidades: Preparar cenários, enviar requisições, validar estados e conferir Postman.
 * Integração: Normalmente usa banco-memoria.js; com flag explícita usa bancos temporários Atlas.
 * Tecnologias e conceitos: node:test, assert, fetch, cookies, FormData, isolamento e limpeza.
 */

// Executa os cenários HTTP e registra a limpeza dos recursos usados por cada teste.
import test from 'node:test';
// Confere status, dados, permissões e cobertura dos endpoints em cada cenário.
import assert from 'node:assert/strict';
// Gerencia os diretórios temporários dos cenários e lê os artefatos usados no teste de contrato.
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
// Localiza a pasta temporária para isolar os uploads feitos pelos testes.
import { tmpdir } from 'node:os';
// Monta caminhos compatíveis com Windows e outros sistemas; evita concatenar separadores manualmente.
import caminhos from 'node:path';
// Reconstrói IDs BSON para conferir os documentos de material usados nos cenários.
import { ObjectId } from 'mongodb';
// Usa ../utilitarios/http.js para implementar a camada HTTP manualmente, sem framework.
import { criarServidorHttp } from "../utilitarios/http.js";
// Usa ../rotas/indice.js para relacionar cada método e caminho HTTP ao controlador responsável.
import { rotas } from "../rotas/indice.js";
// Obtém o cliente e as referências às coleções, sem recriar os dados existentes.
import { criarBancoMemoria, transacaoMemoria } from "./banco-memoria.js";
// Obtém o cliente e as referências às coleções, sem recriar os dados existentes.
import { conectarBanco, nomesColecoes } from "../banco.js";
// Associa a conclusão da produção à mesma sessão de banco para manter estoque, demanda e impressora coerentes.
import { executarTransacao } from "../servicos/transacao.js";
// Identifica os bancos descartáveis utilizados apenas nos testes opcionais de Atlas.
import { randomUUID } from 'node:crypto';
import { resumirTokenSessao } from '../servicos/autenticacao.js';
// Confere a sintaxe dos scripts de teste do Postman sem executá-los.
import { Script } from 'node:vm';

/**
 * Preparar o ambiente isolado de um teste HTTP.
 * Processamento: Cria banco simulado ou temporário Atlas, diretório e servidor; registra limpeza.
 * @param contextoTeste — contexto nativo de teste que registra limpeza e verificações.
 * @param opcoes — opções adicionais da operação.
 * @returns Funções auxiliares, banco e registros de cobertura do cenário.
 * Falhas: Conexão/porta/arquivo indisponível ou falha na limpeza do banco temporário.
 */
async function prepararCenario(contextoTeste, opcoes = {}) {
  let colecoes, transacao, limparBancoTeste = async () => {};
  // Sem essa flag usamos memória. Com a flag, cada cenário cria um banco descartável separado do banco normal.
  if (process.env.LABIELOS_TEST_ATLAS === 'true') {
    const conexao = await conectarBanco();
    // O tier Atlas deste projeto limita nomes de banco a 38 bytes.
    // O prefixo e o sufixo aleatório identificam exclusivamente o banco criado pelo teste; o tamanho respeita o limite do Atlas usado.
    const nome = `labielos_migration_test_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
    const banco = conexao.client.db(nome);
    colecoes = Object.fromEntries(nomesColecoes.map(quantidadeItens => [quantidadeItens, banco.collection(quantidadeItens)]));
    transacao = executarTransacao(conexao.client, banco);
    limparBancoTeste = async () => {
      // Só remover o banco descartável criado por ESTA instância de teste.
      
      assert.match(nome, /^labielos_migration_test_[a-f0-9]{12}$/);
      
      // Antes da limpeza, confirmamos que o banco descartável não é o banco configurado normalmente.
      assert.notEqual(nome, conexao.database.databaseName);
      try { 
        // A limpeza se limita ao banco temporário criado por este teste, após conferir nome/prefixo e diferença do banco original.
        await banco.dropDatabase(); 
      } finally { 
        await conexao.client.close(); 
      }
    };
    contextoTeste.diagnostic(`Atlas real em banco isolado: ${nome}`);
  } else { 
    colecoes = criarBancoMemoria(); 
    transacao = transacaoMemoria(colecoes); 
  }
  const diretorio = await mkdtemp(caminhos.join(tmpdir(), 'labielos-test-'));
  const servidor = criarServidorHttp(rotas, colecoes, { uploadDir: diretorio, demoCodes: true, sendEmail: async () => false, origins: ['http://front.test'], transaction: transacao, ...opcoes });
  // Aguarda a abertura da porta antes de aceitar o início dos testes ou da operação HTTP.
  await new Promise(resolverPromise => servidor.listen(0, '127.0.0.1', resolverPromise));
  // Registra a limpeza do cenário para encerrar servidor, arquivos temporários e, quando criado, o banco descartável.
  contextoTeste.after(async () => {
    try { 
      // Aguarda o encerramento HTTP para liberar as conexões usadas por esta instância.
      await new Promise(resolverPromise => { 
        servidor.closeAllConnections(); 
        servidor.close(resolverPromise); 
      }); 
    }
    finally { 
      try { 
        await rm(diretorio, { recursive: true, force: true }); 
      } finally { 
        await limparBancoTeste(); 
      } 
    }
  });
  const urlBase = `http://127.0.0.1:${servidor.address().port}`, rotasCobertas = new Set(), exemplos = {};
  let totalRequisicoes = 0;
  /**
   * Enviar uma chamada HTTP de teste.
   * Processamento: Monta headers/corpo/cookie, confere status e registra cobertura.
   * @param metodo — verbo HTTP que define a operação.
   * @param url — endereço HTTP usado pela operação.
   * @param corpo — objeto JSON ou FormData a enviar no teste, quando houver.
   * @param sessao — token do cookie de login usado pela requisição de teste.
   * @param valorEsperado — código HTTP que esta chamada deve produzir no cenário.
   * @param opcoesExtras — restrições adicionais da regra.
   * @returns Resposta, dados lidos e cookie de sessão.
   * Falhas: A asserção falha se o status observado divergir do esperado.
   */
  async function enviarRequisicao(metodo, url, corpo, sessao, valorEsperado = 200, opcoesExtras = {}) {
    const cabecalhos = { ...(sessao ? { Cookie: `labielos_session=${sessao}` } : {}), ...opcoesExtras };
    if (corpo !== undefined && !(corpo instanceof FormData)) cabecalhos['Content-Type'] = 'application/json';
    // Serializa os dados do cenário ou confere as variáveis dos artefatos de teste.
    const resposta = await fetch(urlBase + url, { method: metodo, headers: cabecalhos, ...(corpo !== undefined ? { body: corpo instanceof FormData ? corpo : JSON.stringify(corpo) } : {}) });
    const texto = await resposta.text();
    // Confere o status da chamada; a mensagem de falha identifica o método, a URL e o corpo recebido.
    assert.equal(resposta.status, valorEsperado, `${metodo} ${url}: ${texto}`);
    const rota = rotas.find(requisitar => requisitar.method === metodo && requisitar.path.split('/').length === url.split('?')[0].split('/').length && requisitar.path.split('/').every((sessaoSolicitante, indice) => sessaoSolicitante.startsWith(':') || sessaoSolicitante === url.split('?')[0].split('/')[indice]));
    totalRequisicoes++;
    if (rota && resposta.ok) {
      const chave = `${metodo} ${rota.path}`; 
      rotasCobertas.add(chave);
      // Interpreta a resposta ou o artefato JSON utilizado na verificação do contrato.
      if (!(chave in exemplos)) exemplos[chave] = resposta.headers.get('content-type')?.includes('application/json') ? JSON.parse(texto) : resposta.status === 204 ? null : '[conteúdo binário ou arquivo]';
    }
    // Interpreta a resposta ou o artefato JSON utilizado na verificação do contrato.
    return { response: resposta, data: texto && resposta.headers.get('content-type')?.includes('application/json') ? JSON.parse(texto) : texto, session: /labielos_session=([^;]*)/.exec(resposta.headers.get('set-cookie') || '')?.[1] };
  }
  let quantidade = 0;
  /**
   * Preparar uma conta fictícia para o cenário.
   * Processamento: Executa confirmação e cadastro por HTTP no banco isolado escolhido pelo teste.
   * @param tipo — tipo de organização ou de informação exigido.
   * @param existente — ID de organização a que a conta fictícia pretende ingressar; se ausente, cria uma nova.
   * @param senha — senha recebida, utilizada apenas no cálculo/verificação do hash.
   * @returns Conta, vínculo e sessão de teste.
   * Falhas: Falha de asserção se a API não cumprir o contrato.
   */
  async function cadastrar(tipo, existente, senha = 'Senha12345') {
    const quantidadeItens = ++quantidade, email = `pessoa${quantidadeItens}@example.test`;
    const codigo = (await enviarRequisicao('POST', '/api/auth/email/verify/start', { email })).data.codigo;
    await enviarRequisicao('POST', '/api/auth/email/verify/confirm', { email, codigo: codigo });
    const corpo = { nome: 'Pessoa', sobrenome: String(quantidadeItens), email, senha: senha, tipo: tipo, vinculo: existente ? 'existente' : 'nova', termos: true, verificacao_codigo: codigo, organizacao_id: existente, justificativa: 'Participar do projeto', nome_organizacao: `Org ${quantidadeItens}`, cnpj: String(quantidadeItens).padStart(14, '0'), email_institucional: email, telefone_institucional: '11999999999', cargo: 'Coordenador', ...(tipo === 'fabricante' ? { endereco: { cep: '09580000', logradouro: 'Rua Um', numero: '1', bairro: 'Centro', cidade: 'São Caetano', uf: 'SP' } } : {}) };
    const criado = await enviarRequisicao('POST', '/api/auth/register', corpo, null, 201);
    // Consulta contas em usuarios e vínculos em memberships com as condições da operação; a ausência do documento é tratada pelo controlador.
    const usuarioAtualBanco = await colecoes.usuarios.findOne({ email }), registroVinculo = await colecoes.memberships.findOne({ user_id: usuarioAtualBanco._id });
    return { email, password: senha, session: criado.session, user: usuarioAtualBanco, member: registroVinculo, orgId: String(registroVinculo.org_id) };
  }
  // Registra a limpeza do cenário para encerrar servidor, arquivos temporários e, quando criado, o banco descartável.
  contextoTeste.after(() => contextoTeste.diagnostic(`${totalRequisicoes} requisições HTTP verificadas; ${rotasCobertas.size} rotas com sucesso.`));
  return { db: colecoes, base: urlBase, request: enviarRequisicao, register: cadastrar, covered: rotasCobertas, examples: exemplos };
}
test('HTTP: todas as 54 rotas e fluxo completo em banco de teste isolado', async contextoTeste => {
  const { db: colecoes, request: requisitar, register: cadastrar, covered: rotasCobertas, examples: exemplos } = await prepararCenario(contextoTeste, { sendEmail: async mensagem => mensagem.subject.startsWith('[Contato LABIELOS]') });
  await requisitar('GET', '/api/health');
  const solicitante = await cadastrar('organizacao'), fabricante = await cadastrar('fabricante');
  const sessaoSolicitante = solicitante.session, sessaoFabricante = fabricante.session;
  await requisitar('POST', '/api/auth/login', { email: solicitante.email, senha: solicitante.password, lembrar: true });
  const perfil = (await requisitar('GET', '/api/me', undefined, sessaoSolicitante)).data;
  
  assert.equal(perfil.user.email, solicitante.email); 
  
  assert.equal(perfil.memberships[0].role, 'admin');
  await requisitar('PATCH', '/api/me', { nome: 'Nome novo', telefone: '11988888888' }, sessaoSolicitante);
  await requisitar('PATCH', `/api/me/memberships/${solicitante.member._id}/cargo`, { cargo: 'Diretor' }, sessaoSolicitante);
  const foto = new FormData(); 
  // Prepara bytes de imagem fictícia para conferir o upload e a resposta da foto de perfil.
  foto.append('photo', new Blob([Buffer.from([137, 80, 78, 71, 0, 255])], { type: 'image/png' }), 'foto.png');
  await requisitar('POST', '/api/me/photo', foto, sessaoSolicitante); 
  const imagem = await requisitar('GET', '/api/me/photo', undefined, sessaoSolicitante); 
  
  assert.equal(imagem.response.headers.get('content-type'), 'image/png');
  await requisitar('GET', '/api/organizations?tipo=fabricante&q=Org');
  await requisitar('GET', `/api/organizations/${fabricante.orgId}`, undefined, sessaoFabricante);
  await requisitar('PATCH', `/api/organizations/${fabricante.orgId}`, { nome: 'Fabricante renomeado' }, sessaoFabricante);
  const listarEnderecos = (await requisitar('GET', '/api/organizacao/enderecos', undefined, sessaoFabricante)).data;
  const pendentes = await cadastrar('fabricante', fabricante.orgId);
  await requisitar('POST', '/api/auth/login', { email: pendentes.email, senha: pendentes.password }, null, 403);
  const listaPedidos = (await requisitar('GET', `/api/organizations/${fabricante.orgId}/requests`, undefined, sessaoFabricante)).data; 
  
  assert.equal(listaPedidos.length, 1);
  await requisitar('POST', `/api/organizations/${fabricante.orgId}/requests/${pendentes.member._id}`, { approve: true }, sessaoFabricante);
  const sessaoAprovada = (await requisitar('POST', '/api/auth/login', { email: pendentes.email, senha: pendentes.password })).session;
  await requisitar('GET', `/api/organizations/${fabricante.orgId}/members`, undefined, sessaoFabricante);
  await requisitar('PATCH', `/api/organizations/${fabricante.orgId}/members/${pendentes.member._id}`, { role: 'admin' }, sessaoFabricante);
  await requisitar('DELETE', `/api/organizations/${fabricante.orgId}/members/${pendentes.member._id}`, undefined, sessaoFabricante, 204);
  await requisitar('GET', '/api/me', undefined, sessaoAprovada, 401);
  const material = (await requisitar('POST', '/api/materiais', { material: 'PLA', tipo: 'Filamento', quantidade: 5, unidade: 'kg', estoque_minimo: 1 }, sessaoFabricante, 201)).data;
  await requisitar('PATCH', `/api/materiais/${material.id}`, { cor: 'Branco' }, sessaoFabricante);
  await requisitar('GET', '/api/materiais', undefined, sessaoSolicitante);
  const impressora = (await requisitar('POST', '/api/impressoras', { nome: 'Impressora 1', tecnologia: 'FDM' }, sessaoFabricante, 201)).data;
  await requisitar('PATCH', `/api/impressoras/${impressora.id}`, { largura_mm: 200 }, sessaoFabricante);
  await requisitar('GET', '/api/impressoras', undefined, sessaoFabricante); 
  await requisitar('GET', '/api/parceiros', undefined, sessaoSolicitante);
  const dados = { solicitacao: 'Prótese de teste', prioridade: 'Alta', categoria: 'Prótese', descricao: 'Peça para validar a API.' };
  const formulario = new FormData(); 
  for (const [chaveCampo, valorAtualItem] of Object.entries(dados)) formulario.append(chaveCampo, valorAtualItem);
  const stl = 'solid teste\nendsolid teste'; 
  formulario.append('arquivo3d', new Blob([stl]), 'teste.stl');
  const criado = (await requisitar('POST', '/api/solicitacoes', formulario, sessaoSolicitante, 201)).data;
  
  assert.equal(criado.protocolo, '#0001'); 
  
  assert.equal(criado.status, 'Aberta');
  const urlSolicitacao = `/api/solicitacoes/${encodeURIComponent(criado.protocolo)}`;
  await requisitar('GET', '/api/solicitacoes', undefined, sessaoSolicitante); 
  await requisitar('GET', '/api/fila', undefined, sessaoFabricante);
  await requisitar('GET', urlSolicitacao, undefined, sessaoFabricante); 
  await requisitar('PATCH', urlSolicitacao, { descricao: 'Descrição atualizada', status: 'Concluída' }, sessaoSolicitante);
  
  assert.equal((await requisitar('GET', urlSolicitacao, undefined, sessaoSolicitante)).data.status, 'Aberta');
  
  assert.equal((await requisitar('GET', `${urlSolicitacao}/arquivo3d`, undefined, sessaoFabricante)).data, stl);
  await requisitar('POST', `${urlSolicitacao}/historico`, { mensagem: 'Comentário teste' }, sessaoSolicitante);
  const anexo = new FormData(); 
  anexo.append('mensagem', 'Anexo'); 
  anexo.append('arquivo', new Blob(['%PDF-anexo']), '../../teste.pdf'); 
  const eventoAnexo = (await requisitar('POST', `${urlSolicitacao}/historico`, anexo, sessaoFabricante)).data;
  assert.equal(eventoAnexo.anexo.nome, 'teste.pdf');
  const anexoInvalido = new FormData(); 
  anexoInvalido.append('arquivo', new Blob(['x']), 'teste.exe'); 
  await requisitar('POST', `${urlSolicitacao}/historico`, anexoInvalido, sessaoFabricante, 422);
  const eventosHistorico = (await requisitar('GET', `${urlSolicitacao}/historico`, undefined, sessaoSolicitante)).data;
  assert.equal((await requisitar('GET', eventosHistorico.find(evento => evento.anexo).anexo.url, undefined, sessaoSolicitante)).data, '%PDF-anexo');
  await requisitar('POST', `${urlSolicitacao}/aceitar`, undefined, sessaoFabricante); 
  await requisitar('POST', `${urlSolicitacao}/aceitar`, undefined, sessaoFabricante, 409);
  await requisitar('POST', `${urlSolicitacao}/devolver`, undefined, sessaoFabricante); 
  await requisitar('POST', `${urlSolicitacao}/aceitar`, undefined, sessaoFabricante);
  await requisitar('POST', `${urlSolicitacao}/iniciar-producao`, { impressora_id: impressora.id, origem_material: 'solicitante', especificacao: 'PLA branco', endereco_id: listarEnderecos[0].id }, sessaoFabricante);
  await requisitar('POST', `${urlSolicitacao}/material-recebido`, undefined, sessaoFabricante);
  await requisitar('POST', `${urlSolicitacao}/concluir-producao`, { instrucoes: 'Retirar na recepção' }, sessaoFabricante);
  await requisitar('POST', `${urlSolicitacao}/reprovar`, { motivo: 'Ajustar as medidas da peça recebida.' }, sessaoSolicitante);
  await requisitar('POST', `${urlSolicitacao}/concluir-producao`, {}, sessaoFabricante); 
  await requisitar('POST', `${urlSolicitacao}/aprovar`, undefined, sessaoSolicitante);
  await requisitar('POST', `${urlSolicitacao}/aprovar`, undefined, sessaoSolicitante, 409);
  const segundaSolicitacao = (await requisitar('POST', '/api/solicitacoes', dados, sessaoSolicitante, 201)).data, urlSegundaSolicitacao = `/api/solicitacoes/${encodeURIComponent(segundaSolicitacao.protocolo)}`;
  await requisitar('POST', `${urlSegundaSolicitacao}/aceitar`, undefined, sessaoFabricante);
  await requisitar('POST', `${urlSegundaSolicitacao}/iniciar-producao`, { impressora_id: impressora.id, origem_material: 'doacao', material_id: material.id }, sessaoFabricante);
  await requisitar('POST', `${urlSegundaSolicitacao}/concluir-producao`, { quantidade_usada: 50 }, sessaoFabricante, 422);
  // Consulta materiais de doação em materiais com as condições da operação; a ausência do documento é tratada pelo controlador.
  assert.equal((await colecoes.materiais.findOne({ _id: new ObjectId(material.id) })).quantidade, 5);
  await requisitar('POST', `${urlSegundaSolicitacao}/concluir-producao`, { quantidade_usada: 0.5 }, sessaoFabricante);
  // Consulta materiais de doação em materiais com as condições da operação; a ausência do documento é tratada pelo controlador.
  assert.equal((await colecoes.materiais.findOne({ _id: new ObjectId(material.id) })).quantidade, 4.5);
  await requisitar('POST', `${urlSegundaSolicitacao}/concluir-producao`, { quantidade_usada: 0.5 }, sessaoFabricante, 409);
  await requisitar('POST', `${urlSegundaSolicitacao}/aprovar`, undefined, sessaoSolicitante);
  await requisitar('DELETE', `/api/materiais/${material.id}`, undefined, sessaoFabricante, 204); 
  await requisitar('DELETE', `/api/impressoras/${impressora.id}`, undefined, sessaoFabricante, 204);
  const valorAnterior = process.env.CONTATO_EMAIL; 
  process.env.CONTATO_EMAIL = 'contato@example.test';
  try {
    // Transporte de teste injetado; nenhum e-mail real é enviado.
    await requisitar('POST', '/api/contato', { primeiroNome: 'Teste', segundoNome: 'API', email: 'teste@example.test', assunto: 'Teste', mensagem: 'Mensagem' });
  } finally { 
    if (valorAnterior === undefined) delete process.env.CONTATO_EMAIL; else process.env.CONTATO_EMAIL = valorAnterior; 
  }
  await requisitar('POST', '/api/me/email/start', { novo_email: 'novo@example.test', senha_atual: solicitante.password }, sessaoSolicitante);
  // Consulta contas em usuarios com as condições da operação; a ausência do documento é tratada pelo controlador.
  const usuarioAtualBanco = await colecoes.usuarios.findOne({ _id: solicitante.user._id });
  await requisitar('POST', '/api/me/email/confirm', { codigo: usuarioAtualBanco.pendente_codigo_email }, sessaoSolicitante);
  await requisitar('GET', '/api/me', undefined, sessaoSolicitante, 401);
  const novaSessao = (await requisitar('POST', '/api/auth/login', { email: 'novo@example.test', senha: solicitante.password })).session;
  await requisitar('POST', '/api/me/password', { senha_atual: solicitante.password, nova_senha: 'OutraSenha123' }, novaSessao);
  const recuperacao = (await requisitar('POST', '/api/auth/password/forgot', { email: 'novo@example.test' })).data;
  await requisitar('POST', '/api/auth/password/verify', { email: 'novo@example.test', codigo: recuperacao.codigo });
  await requisitar('POST', '/api/auth/password/reset', { email: 'novo@example.test', codigo: recuperacao.codigo, nova_senha: 'SenhaFinal123' });
  const sessaoFinal = (await requisitar('POST', '/api/auth/login', { email: 'novo@example.test', senha: 'SenhaFinal123' })).session;
  await requisitar('DELETE', '/api/me', undefined, sessaoFinal, 409);
  await requisitar('DELETE', `/api/organizations/${solicitante.orgId}`, undefined, sessaoFinal, 204);
  const sessaoSemVinculo = (await requisitar('POST', '/api/auth/login', { email: 'novo@example.test', senha: 'SenhaFinal123' })).session;
  await requisitar('DELETE', '/api/me', undefined, sessaoSemVinculo, 204);
  await requisitar('POST', '/api/auth/logout', undefined, sessaoFabricante);
  // Compara a cobertura do cenário com a tabela de rotas para detectar endpoints não exercitados.
  assert.deepEqual([...rotasCobertas].sort(), rotas.map(elementoAtual => `${elementoAtual.method} ${elementoAtual.path}`).sort());
  // Serializa os dados do cenário ou confere as variáveis dos artefatos de teste.
  if (process.env.LABIELOS_RECORD_EXAMPLES === 'true') await writeFile(new URL('../../docs/exemplos-api.json', import.meta.url), JSON.stringify(exemplos, null, 2) + '\n');
});
test('Contato: resposta 200 com transporte de e-mail injetado', async contextoTeste => {
  const { request: enviarRequisicao } = await prepararCenario(contextoTeste, { sendEmail: async mensagem => { 
      
      assert.equal(mensagem.replyTo, 'teste@example.test'); 
      return true; 
    } });
  const valorAnterior = process.env.CONTATO_EMAIL; 
  process.env.CONTATO_EMAIL = 'contato@example.test';
  try { 
    await enviarRequisicao('POST', '/api/contato', { primeiroNome: 'Teste', segundoNome: 'API', email: 'teste@example.test', assunto: 'Teste', mensagem: 'Mensagem de teste' }); 
  }
  finally { 
    if (valorAnterior === undefined) delete process.env.CONTATO_EMAIL; else process.env.CONTATO_EMAIL = valorAnterior; 
  }
});
test('HTTP: segurança, erros, CORS, uploads e isolamento por organização', async contextoTeste => {
  const { request: requisitar, register: cadastrar, base: urlBase, db: colecoes } = await prepararCenario(contextoTeste);
  await requisitar('GET', '/api/me', undefined, null, 401); 
  await requisitar('GET', '/api/inexistente', undefined, null, 404);
  await requisitar('PUT', '/api/health', undefined, null, 405);
  await requisitar('OPTIONS', '/api/health', undefined, null, 204, { Origin: 'http://front.test' });
  await requisitar('GET', '/api/health', undefined, null, 403, { Origin: 'http://malicioso.test' });
  for (const arquivo of ['/backend/.env', "/backend/servidor.js", '/backend/uploads/arquivos3d/teste.stl', '/package.json', '/node_modules/mongodb/package.json', '/.env']) await requisitar('GET', arquivo, undefined, null, 404);
  const html = await requisitar('GET', '/html/login.html'); 
  
  assert.match(html.data, /<html/i);
  // A verificação faz uma requisição HTTP ao servidor local; o perfil de banco é o configurado pelo cenário.
  const invalido = await fetch(urlBase + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' }); 
  
  assert.equal(invalido.status, 400);
  await requisitar('POST', '/api/auth/login', { email: { $ne: null }, senha: '' }, null, 422);
  await requisitar('POST', '/api/auth/email/verify/confirm', { email: 'a@example.test', codigo: '000000' }, null, 400);
  const solicitante = await cadastrar('organizacao'), outraOrganizacao = await cadastrar('organizacao'), fabricante = await cadastrar('fabricante');
  await requisitar('GET', '/api/impressoras', undefined, solicitante.session, 403);
  await requisitar('GET', `/api/organizations/${fabricante.orgId}`, undefined, solicitante.session, 403);
  await requisitar('PATCH', `/api/me/memberships/${fabricante.member._id}/cargo`, { cargo: 'Invasor' }, solicitante.session, 404);
  const dados = { solicitacao: 'Teste', prioridade: 'Alta', categoria: 'Teste', descricao: 'Descrição' };
  await requisitar('POST', '/api/solicitacoes', { ...dados, prazo: '31/02/2030' }, solicitante.session, 422);
  await requisitar('POST', '/api/solicitacoes', { ...dados, prazo: '01/01/2000' }, solicitante.session, 422);
  const dadosValidados = (await requisitar('POST', '/api/solicitacoes', dados, solicitante.session, 201)).data, urlSolicitacao = `/api/solicitacoes/${encodeURIComponent(dadosValidados.protocolo)}`;
  await requisitar('GET', urlSolicitacao, undefined, outraOrganizacao.session, 404); 
  await requisitar('GET', `${urlSolicitacao}/arquivo3d`, undefined, solicitante.session, 404);
  await requisitar('DELETE', `/api/organizations/${solicitante.orgId}`, undefined, solicitante.session, 409);
  const formulario = new FormData(); 
  for (const [chaveCampo, valorAtualItem] of Object.entries(dados)) formulario.append(chaveCampo, valorAtualItem); 
  formulario.append('arquivo3d', new Blob(['x']), 'arquivo.exe');
  await requisitar('POST', '/api/solicitacoes', formulario, solicitante.session, 422);
  await requisitar('PATCH', `/api/organizations/${fabricante.orgId}/members/${fabricante.member._id}`, { role: 'member' }, fabricante.session, 400);
  // Duas aceitações concorrentes: somente uma pode vencer.
  // Duas requisições concorrentes disputam a mesma solicitação; a regra correta permite um 200 e recusa a segunda com 409.
  const resultados = await Promise.all([1, 2].map(() => fetch(urlBase + urlSolicitacao + '/aceitar', { method: 'POST', headers: { Cookie: `labielos_session=${fabricante.session}` } })));
  
  assert.deepEqual(resultados.map(elementoAtual => elementoAtual.status).sort(), [200, 409]);
  const recuperacao = (await requisitar('POST', '/api/auth/password/forgot', { email: solicitante.email })).data;
  await requisitar('POST', '/api/auth/password/reset', { email: solicitante.email, codigo: recuperacao.codigo, nova_senha: 'SenhaSegura123' }, null, 400);
  // Atualiza códigos de recuperação em codigos_recuperacao apenas nos campos definidos nesta operação.
  await colecoes.codigos_recuperacao.updateOne({ _id: solicitante.email }, { $set: { expira_em: new Date(0) } });
  await requisitar('POST', '/api/auth/password/verify', { email: solicitante.email, codigo: recuperacao.codigo }, null, 400);
});
test('Sessões novas: persistir hash, recusar uso do hash como cookie e revogar no logout', async contextoTeste => {
  const { db: colecoes, register: cadastrar, request: requisitar } = await prepararCenario(contextoTeste);
  const conta = await cadastrar('organizacao');
  const identificador = resumirTokenSessao(conta.session);
  assert.notEqual(identificador, conta.session);
  assert.match(identificador, /^sha256:[a-f0-9]{64}$/);
  assert.equal(await colecoes.sessoes.findOne({ _id: conta.session }), null);
  const registro = await colecoes.sessoes.findOne({ _id: identificador });
  assert.ok(registro);
  assert.equal(String(registro.user_id), String(conta.user._id));
  assert.ok(registro.expira_em instanceof Date);
  await requisitar('GET', '/api/me', undefined, conta.session);
  // Conhecer o identificador persistido não deve permitir autenticar pelo cookie.
  await requisitar('GET', '/api/me', undefined, identificador, 401);
  await requisitar('POST', '/api/auth/logout', undefined, conta.session);
  assert.equal(await colecoes.sessoes.findOne({ _id: identificador }), null);
  await requisitar('GET', '/api/me', undefined, conta.session, 401);
});

test('Sessões legadas: manter acesso/expiração e permitir logout sem migrar documentos', async contextoTeste => {
  const { db: colecoes, register: cadastrar, request: requisitar } = await prepararCenario(contextoTeste);
  const conta = await cadastrar('organizacao');
  // Dados exclusivamente do cenário isolado; nenhum token real é usado.
  const tokenLegado = 'L'.repeat(43);
  await colecoes.sessoes.insertOne({ _id: tokenLegado, user_id: conta.user._id,
    criado_em: new Date(), expira_em: new Date(Date.now() + 60000) });
  await requisitar('GET', '/api/me', undefined, tokenLegado);
  assert.ok(await colecoes.sessoes.findOne({ _id: tokenLegado }));
  assert.equal(await colecoes.sessoes.findOne({ _id: resumirTokenSessao(tokenLegado) }), null);
  await colecoes.sessoes.updateOne({ _id: tokenLegado }, { $set: { expira_em: new Date(0) } });
  await requisitar('GET', '/api/me', undefined, tokenLegado, 401);
  await requisitar('POST', '/api/auth/logout', undefined, tokenLegado);
  assert.equal(await colecoes.sessoes.findOne({ _id: tokenLegado }), null);
});

test('Contrato: rotas Python, Node e Postman correspondem', async () => {
  // Interpreta a resposta ou o artefato JSON utilizado na verificação do contrato.
  const referenciaAnterior = JSON.parse((await readFile(new URL('../../docs/rotas-python-referencia.json', import.meta.url), 'utf8')).replace(/^\uFEFF/, ''));
  
  // Rotas acrescentadas no Node depois da versão Python; a referência histórica não é alterada.
  const extensoesNode = new Set(['GET /api/solicitacoes/:protocolo/historico/:indice/anexo']);
  assert.deepEqual(referenciaAnterior.map(elementoAtual => `${elementoAtual.method} ${elementoAtual.path}`).sort(), rotas.map(elementoAtual => `${elementoAtual.method} ${elementoAtual.path}`).filter(chave => !extensoesNode.has(chave)).sort());
  // Interpreta a resposta ou o artefato JSON utilizado na verificação do contrato.
  const colecao = JSON.parse(await readFile(new URL('../../postman/LABIELOS.postman_collection.json', import.meta.url), 'utf8'));
  const itens = colecao.item.find(elementoAtual => elementoAtual.name.startsWith('API')).item;
  
  assert.equal(itens.length, rotas.length);
  // Confere que cada combinação de método e caminho aparece uma única vez na tabela.
  assert.equal(new Set(rotas.map(elementoAtual => `${elementoAtual.method} ${elementoAtual.path}`)).size, rotas.length);
  // Interpreta a resposta ou o artefato JSON utilizado na verificação do contrato.
  const ambiente = JSON.parse(await readFile(new URL('../../postman/LABIELOS.postman_environment.json', import.meta.url), 'utf8'));
  const variaveis = new Set(ambiente.values.map(elementoAtual => elementoAtual.key));
  const todos = colecao.item.flatMap(pasta => pasta.item);
  
  assert.equal(todos.length, 60);
  for (const item of todos) {
    
    assert.ok(item.name && item.request.url && item.request.method);
    
    assert.ok(item.response.length && item.event.length);
    // Serializa os dados do cenário ou confere as variáveis dos artefatos de teste.
    for (const correspondencia of JSON.stringify(item.request).matchAll(/\{\{([^}]+)\}\}/g)) assert.ok(variaveis.has(correspondencia[1]), `Variável Postman ausente: ${correspondencia[1]}`);
    for (const evento of item.event) new Script(evento.script.exec.join('\n'));
  }
});
