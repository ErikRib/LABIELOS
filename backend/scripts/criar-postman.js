/**
 * LABIELOS — Geração do Postman
 * Módulo: scripts/criar-postman.js
 * Objetivo: Produzir os arquivos importáveis de teste da API.
 * Responsabilidades: Ler as rotas e os exemplos, montar 59 requisições e escrever collection/environment.
 * Integração: Usa a tabela de rotas e docs/exemplos-api.json; não acessa MongoDB.
 * Tecnologias e conceitos: JSON, exemplos, variáveis Postman e scripts de validação de respostas.
 */

// Lê exemplos fictícios e grava os exports JSON da collection, do ambiente e do inventário de rotas.
import { mkdir, writeFile, readFile } from 'node:fs/promises';
// Localiza os arquivos de documentação e os exports do Postman a partir da raiz do projeto.
import caminhos from 'node:path';
// Usa ../rotas/indice.js para relacionar cada método e caminho HTTP ao controlador responsável.
import { rotas } from "../rotas/indice.js";
// Usa ../configuracao.js para carregar configurações sem escrever no arquivo .env.
import { raizProjeto } from "../configuracao.js";

const endereco = { cep: '09580000', logradouro: 'Rua de teste', numero: '10', complemento: '', bairro: 'Centro', cidade: 'São Caetano do Sul', uf: 'SP' };
// Interpreta os dados estruturados utilizados por este módulo.
const exemplos = JSON.parse(await readFile(caminhos.join(raizProjeto, 'docs', 'exemplos-api.json'), 'utf8'));
const funcionalidades = { '/health': 'Verificar servidor', '/auth/login': 'Entrar', '/auth/register': 'Cadastrar usuário e vínculo', '/auth/logout': 'Sair', '/me': 'Perfil e conta', '/me/photo': 'Foto do perfil', '/me/email/start': 'Iniciar troca de e-mail', '/me/email/confirm': 'Confirmar troca de e-mail', '/me/password': 'Trocar senha', '/auth/email/verify/start': 'Enviar código de cadastro', '/auth/email/verify/confirm': 'Confirmar e-mail de cadastro', '/auth/password/forgot': 'Recuperar senha', '/auth/password/verify': 'Verificar código de recuperação', '/auth/password/reset': 'Redefinir senha', '/fila': 'Fila global', '/parceiros': 'Consultar parceiros', '/contato': 'Enviar contato' };
const corpos = {
  'POST /auth/login': { email: '{{email}}', senha: '{{senha}}', lembrar: true },
  'POST /auth/register': { nome: 'Usuário', sobrenome: 'Teste', email: '{{email}}', senha: '{{senha}}', tipo: 'organizacao', vinculo: 'nova', termos: true, verificacao_codigo: '{{codigo_cadastro}}', nome_organizacao: 'Organização Postman', cnpj: '{{cnpj}}', email_institucional: '{{email}}', telefone_institucional: '11999999999', cargo: 'Coordenador', endereco: endereco },
  'PATCH /me': { nome: 'Usuário', sobrenome: 'Teste', telefone: '11999999999' },
  'PATCH /me/memberships/:membership_id/cargo': { cargo: 'Coordenador' },
  'POST /me/email/start': { novo_email: '{{novo_email}}', senha_atual: '{{senha}}' },
  'POST /me/email/confirm': { codigo: '{{codigo_email}}' },
  'POST /me/password': { senha_atual: '{{senha}}', nova_senha: '{{nova_senha}}' },
  'POST /auth/email/verify/start': { email: '{{email}}' }, 'POST /auth/email/verify/confirm': { email: '{{email}}', codigo: '{{codigo_cadastro}}' },
  'POST /auth/password/forgot': { email: '{{email}}' }, 'POST /auth/password/verify': { email: '{{email}}', codigo: '{{codigo_recuperacao}}' }, 'POST /auth/password/reset': { email: '{{email}}', codigo: '{{codigo_recuperacao}}', nova_senha: '{{nova_senha}}' },
  'PATCH /organizations/:org_id': { nome: 'Organização de teste atualizada', telefone_institucional: '11999999999', enderecos: [{ ...endereco, id: '{{endereco_id}}', nome: 'Sede' }] },
  'POST /organizations/:org_id/requests/:membership_id': { approve: true }, 'PATCH /organizations/:org_id/members/:membership_id': { role: 'admin' },
  'POST /materiais': { material: 'PLA', tipo: 'Filamento', cor: 'Branco', quantidade: 5, unidade: 'kg', estoque_minimo: 1, observacoes: 'Material de teste' },
  'PATCH /materiais/:id': { quantidade: 4 },
  'POST /impressoras': { nome: 'Impressora de teste', modelo: 'Modelo acadêmico', tecnologia: 'FDM', largura_mm: 200, profundidade_mm: 200, altura_mm: 200, materiais: 'PLA', status: 'Disponível', observacoes: '' },
  'PATCH /impressoras/:id': { status: 'Disponível' },
  'POST /contato': { primeiroNome: 'Usuário', segundoNome: 'Teste', email: '{{email}}', assunto: 'Teste da API', mensagem: 'Mensagem de teste do Postman.' },
  'POST /solicitacoes': { solicitacao: 'Peça de teste', prioridade: 'Média', categoria: 'Prótese', prazo: 'A definir', material: 'PLA', descricao: 'Solicitação criada pelo Postman para validar o fluxo.' },
  'PATCH /solicitacoes/:protocolo': { descricao: 'Descrição atualizada no Postman.' },
  'POST /solicitacoes/:protocolo/iniciar-producao': { impressora_id: '{{impressora_id}}', origem_material: 'doacao', material_id: '{{material_id}}' },
  'POST /solicitacoes/:protocolo/concluir-producao': { endereco_id: '{{endereco_id}}', instrucoes: 'Retirar na recepção.', quantidade_usada: 0.2 },
  'POST /solicitacoes/:protocolo/reprovar': { motivo: 'Ajustar as medidas da peça de teste.' },
  'POST /solicitacoes/:protocolo/historico': { tipo: 'Comentário', mensagem: 'Comentário de teste.' },
};
/**
 * Montar uma requisição de documentação/teste.
 * Processamento: Relaciona rota, exemplo, variáveis, cookie, corpo e scripts de asserção.
 * @param rota — metadados de método, caminho, controlador, status e acesso da API.
 * @returns Item da collection Postman.
 * Falhas: Erro se não existir exemplo de resposta para a rota.
 */
