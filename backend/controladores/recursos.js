/**
 * LABIELOS — Controlador de recursos e contato
 * Módulo: controladores/recursos.js
 * Objetivo: Gerenciar materiais, impressoras, consulta de parceiros e mensagens de contato.
 * Responsabilidades: Restringir recursos ao fabricante e montar dados públicos dos parceiros.
 * Integração: Usa banco, permissões, validação e serviço de e-mail.
 * Tecnologias e conceitos: CRUD, filtros por organização, estoque e integração SMTP/Brevo.
 */

// Aplica os esquemas de entrada antes de executar as operações da rota.
import { validar, esquemas } from "../utilitarios/validacao.js";
// Sinaliza os impedimentos da operação com o status HTTP e a mensagem tratados pelo roteador.
import { exigirCondicao as conferir } from "../utilitarios/erros.js";
// Reutiliza a conversão de IDs e as formatações necessárias aos documentos apresentados por este módulo.
import { converterId, calcularSituacao, cidadeOrganizacao, formatarEndereco } from "../utilitarios/auxiliares.js";
// Identifica a sessão e confere os vínculos exigidos pelas operações deste módulo.
import { usuarioAtual, organizacaoAtiva, exigirOrganizacao } from "../servicos/autenticacao.js";
// Encaminha as mensagens de cadastro, recuperação ou contato pelo transporte configurado.
import { enviarEmail, escaparHtml } from "../servicos/email.js";

/**
 * Montar a resposta de material.
 * Processamento: Seleciona ID, estoque, unidade, situação, parceiro e atualização.
 * @param dadosValidados — documento cujos campos públicos são selecionados para a resposta.
 * @returns Objeto usado pelo front-end.
 * Efeitos: Não modifica o documento recebido.
 */
export const materialPublico = dadosValidados => ({ id: String(dadosValidados._id), material: dadosValidados.material, tipo: dadosValidados.tipo, cor: dadosValidados.cor || '', quantidade: dadosValidados.quantidade, unidade: dadosValidados.unidade, estoque_minimo: dadosValidados.estoque_minimo ?? null, observacoes: dadosValidados.observacoes || '', situacao: dadosValidados.situacao, parceiro: dadosValidados.org_nome || '', cidade: dadosValidados.org_cidade || '', atualizado_em: dadosValidados.atualizado_em });
/**
 * Montar a resposta de impressora.
 * Processamento: Seleciona campos de capacidade, tecnologia e status.
 * @param dadosValidados — documento cujos campos públicos são selecionados para a resposta.
 * @returns Objeto usado pelo front-end.
 * Efeitos: Não modifica o documento recebido.
 */
export const impressoraPublica = dadosValidados => ({ id: String(dadosValidados._id), nome: dadosValidados.nome, modelo: dadosValidados.modelo || '', tecnologia: dadosValidados.tecnologia, largura_mm: dadosValidados.largura_mm ?? null, profundidade_mm: dadosValidados.profundidade_mm ?? null, altura_mm: dadosValidados.altura_mm ?? null, materiais: dadosValidados.materiais || '', status: dadosValidados.status, observacoes: dadosValidados.observacoes || '', atualizado_em: dadosValidados.atualizado_em });
/**
 * Consultar os materiais acessíveis ao perfil.
 * Processamento: Fabricante vê os próprios; solicitante vê fabricantes ativos.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Lista ordenada de materiais públicos.
 * Falhas: 401/403 sem contexto permitido ou falha de consulta.
 */
export async function listarMateriais(contexto) {
  await usuarioAtual(contexto); 
  const fabricante = await organizacaoAtiva(contexto, 'fabricante'); 
  let filtro;
  if (fabricante) filtro = { org_id: fabricante.org._id };
  else {
    conferir(await organizacaoAtiva(contexto, 'organizacao'), 403, 'Nenhuma organização ativa associada à sua conta.');
    // Carrega organizações em organizacoes para compor a listagem permitida ao perfil autenticado.
    const organizacoes = await contexto.db.organizacoes.find({ tipo: 'fabricante', status: 'active' }).toArray(); 
    filtro = { org_id: { $in: organizacoes.map(organizacaoConsultada => organizacaoConsultada._id) } };
  }
  // Carrega materiais de doação em materiais para compor a listagem permitida ao perfil autenticado.
  return (await contexto.db.materiais.find(filtro).sort({ material: 1 }).toArray()).map(materialPublico);
}
/**
 * Consultar as impressoras do fabricante autenticado.
 * Processamento: Filtra por org_id e ordena por nome.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Lista de impressoras públicas.
 * Falhas: 401/403 sem perfil fabricante ou falha de consulta.
 */
