/**
 * LABIELOS — Controlador de organizações
 * Módulo: controladores/organizacoes.js
 * Objetivo: Atender cadastro administrativo, pedidos de ingresso, membros e endereços.
 * Responsabilidades: Exigir administrador, impedir remoções indevidas e consultar vínculos.
 * Integração: Usa autenticação e as coleções organizacoes, memberships e usuarios.
 * Tecnologias e conceitos: Consultas com filtros, papéis de acesso, atualização parcial e CRUD.
 */

// Atribui um UUID a cada novo endereço de entrega ou retirada da organização.
import { randomUUID } from 'node:crypto';
// Aplica os esquemas de entrada antes de executar as operações da rota.
import { validar, esquemas } from "../utilitarios/validacao.js";
// Sinaliza os impedimentos da operação com o status HTTP e a mensagem tratados pelo roteador.
import { exigirCondicao as conferir } from "../utilitarios/erros.js";
// Reutiliza a conversão de IDs e as formatações necessárias aos documentos apresentados por este módulo.
import { converterId, escaparExpressaoRegular, formatarDataIso, mesmoId } from "../utilitarios/auxiliares.js";
// Identifica a sessão e confere os vínculos exigidos pelas operações deste módulo.
import { usuarioAtual, organizacaoAtiva, exigirAdministrador, revogarSessoes } from "../servicos/autenticacao.js";

/**
 * Selecionar os dados públicos de uma organização.
 * Processamento: Converte o ID e apresenta endereços apenas para fabricante.
 * @param organizacao — documento da organização já identificado pelo chamador.
 * @returns Objeto de organização sem dados de autenticação.
 * Falhas: Documento incompleto pode indicar inconsistência de dados.
 */
export const organizacaoPublica = organizacao => ({ id: String(organizacao._id), nome: organizacao.nome, tipo: organizacao.tipo, status: organizacao.status, cnpj: organizacao.cnpj || '', email_institucional: organizacao.email_institucional || '', telefone_institucional: organizacao.telefone_institucional || '', enderecos: organizacao.tipo === 'fabricante' ? organizacao.enderecos || [] : [] });
/**
 * Buscar organizações disponíveis para cadastro.
 * Processamento: Filtra status ativo, tipo e busca literal por nome, limitando a 20.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Objeto items com ID e nome.
 * Falhas: Falha na consulta.
 */
export async function listar(contexto) {
  const filtro = { status: 'active' };
  if (contexto.query.get('tipo')) filtro.tipo = contexto.query.get('tipo');
  if (contexto.query.get('q')) filtro.nome = { $regex: escaparExpressaoRegular(contexto.query.get('q')), $options: 'i' };
  // Carrega organizações em organizacoes para compor a listagem permitida ao perfil autenticado.
  return { items: (await contexto.db.organizacoes.find(filtro).limit(20).toArray()).map(organizacaoConsultada => ({ id: String(organizacaoConsultada._id), nome: organizacaoConsultada.nome })) };
}
/**
 * Obter os dados da organização administrada.
 * Processamento: Exige papel de administrador antes de apresentar os campos públicos.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Organização pública.
 * Falhas: 401/403 sem permissão.
 */
export async function obter(contexto) { 
  return organizacaoPublica((await exigirAdministrador(contexto)).org); 
}
/**
 * Editar dados administrativos da organização.
 * Processamento: Valida campos/CNPJ e endereços sem nomes repetidos e aplica somente alterações permitidas.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Organização pública atualizada.
 * Falhas: 422 para entrada inválida, 409 para CNPJ ocupado ou 401/403 sem acesso.
 */