function criarRequisicaoPostman(rota) {
  const caminhoLocal = rota.path.slice(4), chave = `${rota.method} ${caminhoLocal}`;
  const url = `{{base_url}}${rota.path.replace(/:org_id/g, '{{org_id}}').replace(/:membership_id/g, caminhoLocal.startsWith('/organizations') ? '{{alvo_membership_id}}' : '{{membership_id}}').replace(/:protocolo/g, '{{protocolo_url}}').replace(/:indice/g, '{{indice_anexo}}').replace(/:id/g, caminhoLocal.startsWith('/materiais') ? '{{material_id}}' : '{{impressora_id}}')}${caminhoLocal === '/organizations' ? '?q={{busca}}&tipo={{tipo}}' : ''}`;
  const token = rota.access === 'fabricante' ? 'session_fabricante' : rota.access === 'organizacao' ? 'session_organizacao' : 'session';
  const cabecalhos = [{ key: 'Accept', value: 'application/json' }];
  if (rota.access !== 'public') cabecalhos.push({ key: 'Cookie', value: `labielos_session={{${token}}}`, description: 'Token do cookie HttpOnly recebido no login. Postman também mantém cookies no cookie jar.' });
  const requisicao = { method: rota.method, header: cabecalhos, auth: { type: 'noauth' }, url, description: `Acesso: ${rota.access}. Sucesso esperado: ${rota.status}. ${rota.method === 'DELETE' ? 'Esta operação remove dados. Use somente registros descartáveis de teste.' : ''}` };
  const corpo = corpos[chave];
  if (corpo) { 
    cabecalhos.push({ key: 'Content-Type', value: 'application/json' }); 
    // Serializa os artefatos de teste no formato JSON importável pelo Postman.
    requisicao.body = { mode: 'raw', raw: JSON.stringify(corpo, null, 2), options: { raw: { language: 'json' } } }; 
  }
  if (chave === 'POST /me/photo') requisicao.body = { mode: 'formdata', formdata: [{ key: 'photo', type: 'file', src: [], description: 'Selecione JPG, PNG ou WebP, até 2 MB.' }] };
  const binario = rota.method === 'GET' && ['/me/photo', '/solicitacoes/:protocolo/arquivo3d', '/solicitacoes/:protocolo/historico/:indice/anexo'].includes(caminhoLocal);
  const testes = [
    `pm.test('Status esperado: ${rota.status}', () => pm.response.to.have.status(${rota.status}));`,
    ...(rota.status === 204 ? ["pm.test('Sem corpo', () => pm.expect(pm.response.text()).to.eql(''));"] : binario ? ["pm.test('Arquivo recebido', () => pm.expect(pm.response.text().length).to.be.above(0));"] : ["pm.test('JSON válido', () => pm.expect(pm.response.headers.get('Content-Type')).to.include('application/json'));", "let data; try { data = pm.response.json(); } catch (_) {}", "pm.test('Resposta sem erro', () => pm.expect(data).not.to.have.property('detail'));", "if (data && data.codigo) pm.environment.set(pm.info.requestName.includes('/password/forgot') ? 'codigo_recuperacao' : 'codigo_cadastro', data.codigo);", "if (data && data.protocolo) { pm.environment.set('protocolo', data.protocolo); pm.environment.set('protocolo_url', encodeURIComponent(data.protocolo)); }", "if (data && data.id && pm.info.requestName.includes('/materiais')) pm.environment.set('material_id', data.id);", "if (data && data.id && pm.info.requestName.includes('/impressoras')) pm.environment.set('impressora_id', data.id);", "if (data && data.memberships && data.memberships.length) { const m = data.memberships.find(x => x.membership_status === 'active') || data.memberships[0]; pm.environment.set('org_id', m.org_id); pm.environment.set('membership_id', m.membership_id); }", "if (Array.isArray(data) && data[0] && data[0].logradouro) pm.environment.set('endereco_id', data[0].id);"]),
    "const cookie = pm.response.headers.get('Set-Cookie'); if (cookie) { const m = /labielos_session=([^;]*)/.exec(cookie); if (m) pm.environment.set('session', m[1]); }",
    ];
  const exemplo = exemplos[`${rota.method} ${rota.path}`];
  if (exemplo === undefined) throw new Error(`Exemplo ausente: ${chave}`);
  // Serializa os artefatos de teste no formato JSON importável pelo Postman.
  const amostra = rota.status === 204 ? '' : binario ? '[conteúdo binário]' : JSON.stringify(exemplo, null, 2);
  const funcionalidade = funcionalidades[caminhoLocal] || (caminhoLocal.startsWith('/organizations') ? 'Administrar organizações e membros' : caminhoLocal.startsWith('/materiais') ? 'Gerenciar materiais' : caminhoLocal.startsWith('/impressoras') ? 'Gerenciar impressoras' : caminhoLocal.startsWith('/solicitacoes') ? 'Solicitação e produção' : 'Atualizar cargo');
  if (!binario && rota.status !== 204) {
    if (Array.isArray(exemplo)) testes.push("pm.test('Lista retornada', () => pm.expect(pm.response.json()).to.be.an('array'));");
    else testes.push(`pm.test('Campos do contrato', () => pm.expect(pm.response.json()).to.include.all.keys(${JSON.stringify(Object.keys(exemplo))}));`);
  }
  return { name: `${funcionalidade} — ${chave}`, request: requisicao, event: [{ listen: 'test', script: { type: 'text/javascript', exec: testes } }], response: [{ name: 'Resposta obtida nos testes HTTP com dados fictícios', originalRequest: requisicao, status: rota.status === 201 ? 'Created' : rota.status === 204 ? 'No Content' : 'OK', code: rota.status, header: [{ key: 'Content-Type', value: binario ? 'application/octet-stream' : 'application/json' }], body: amostra }] };
}
const itens = rotas.map(criarRequisicaoPostman);
const loginsAuxiliares = ['organizacao', 'fabricante'].map(tipo => {
  const item = criarRequisicaoPostman(rotas.find(retorno => retorno.path === '/api/auth/login'));
  item.name = `Login ${tipo} — guardar sessão`;
  // Serializa os artefatos de teste no formato JSON importável pelo Postman.
  item.request.body.raw = JSON.stringify({ email: `{{email_${tipo}}}`, senha: `{{senha_${tipo}}}`, lembrar: true }, null, 2);
  item.event[0].script.exec.push(`if (pm.response.code === 200) pm.environment.set('session_${tipo}', pm.environment.get('session'));`);
  return item;
});
const variantes = [
  { method: 'POST', path: '/api/solicitacoes', status: 201, access: 'organizacao' },
  { method: 'PATCH', path: '/api/solicitacoes/:protocolo', status: 200, access: 'organizacao' },
  { method: 'POST', path: '/api/solicitacoes/:protocolo/historico', status: 200, access: 'session' },
  ].map(retorno => {
  const item = criarRequisicaoPostman(retorno); 
  item.name += ' — com arquivo';
  item.request.header = item.request.header.filter(cabecalho => cabecalho.key !== 'Content-Type');
  item.request.body = { mode: 'formdata', formdata: [...Object.entries(corpos[`${retorno.method} ${retorno.path.slice(4)}`]).map(([chave, valor]) => ({ key: chave, value: String(valor), type: 'text' })), { key: retorno.path.endsWith('historico') ? 'arquivo' : 'arquivo3d', type: 'file', src: [] }] };
  return item;
});
const materialDoSolicitante = criarRequisicaoPostman(rotas.find(retorno => retorno.path.endsWith('/iniciar-producao')));
materialDoSolicitante.name += ' — material do solicitante';
// Serializa os artefatos de teste no formato JSON importável pelo Postman.
materialDoSolicitante.request.body.raw = JSON.stringify({ impressora_id: '{{impressora_id}}', origem_material: 'solicitante', especificacao: 'PLA branco, 500 g', endereco_id: '{{endereco_id}}' }, null, 2);
const variaveis = { base_url: 'http://127.0.0.1:8000', indice_anexo: '0', email: 'usuario@example.test', senha: 'SenhaTeste123', nova_senha: 'NovaSenhaTeste123', novo_email: 'novo@example.test', email_organizacao: 'solicitante@example.test', senha_organizacao: 'SenhaTeste123', email_fabricante: 'fabricante@example.test', senha_fabricante: 'SenhaTeste123', session: '', session_organizacao: '', session_fabricante: '', cnpj: '12345678000190', org_id: '', membership_id: '', alvo_membership_id: '', material_id: '', impressora_id: '', endereco_id: '', protocolo: '#0001', protocolo_url: '%230001', codigo_cadastro: '', codigo_recuperacao: '', codigo_email: '', busca: '', tipo: 'fabricante' };
const diretorio = caminhos.join(raizProjeto, 'postman'); 
// Grava o artefato de integração no diretório de documentação ou do Postman.
await mkdir(diretorio, { recursive: true });
// Serializa os artefatos de teste no formato JSON importável pelo Postman.
await writeFile(caminhos.join(diretorio, 'LABIELOS.postman_collection.json'), JSON.stringify({ info: { name: 'LABIELOS — Node.js puro', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json', description: 'Todas as rotas da API. Cookies de sessão, JSON e multipart. Use banco/contas de teste. As rotas dependem do estado do fluxo: não execute esta coleção inteira em ordem sem preparar os dados. Instruções em postman/README.md.' }, item: [{ name: 'Sessões por perfil', item: loginsAuxiliares }, { name: 'API — todas as rotas', item: itens }, { name: 'Variantes com arquivos e material fornecido', item: [...variantes, materialDoSolicitante] }], variable: Object.entries(variaveis).map(([chave, valor]) => ({ key: chave, value: valor, type: 'string' })) }, null, 2) + '\n');
// Serializa os artefatos de teste no formato JSON importável pelo Postman.
await writeFile(caminhos.join(diretorio, 'LABIELOS.postman_environment.json'), JSON.stringify({ name: 'LABIELOS local — configure contas de teste', values: Object.entries(variaveis).map(([chave, valor]) => ({ key: chave, value: valor, enabled: true, type: /senha|session|codigo/.test(chave) ? 'secret' : 'default' })), _postman_variable_scope: 'environment' }, null, 2) + '\n');
// Serializa os artefatos de teste no formato JSON importável pelo Postman.
await writeFile(caminhos.join(raizProjeto, 'docs', 'rotas-node.json'), JSON.stringify(rotas.map(({ handler: tratarRequisicao, ...retorno }) => retorno), null, 2) + '\n');
console.log(`${rotas.length} rotas exportadas; ${rotas.length + loginsAuxiliares.length + variantes.length + 1} requisições Postman.`);