export async function listarImpressoras(contexto) {
  const { org: organizacao } = await exigirOrganizacao(contexto, 'fabricante');
  // Carrega impressoras em impressoras para compor a listagem permitida ao perfil autenticado.
  return (await contexto.db.impressoras.find({ org_id: organizacao._id }).sort({ nome: 1 }).toArray()).map(impressoraPublica);
}
/**
 * Criar ou editar material/impressora.
 * Processamento: Confere dono, valida campos, calcula situação quando material e persiste.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @param tipoRecurso — materiais ou impressoras, conforme a rota.
 * @param parcial — indica PATCH; campos omitidos não recebem valores padrão.
 * @returns Recurso público criado ou atualizado.
 * Falhas: 404 sem item próprio; 422 para dados inválidos; 401/403 sem acesso.
 */
export async function salvarRecurso(contexto, tipoRecurso, parcial = false) {
  const { org: organizacao } = await exigirOrganizacao(contexto, 'fabricante'), ehMaterial = tipoRecurso === 'materiais', colecao = contexto.db[tipoRecurso];
  const esquema = ehMaterial ? esquemas.material : esquemas.printer, publicar = ehMaterial ? materialPublico : impressoraPublica;
  let existente;
  if (parcial) {
    // Localiza o recurso pelo ID e pela organização autenticada antes de permitir a operação.
    existente = await colecao.findOne({ _id: converterId(contexto.params.id), org_id: organizacao._id });
    conferir(existente, 404, ehMaterial ? 'Material não encontrado.' : 'Impressora não encontrada.');
  }
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const campos = validar(esquema, (await contexto.body()).data, parcial);
  // Campos opcionais numéricos aceitam null; os campos obrigatórios não.
  for (const [chave, valor] of Object.entries(campos)) if (valor === null && !esquema[chave].optional) conferir(false, 422, `Campo '${chave}': valor inválido.`);
  campos.atualizado_em = new Date().toISOString();
  if (ehMaterial) {
    campos.situacao = calcularSituacao(campos.quantidade ?? existente?.quantidade, Object.hasOwn(campos, 'estoque_minimo') ? campos.estoque_minimo : existente?.estoque_minimo);
    if (!parcial) Object.assign(campos, { org_nome: organizacao.nome, org_cidade: cidadeOrganizacao(organizacao) });
  }
  if (parcial) { 
    // Atualiza o recurso já localizado, mantendo os campos que não fazem parte desta edição.
    await colecao.updateOne({ _id: existente._id }, { $set: campos }); 
    return publicar({ ...existente, ...campos }); 
  }
  campos.org_id = organizacao._id; 
  // Registra o recurso associado à organização fabricante e devolve seu identificador.
  campos._id = (await colecao.insertOne(campos)).insertedId; 
  return publicar(campos);
}
/**
 * Excluir um recurso do fabricante autenticado.
 * Processamento: Usa filtro conjunto de ID e org_id.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @param tipoRecurso — materiais ou impressoras, conforme a rota.
 * @returns HTTP 204 sem corpo.
 * Falhas: 404 sem recurso próprio ou 401/403 sem acesso.
 */
export async function removerRecurso(contexto, tipoRecurso) {
  const { org: organizacao } = await exigirOrganizacao(contexto, 'fabricante');
  // Exclui o recurso pertencente ao fabricante autenticado; deletedCount permite detectar um ID inexistente.
  const resultado = await contexto.db[tipoRecurso].deleteOne({ _id: converterId(contexto.params.id), org_id: organizacao._id });
  conferir(resultado.deletedCount, 404, tipoRecurso === 'materiais' ? 'Material não encontrado.' : 'Impressora não encontrada.');
}
/**
 * Consultar capacidade dos fabricantes ativos.
 * Processamento: Agrega impressoras, materiais, endereços e contagens de solicitações.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Lista pública de parceiros.
 * Falhas: 401 sem login ou falha de consulta.
 */