export async function atualizar(contexto) {
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const { org: organizacao } = await exigirAdministrador(contexto), dadosValidados = validar(esquemas.organization, (await contexto.body()).data), campos = {};
  if (dadosValidados.nome != null) campos.nome = dadosValidados.nome.trim();
  if (dadosValidados.cnpj != null) {
    const digitos = dadosValidados.cnpj.replace(/\D/g, ''); 
    conferir(digitos.length === 14, 422, 'CNPJ inválido.');
    // Consulta organizações em organizacoes com as condições da operação; a ausência do documento é tratada pelo controlador.
    conferir(!await contexto.db.organizacoes.findOne({ cnpj: digitos, status: { $ne: 'removed' }, _id: { $ne: organizacao._id } }), 409, 'Já existe uma organização com este CNPJ.');
    campos.cnpj = digitos;
  }
  if (dadosValidados.email_institucional != null) campos.email_institucional = dadosValidados.email_institucional.toLowerCase();
  if (dadosValidados.telefone_institucional != null) campos.telefone_institucional = dadosValidados.telefone_institucional.trim();
  if (dadosValidados.enderecos != null && organizacao.tipo === 'fabricante') {
    conferir(dadosValidados.enderecos.length, 422, 'A organização precisa de pelo menos um endereço de retirada.');
    conferir(new Set(dadosValidados.enderecos.map(endereco => endereco.nome.trim())).size === dadosValidados.enderecos.length, 422, 'Os endereços não podem ter nomes repetidos.');
    campos.enderecos = dadosValidados.enderecos.map(endereco => ({ ...endereco, id: endereco.id || randomUUID() }));
  }
  // Atualiza organizações em organizacoes apenas nos campos definidos nesta operação.
  if (Object.keys(campos).length) await contexto.db.organizacoes.updateOne({ _id: organizacao._id }, { $set: campos });
  return organizacaoPublica({ ...organizacao, ...campos });
}
/**
 * Remover uma organização sem demandas em andamento.
 * Processamento: Confere pendências, apaga vínculos/recursos próprios e revoga sessões sem vínculos restantes.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns HTTP 204 sem corpo.
 * Falhas: 409 para pendências ou 401/403 sem acesso.
 */
export async function remover(contexto) {
  const { org: organizacao } = await exigirAdministrador(contexto), colecoes = contexto.db;
  const filtro = organizacao.tipo === 'organizacao' ? { requerente_org_id: organizacao._id, status: { $ne: 'Concluída' } } : { atribuido_org_id: organizacao._id, status: { $in: ['Em análise', 'Aguardando material', 'Em produção', 'Pronta para retirada'] } };
  // Carrega solicitações em solicitacoes para compor a listagem permitida ao perfil autenticado.
  const pendentes = await colecoes.solicitacoes.find(filtro).toArray();
  conferir(!pendentes.length, 409, `Não é possível remover: há ${pendentes.length} solicitação(ões) em andamento (${pendentes.map(solicitacao => solicitacao.protocolo).join(', ')}). Conclua ou devolva à fila antes.`);
  // Carrega vínculos em memberships para compor a listagem permitida ao perfil autenticado.
  const afetados = await colecoes.memberships.find({ org_id: organizacao._id, status: 'active' }).toArray();
  // Remove vínculos em memberships correspondentes ao filtro; os documentos de outros usuários ou organizações permanecem intactos.
  await colecoes.memberships.deleteMany({ org_id: organizacao._id }); 
  // Remove impressoras em impressoras correspondentes ao filtro; os documentos de outros usuários ou organizações permanecem intactos.
  await colecoes.impressoras.deleteMany({ org_id: organizacao._id });
  // Remove materiais de doação em materiais correspondentes ao filtro; os documentos de outros usuários ou organizações permanecem intactos.
  await colecoes.materiais.deleteMany({ org_id: organizacao._id }); 
  // Exclui organizações em organizacoes após a verificação de permissão e das condições de remoção.
  await colecoes.organizacoes.deleteOne({ _id: organizacao._id });
  // Conta vínculos em memberships no filtro usado pela regra de acesso ou pelo indicador.
  for (const vinculo of afetados) if (!await colecoes.memberships.countDocuments({ user_id: vinculo.user_id, status: 'active' })) await revogarSessoes(colecoes, vinculo.user_id);
}
/**
 * Apresentar os dados de um membro/pedido.
 * Processamento: Combina usuário e vínculo e converte datas e IDs.
 * @param vinculo — documento do vínculo entre a pessoa e a organização.
 * @param usuarioAtualBanco — documento de usuário carregado do banco, sem alteração nesta função.
 * @param pendentes — indica se a listagem deve apresentar pedidos pendentes em vez de membros ativos.
 * @returns Objeto público de membro ou pedido pendente.
 * Efeitos: Não consulta o banco por si só.
 */
