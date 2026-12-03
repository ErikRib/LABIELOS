/**
 * LABIELOS — Rotas da API
 * Módulo: rotas/indice.js
 * Objetivo: Relacionar cada método e caminho HTTP ao controlador responsável.
 * Responsabilidades: Declarar as 53 rotas, o status de sucesso e a indicação de acesso.
 * Integração: Lida pelo roteador HTTP e pelo gerador do Postman.
 * Tecnologias e conceitos: GET consulta, POST cria/aciona, PATCH altera parcialmente e DELETE remove.
 */

// Registra os controladores de conta e autenticação como destinos da tabela de rotas.
import * as controladorAutenticacao from "../controladores/autenticacao.js";
// Registra os controladores de organizações e vínculos como destinos da tabela de rotas.
import * as controladorOrganizacoes from "../controladores/organizacoes.js";
// Registra os controladores de recursos e contato como destinos da tabela de rotas.
import * as controladorRecursos from "../controladores/recursos.js";
// Registra os controladores de solicitações e produção como destinos da tabela de rotas.
import * as controladorSolicitacoes from "../controladores/solicitacoes.js";

// Tabela explícita: método, caminho, função, status de sucesso e acesso.
/**
 * Descrever uma rota da API.
 * Processamento: Combina método, prefixo /api, caminho, controlador e status/acesso.
 * @param metodo — verbo HTTP que define a operação.
 * @param caminho — parte da URL cadastrada, antes dos parâmetros de consulta.
 * @param tratarRequisicao — função controladora chamada quando método e caminho coincidem.
 * @param estadoHttp — código HTTP apropriado ao resultado/erro.
 * @param acesso — indicação do perfil previsto, cuja checagem efetiva é feita no controlador.
 * @returns Objeto de metadados; a permissão é aplicada pelo controlador.
 * Efeitos: Não atende a requisição por si só.
 */