export async function listarParceiros(contexto) {
  await usuarioAtual(contexto); 
  const minhaOrganizacao = await organizacaoAtiva(contexto, 'organizacao'), colecoes = contexto.db, resultado = [];
  for (const organizacao of await colecoes.organizacoes.find({ tipo: 'fabricante', status: 'active' }).toArray()) {
    // Carrega impressoras em impressoras para compor a listagem permitida ao perfil autenticado.
    const impressoras = await colecoes.impressoras.find({ org_id: organizacao._id }).toArray(), ativo = impressoras.filter(impressora => impressora.status !== 'Inativa'), livres = ativo.filter(impressora => impressora.status === 'Disponível');
    // Carrega materiais de doação em materiais para compor a listagem permitida ao perfil autenticado.
    const materiais = await colecoes.materiais.find({ org_id: organizacao._id, quantidade: { $gt: 0 } }).toArray();
    // Conta solicitações em solicitacoes no filtro usado pela regra de acesso ou pelo indicador.
    const emProducao = await colecoes.solicitacoes.countDocuments({ atribuido_org_id: organizacao._id, status: { $in: ['Em análise', 'Aguardando material', 'Em produção', 'Pronta para retirada'] } });
    // Conta as solicitações concluídas para compor os indicadores do parceiro.
    const concluidas = await colecoes.solicitacoes.countDocuments({ atribuido_org_id: organizacao._id, status: 'Concluída' });
    // Conta as peças concluídas deste fabricante para a organização solicitante autenticada.
    const concluidasComVoce = minhaOrganizacao ? await colecoes.solicitacoes.countDocuments({ atribuido_org_id: organizacao._id, requerente_org_id: minhaOrganizacao.org._id, status: 'Concluída' }) : 0;
    resultado.push({ id: String(organizacao._id), nome: organizacao.nome, cidade: cidadeOrganizacao(organizacao), status: livres.length ? 'Disponível' : ativo.length ? 'Capacidade limitada' : 'Indisponível', impressoras: ativo.length, impressoras_livres: livres.length,
      tecnologias: [...new Set(ativo.map(impressora => impressora.tecnologia))].sort().join(', '), materiais: [...new Set(materiais.map(material => material.material))].sort().join(', '), emProducao, concluidas, concluidas_com_voce: concluidasComVoce,
      lista_impressoras: impressoras.map(impressora => ({ nome: impressora.nome, modelo: impressora.modelo || '', tecnologia: impressora.tecnologia, volume: [impressora.largura_mm, impressora.profundidade_mm, impressora.altura_mm].every(Boolean) ? `${impressora.largura_mm} × ${impressora.profundidade_mm} × ${impressora.altura_mm} mm` : '', materiais: impressora.materiais || '', status: impressora.status })),
      materiais_doacao: materiais.map(material => ({ material: material.material, tipo: material.tipo, cor: material.cor || '', quantidade: material.quantidade, unidade: material.unidade, situacao: material.situacao })),
      enderecos: (organizacao.enderecos || []).map(endereco => ({ nome: endereco.nome, cidade: `${endereco.cidade || ''}/${endereco.uf || ''}`, endereco: formatarEndereco(endereco) })), contato: { email: organizacao.email_institucional || '', telefone: organizacao.telefone_institucional || '' } });
  }
  return resultado;
}
/**
 * Encaminhar a mensagem do formulário de contato.
 * Processamento: Valida dados, escolhe destinatário e usa Reply-To do visitante.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Mensagem de confirmação.
 * Falhas: 503 sem configuração, 502 em falha de envio, 422 para entrada inválida.
 */
export async function enviarContato(contexto) {
  // Confere os campos do formulário antes de encaminhar a mensagem de contato.
  const dadosValidados = validar(esquemas.contact, (await contexto.body()).data);
  const destinatario = process.env.CONTATO_EMAIL || process.env.SMTP_FROM || process.env.SMTP_USER;
  conferir(destinatario, 503, 'O envio de mensagens não está configurado.');
  const texto = `Nova mensagem pelo formulário de contato do LABIELOS\n\nNome: ${dadosValidados.primeiroNome.trim()} ${dadosValidados.segundoNome.trim()}\nE-mail: ${dadosValidados.email.trim()}\nAssunto: ${dadosValidados.assunto}\n\n${dadosValidados.mensagem}`;
  const enviado = await (contexto.config.sendEmail || enviarEmail)({ to: destinatario, subject: `[Contato LABIELOS] ${dadosValidados.assunto}`, text: texto, html: `<div style="font-family:Arial;white-space:pre-wrap">${escaparHtml(texto)}</div>`, replyTo: dadosValidados.email.trim() });
  conferir(enviado, 502, 'Não foi possível enviar sua mensagem agora. Tente novamente mais tarde.');
  return { message: 'Mensagem enviada! Responderemos no seu e-mail em breve.' };
}