function membroPublico(vinculo, usuarioAtualBanco, pendentes = false) {
  const resultado = { membership_id: String(vinculo._id), user_id: String(usuarioAtualBanco._id), nome: usuarioAtualBanco.nome || '', sobrenome: usuarioAtualBanco.sobrenome || '', email: usuarioAtualBanco.email || '', job_title: vinculo.job_title || '', role: vinculo.role || 'member' };
  return pendentes ? { ...resultado, justification: vinculo.justification || '', created_at: formatarDataIso(vinculo.created_at) } : { ...resultado, membership_status: vinculo.status, joined_at: formatarDataIso(vinculo.joined_at || vinculo.created_at) };
}
/**
 * Consultar membros ativos para o administrador.
 * Processamento: Busca vínculos da organização e os usuários existentes.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @param pendentes — indica se a listagem deve apresentar pedidos pendentes em vez de membros ativos.
 * @returns Lista pública de membros; modo pendente apresenta pedidos.
 * Falhas: 401/403 sem permissão ou falha de consulta.
 */
export async function listarMembros(contexto, pendentes = false) {
  const { org: organizacao } = await exigirAdministrador(contexto), saida = [];
  for (const vinculo of await contexto.db.memberships.find({ org_id: organizacao._id, status: pendentes ? 'pending' : 'active' }).toArray()) {
    // Consulta contas em usuarios com as condições da operação; a ausência do documento é tratada pelo controlador.
    const usuarioAtualBanco = await contexto.db.usuarios.findOne({ _id: vinculo.user_id }); 
    if (usuarioAtualBanco) saida.push(membroPublico(vinculo, usuarioAtualBanco, pendentes));
  }
  return saida;
}
/**
 * Consultar pedidos de ingresso pendentes.
 * Processamento: Reutiliza a listagem de membros com o filtro de pendência.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Lista de pedidos da organização administrada.
 * Falhas: 401/403 sem permissão ou falha de consulta.
 */
export const listarPedidos = contexto => listarMembros(contexto, true);
/**
 * Aprovar ou recusar um pedido de ingresso.
 * Processamento: Valida a decisão e grava status, autor e data da aprovação.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Mensagem de aprovação ou recusa.
 * Falhas: 404 sem pedido pendente, 422 para entrada inválida, 401/403 sem acesso.
 */
export async function decidirPedido(contexto) {
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const { org: organizacao, user: usuario } = await exigirAdministrador(contexto), dadosValidados = validar(esquemas.decision, (await contexto.body()).data);
  const id = converterId(contexto.params.membership_id, 404, 'Pedido não encontrado.');
  const agora = new Date(), campos = { status: dadosValidados.approve ? 'active' : 'rejected', approved_by: usuario._id, approved_at: agora, ...(dadosValidados.approve ? { joined_at: agora } : {}) };
  // Atualiza vínculos em memberships apenas nos campos definidos nesta operação.
  const retorno = await contexto.db.memberships.updateOne({ _id: id, org_id: organizacao._id, status: 'pending' }, { $set: campos });
  conferir(retorno.matchedCount, 404, 'Pedido não encontrado.'); 
  return { message: dadosValidados.approve ? 'Pedido aprovado.' : 'Pedido recusado.' };
}
/**
 * Localizar um vínculo que o administrador pode gerenciar.
 * Processamento: Confere admin, impede alterar o próprio vínculo e busca o membro ativo.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Contexto administrativo com o vínculo alvo.
 * Falhas: 400 para o próprio vínculo; 404 sem alvo; 401/403 sem acesso.
 */