const rota = (metodo, caminho, tratarRequisicao, estadoHttp = 200, acesso = 'session') => ({ method: metodo, path: `/api${caminho}`, handler: tratarRequisicao, status: estadoHttp, access: acesso });
export const rotas = [
  // GET /api/health: consulta dados; encaminha a () => ({ status: 'ok' }).
  // Sucesso 200; acesso indicado: public. O controlador confere a permissão real.
  rota('GET', '/health', () => ({ status: 'ok' }), 200, 'public'),
  // POST /api/auth/login: cria um registro ou executa uma ação; encaminha a controladorAutenticacao.entrar.
  // Sucesso 200; acesso indicado: public. O controlador confere a permissão real.
  rota('POST', '/auth/login', controladorAutenticacao.entrar, 200, 'public'),
  // POST /api/auth/register: cria um registro ou executa uma ação; encaminha a controladorAutenticacao.cadastrar.
  // Sucesso 201; acesso indicado: public. O controlador confere a permissão real.
  rota('POST', '/auth/register', controladorAutenticacao.cadastrar, 201, 'public'),
  // POST /api/auth/logout: cria um registro ou executa uma ação; encaminha a controladorAutenticacao.sair.
  // Sucesso 200; acesso indicado: public. O controlador confere a permissão real.
  rota('POST', '/auth/logout', controladorAutenticacao.sair, 200, 'public'),
  // GET /api/me: consulta dados; encaminha a controladorAutenticacao.obterPerfil.
  // Sucesso 200; acesso indicado: session. O controlador confere a permissão real.
  rota('GET', '/me', controladorAutenticacao.obterPerfil), 
  // PATCH /api/me: altera somente os campos enviados; encaminha a controladorAutenticacao.atualizarPerfil.
  // Sucesso 200; acesso indicado: session. O controlador confere a permissão real.
  rota('PATCH', '/me', controladorAutenticacao.atualizarPerfil), 
  // DELETE /api/me: remove o recurso permitido; encaminha a controladorAutenticacao.excluirConta.
  // Sucesso 204; acesso indicado: session. O controlador confere a permissão real.
  rota('DELETE', '/me', controladorAutenticacao.excluirConta, 204),
  // PATCH /api/me/memberships/:membership_id/cargo: altera somente os campos enviados; encaminha a controladorAutenticacao.atualizarCargo.
  // Sucesso 200; acesso indicado: session. O controlador confere a permissão real.
  rota('PATCH', '/me/memberships/:membership_id/cargo', controladorAutenticacao.atualizarCargo),
  // POST /api/me/photo: cria um registro ou executa uma ação; encaminha a controladorAutenticacao.enviarFoto.
  // Sucesso 200; acesso indicado: session. O controlador confere a permissão real.
  rota('POST', '/me/photo', controladorAutenticacao.enviarFoto), 
  // GET /api/me/photo: consulta dados; encaminha a controladorAutenticacao.obterFoto.
  // Sucesso 200; acesso indicado: session. O controlador confere a permissão real.
  rota('GET', '/me/photo', controladorAutenticacao.obterFoto),
  // POST /api/me/email/start: cria um registro ou executa uma ação; encaminha a controladorAutenticacao.iniciarTrocaEmail.
  // Sucesso 200; acesso indicado: session. O controlador confere a permissão real.
  rota('POST', '/me/email/start', controladorAutenticacao.iniciarTrocaEmail), 
  // POST /api/me/email/confirm: cria um registro ou executa uma ação; encaminha a controladorAutenticacao.confirmarTrocaEmail.
  // Sucesso 200; acesso indicado: session. O controlador confere a permissão real.
  rota('POST', '/me/email/confirm', controladorAutenticacao.confirmarTrocaEmail), 
  // POST /api/me/password: cria um registro ou executa uma ação; encaminha a controladorAutenticacao.trocarSenha.
  // Sucesso 200; acesso indicado: session. O controlador confere a permissão real.
  rota('POST', '/me/password', controladorAutenticacao.trocarSenha),
  // POST /api/auth/email/verify/start: cria um registro ou executa uma ação; encaminha a controladorAutenticacao.iniciarVerificacaoEmail.
  // Sucesso 200; acesso indicado: public. O controlador confere a permissão real.
  rota('POST', '/auth/email/verify/start', controladorAutenticacao.iniciarVerificacaoEmail, 200, 'public'),
  // POST /api/auth/email/verify/confirm: cria um registro ou executa uma ação; encaminha a controladorAutenticacao.confirmarVerificacaoEmail.
  // Sucesso 200; acesso indicado: public. O controlador confere a permissão real.
  rota('POST', '/auth/email/verify/confirm', controladorAutenticacao.confirmarVerificacaoEmail, 200, 'public'),
  // POST /api/auth/password/forgot: cria um registro ou executa uma ação; encaminha a controladorAutenticacao.solicitarRecuperacaoSenha.
  // Sucesso 200; acesso indicado: public. O controlador confere a permissão real.
  rota('POST', '/auth/password/forgot', controladorAutenticacao.solicitarRecuperacaoSenha, 200, 'public'),
  // POST /api/auth/password/verify: cria um registro ou executa uma ação; encaminha a controladorAutenticacao.verificarCodigoRecuperacao.
  // Sucesso 200; acesso indicado: public. O controlador confere a permissão real.
  rota('POST', '/auth/password/verify', controladorAutenticacao.verificarCodigoRecuperacao, 200, 'public'),
  // POST /api/auth/password/reset: cria um registro ou executa uma ação; encaminha a controladorAutenticacao.redefinirSenha.
  // Sucesso 200; acesso indicado: public. O controlador confere a permissão real.
  rota('POST', '/auth/password/reset', controladorAutenticacao.redefinirSenha, 200, 'public'),
  // GET /api/organizations: consulta dados; encaminha a controladorOrganizacoes.listar.
  // Sucesso 200; acesso indicado: public. O controlador confere a permissão real.
  rota('GET', '/organizations', controladorOrganizacoes.listar, 200, 'public'),
  // GET /api/organizations/:org_id: consulta dados; encaminha a controladorOrganizacoes.obter.
  // Sucesso 200; acesso indicado: admin. O controlador confere a permissão real.
  rota('GET', '/organizations/:org_id', controladorOrganizacoes.obter, 200, 'admin'),
  // PATCH /api/organizations/:org_id: altera somente os campos enviados; encaminha a controladorOrganizacoes.atualizar.
  // Sucesso 200; acesso indicado: admin. O controlador confere a permissão real.
  rota('PATCH', '/organizations/:org_id', controladorOrganizacoes.atualizar, 200, 'admin'),
  // DELETE /api/organizations/:org_id: remove o recurso permitido; encaminha a controladorOrganizacoes.remover.
  // Sucesso 204; acesso indicado: admin. O controlador confere a permissão real.
  rota('DELETE', '/organizations/:org_id', controladorOrganizacoes.remover, 204, 'admin'),
  // GET /api/organizations/:org_id/requests: consulta dados; encaminha a controladorOrganizacoes.listarPedidos.
  // Sucesso 200; acesso indicado: admin. O controlador confere a permissão real.
  rota('GET', '/organizations/:org_id/requests', controladorOrganizacoes.listarPedidos, 200, 'admin'),
  // POST /api/organizations/:org_id/requests/:membership_id: cria um registro ou executa uma ação; encaminha a controladorOrganizacoes.decidirPedido.
  // Sucesso 200; acesso indicado: admin. O controlador confere a permissão real.
  rota('POST', '/organizations/:org_id/requests/:membership_id', controladorOrganizacoes.decidirPedido, 200, 'admin'),
  // GET /api/organizations/:org_id/members: consulta dados; encaminha a contexto => controladorOrganizacoes.listarMembros(contexto).
  // Sucesso 200; acesso indicado: admin. O controlador confere a permissão real.
  rota('GET', '/organizations/:org_id/members', contexto => controladorOrganizacoes.listarMembros(contexto), 200, 'admin'),
  // PATCH /api/organizations/:org_id/members/:membership_id: altera somente os campos enviados; encaminha a controladorOrganizacoes.alterarPapel.
  // Sucesso 200; acesso indicado: admin. O controlador confere a permissão real.
  rota('PATCH', '/organizations/:org_id/members/:membership_id', controladorOrganizacoes.alterarPapel, 200, 'admin'),
  // DELETE /api/organizations/:org_id/members/:membership_id: remove o recurso permitido; encaminha a controladorOrganizacoes.removerMembro.
  // Sucesso 204; acesso indicado: admin. O controlador confere a permissão real.
  rota('DELETE', '/organizations/:org_id/members/:membership_id', controladorOrganizacoes.removerMembro, 204, 'admin'),
  // GET /api/organizacao/enderecos: consulta dados; encaminha a controladorOrganizacoes.listarEnderecos.
  // Sucesso 200; acesso indicado: session. O controlador confere a permissão real.
  rota('GET', '/organizacao/enderecos', controladorOrganizacoes.listarEnderecos),
  // GET /api/materiais: consulta dados; encaminha a controladorRecursos.listarMateriais.
  // Sucesso 200; acesso indicado: session. O controlador confere a permissão real.
  rota('GET', '/materiais', controladorRecursos.listarMateriais),
  // POST /api/materiais: cria um registro ou executa uma ação; encaminha a contexto => controladorRecursos.salvarRecurso(contexto, 'materiais').
  // Sucesso 201; acesso indicado: fabricante. O controlador confere a permissão real.
  rota('POST', '/materiais', contexto => controladorRecursos.salvarRecurso(contexto, 'materiais'), 201, 'fabricante'),
  // PATCH /api/materiais/:id: altera somente os campos enviados; encaminha a contexto => controladorRecursos.salvarRecurso(contexto, 'materiais', true).
  // Sucesso 200; acesso indicado: fabricante. O controlador confere a permissão real.
  rota('PATCH', '/materiais/:id', contexto => controladorRecursos.salvarRecurso(contexto, 'materiais', true), 200, 'fabricante'),
  // DELETE /api/materiais/:id: remove o recurso permitido; encaminha a contexto => controladorRecursos.removerRecurso(contexto, 'materiais').
  // Sucesso 204; acesso indicado: fabricante. O controlador confere a permissão real.
  rota('DELETE', '/materiais/:id', contexto => controladorRecursos.removerRecurso(contexto, 'materiais'), 204, 'fabricante'),
  // GET /api/impressoras: consulta dados; encaminha a controladorRecursos.listarImpressoras.
  // Sucesso 200; acesso indicado: fabricante. O controlador confere a permissão real.
  rota('GET', '/impressoras', controladorRecursos.listarImpressoras, 200, 'fabricante'),
  // POST /api/impressoras: cria um registro ou executa uma ação; encaminha a contexto => controladorRecursos.salvarRecurso(contexto, 'impressoras').
  // Sucesso 201; acesso indicado: fabricante. O controlador confere a permissão real.
  rota('POST', '/impressoras', contexto => controladorRecursos.salvarRecurso(contexto, 'impressoras'), 201, 'fabricante'),
  // PATCH /api/impressoras/:id: altera somente os campos enviados; encaminha a contexto => controladorRecursos.salvarRecurso(contexto, 'impressoras', true).
  // Sucesso 200; acesso indicado: fabricante. O controlador confere a permissão real.
  rota('PATCH', '/impressoras/:id', contexto => controladorRecursos.salvarRecurso(contexto, 'impressoras', true), 200, 'fabricante'),
  // DELETE /api/impressoras/:id: remove o recurso permitido; encaminha a contexto => controladorRecursos.removerRecurso(contexto, 'impressoras').
  // Sucesso 204; acesso indicado: fabricante. O controlador confere a permissão real.
  rota('DELETE', '/impressoras/:id', contexto => controladorRecursos.removerRecurso(contexto, 'impressoras'), 204, 'fabricante'),
  // GET /api/parceiros: consulta dados; encaminha a controladorRecursos.listarParceiros.
  // Sucesso 200; acesso indicado: session. O controlador confere a permissão real.
  rota('GET', '/parceiros', controladorRecursos.listarParceiros), 
  // POST /api/contato: cria um registro ou executa uma ação; encaminha a controladorRecursos.enviarContato.
  // Sucesso 200; acesso indicado: public. O controlador confere a permissão real.
  rota('POST', '/contato', controladorRecursos.enviarContato, 200, 'public'),
  // POST /api/solicitacoes: cria um registro ou executa uma ação; encaminha a controladorSolicitacoes.criar.
  // Sucesso 201; acesso indicado: organizacao. O controlador confere a permissão real.
  rota('POST', '/solicitacoes', controladorSolicitacoes.criar, 201, 'organizacao'), 
  // GET /api/solicitacoes: consulta dados; encaminha a controladorSolicitacoes.listar.
  // Sucesso 200; acesso indicado: session. O controlador confere a permissão real.
  rota('GET', '/solicitacoes', controladorSolicitacoes.listar),
  // GET /api/fila: consulta dados; encaminha a controladorSolicitacoes.fila.
  // Sucesso 200; acesso indicado: fabricante. O controlador confere a permissão real.
  rota('GET', '/fila', controladorSolicitacoes.fila, 200, 'fabricante'), 
  // GET /api/solicitacoes/:protocolo: consulta dados; encaminha a controladorSolicitacoes.obter.
  // Sucesso 200; acesso indicado: session. O controlador confere a permissão real.
  rota('GET', '/solicitacoes/:protocolo', controladorSolicitacoes.obter),
  // PATCH /api/solicitacoes/:protocolo: altera somente os campos enviados; encaminha a controladorSolicitacoes.atualizar.
  // Sucesso 200; acesso indicado: organizacao. O controlador confere a permissão real.
  rota('PATCH', '/solicitacoes/:protocolo', controladorSolicitacoes.atualizar, 200, 'organizacao'),
  // POST /api/solicitacoes/:protocolo/aceitar: cria um registro ou executa uma ação; encaminha a controladorSolicitacoes.aceitar.
  // Sucesso 200; acesso indicado: fabricante. O controlador confere a permissão real.
  rota('POST', '/solicitacoes/:protocolo/aceitar', controladorSolicitacoes.aceitar, 200, 'fabricante'),
  // POST /api/solicitacoes/:protocolo/devolver: cria um registro ou executa uma ação; encaminha a controladorSolicitacoes.devolverFila.
  // Sucesso 200; acesso indicado: fabricante. O controlador confere a permissão real.
  rota('POST', '/solicitacoes/:protocolo/devolver', controladorSolicitacoes.devolverFila, 200, 'fabricante'),
  // POST /api/solicitacoes/:protocolo/iniciar-producao: cria um registro ou executa uma ação; encaminha a controladorSolicitacoes.iniciarProducao.
  // Sucesso 200; acesso indicado: fabricante. O controlador confere a permissão real.
  rota('POST', '/solicitacoes/:protocolo/iniciar-producao', controladorSolicitacoes.iniciarProducao, 200, 'fabricante'),
  // POST /api/solicitacoes/:protocolo/material-recebido: cria um registro ou executa uma ação; encaminha a controladorSolicitacoes.receberMaterial.
  // Sucesso 200; acesso indicado: fabricante. O controlador confere a permissão real.
  rota('POST', '/solicitacoes/:protocolo/material-recebido', controladorSolicitacoes.receberMaterial, 200, 'fabricante'),
  // POST /api/solicitacoes/:protocolo/concluir-producao: cria um registro ou executa uma ação; encaminha a controladorSolicitacoes.concluirProducao.
  // Sucesso 200; acesso indicado: fabricante. O controlador confere a permissão real.
  rota('POST', '/solicitacoes/:protocolo/concluir-producao', controladorSolicitacoes.concluirProducao, 200, 'fabricante'),
  // POST /api/solicitacoes/:protocolo/aprovar: cria um registro ou executa uma ação; encaminha a controladorSolicitacoes.aprovar.
  // Sucesso 200; acesso indicado: organizacao. O controlador confere a permissão real.
  rota('POST', '/solicitacoes/:protocolo/aprovar', controladorSolicitacoes.aprovar, 200, 'organizacao'),
  // POST /api/solicitacoes/:protocolo/reprovar: cria um registro ou executa uma ação; encaminha a controladorSolicitacoes.reprovar.
  // Sucesso 200; acesso indicado: organizacao. O controlador confere a permissão real.
  rota('POST', '/solicitacoes/:protocolo/reprovar', controladorSolicitacoes.reprovar, 200, 'organizacao'),
  // GET /api/solicitacoes/:protocolo/historico: consulta dados; encaminha a controladorSolicitacoes.historico.
  // Sucesso 200; acesso indicado: session. O controlador confere a permissão real.
  rota('GET', '/solicitacoes/:protocolo/historico', controladorSolicitacoes.historico), 
  // POST /api/solicitacoes/:protocolo/historico: cria um registro ou executa uma ação; encaminha a controladorSolicitacoes.adicionarHistorico.
  // Sucesso 200; acesso indicado: session. O controlador confere a permissão real.
  rota('POST', '/solicitacoes/:protocolo/historico', controladorSolicitacoes.adicionarHistorico),
  // GET /api/solicitacoes/:protocolo/arquivo3d: consulta dados; encaminha a controladorSolicitacoes.baixarArquivo.
  // Sucesso 200; acesso indicado: session. O controlador confere a permissão real.
  rota('GET', '/solicitacoes/:protocolo/arquivo3d', controladorSolicitacoes.baixarArquivo),
  // GET /api/solicitacoes/:protocolo/historico/:indice/anexo: consulta dados; encaminha a controladorSolicitacoes.baixarAnexoHistorico.
  // Sucesso 200; acesso indicado: session. O controlador confere a permissão real.
  rota('GET', '/solicitacoes/:protocolo/historico/:indice/anexo', controladorSolicitacoes.baixarAnexoHistorico),
  ];