async function buscarMembroAlvo(contexto) {
  const administrador = await exigirAdministrador(contexto), id = converterId(contexto.params.membership_id, 404, 'Membro não encontrado.');
  conferir(!mesmoId(administrador.membership._id, id), 400, 'Você não pode alterar ou remover o próprio vínculo.');
  // Consulta vínculos em memberships com as condições da operação; a ausência do documento é tratada pelo controlador.
  const alvo = await contexto.db.memberships.findOne({ _id: id, org_id: administrador.org._id, status: 'active' });
  conferir(alvo, 404, 'Membro não encontrado.'); 
  return { ...administrador, target: alvo };
}
/**
 * Evitar organização sem administrador.
 * Processamento: Conta admins ativos antes de remover/rebaixar um admin.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @param alvo — vínculo do membro que a operação administrativa pretende alterar.
 * @param rebaixando — indica se o papel administrativo será retirado.
 * @returns Promise sem retorno útil se a operação for permitida.
 * Falhas: 409 quando a ação retiraria o último administrador.
 */
async function protegerUltimoAdministrador(contexto, alvo, rebaixando) {
  // Conta os administradores ativos para impedir que a organização fique sem responsável.
  if (alvo.role === 'admin' && rebaixando) conferir(await contexto.db.memberships.countDocuments({ org_id: alvo.org_id, role: 'admin', status: 'active' }) > 1, 409, 'A organização precisa de pelo menos um administrador.');
}
/**
 * Trocar o papel de outro membro.
 * Processamento: Confere alvo, regra do último admin e valor admin/member.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Membro público atualizado.
 * Falhas: 400/404/409 para impedimentos; 401/403 sem acesso.
 */
export async function alterarPapel(contexto) {
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const { target: alvo } = await buscarMembroAlvo(contexto), dadosValidados = validar(esquemas.role, (await contexto.body()).data);
  await protegerUltimoAdministrador(contexto, alvo, dadosValidados.role === 'member');
  // Atualiza vínculos em memberships apenas nos campos definidos nesta operação.
  await contexto.db.memberships.updateOne({ _id: alvo._id }, { $set: { role: dadosValidados.role } });
  // Consulta contas em usuarios com as condições da operação; a ausência do documento é tratada pelo controlador.
  return membroPublico({ ...alvo, role: dadosValidados.role }, await contexto.db.usuarios.findOne({ _id: alvo.user_id }) || {});
}
/**
 * Encerrar o vínculo de outro membro.
 * Processamento: Protege último admin, marca removed e revoga sessões se não restarem vínculos.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns HTTP 204 sem corpo.
 * Falhas: 400/404/409 para impedimentos ou falha de banco.
 */
export async function removerMembro(contexto) {
  const { target: alvo } = await buscarMembroAlvo(contexto); 
  await protegerUltimoAdministrador(contexto, alvo, true);
  // Atualiza vínculos em memberships apenas nos campos definidos nesta operação.
  await contexto.db.memberships.updateOne({ _id: alvo._id }, { $set: { status: 'removed' } });
  // Conta vínculos em memberships no filtro usado pela regra de acesso ou pelo indicador.
  if (!await contexto.db.memberships.countDocuments({ user_id: alvo.user_id, status: 'active' })) await revogarSessoes(contexto.db, alvo.user_id);
}
/**
 * Consultar endereços da própria organização ativa.
 * Processamento: Obtém o contexto do usuário e lê os endereços.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Lista de endereços.
 * Falhas: 401 sem login ou 403 sem organização ativa.
 */
export async function listarEnderecos(contexto) {
  await usuarioAtual(contexto); 
  const item = await organizacaoAtiva(contexto);
  conferir(item, 403, 'Nenhuma organização ativa associada à sua conta.'); 
  return item.org.enderecos || [];
}
