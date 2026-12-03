/**
 * LABIELOS — Controlador de solicitações
 * Módulo: controladores/solicitacoes.js
 * Objetivo: Atender o ciclo da solicitação, da fila até a aprovação.
 * Responsabilidades: Validar entradas e permissões, alterar estados, registrar histórico e concluir produção.
 * Integração: Usa autenticação, serviços de solicitações, arquivos e transações MongoDB.
 * Tecnologias e conceitos: Estados de negócio, atualizações atômicas, CRUD, upload e transação.
 */

// Resolve o diretório local e confere os nomes dos arquivos referenciados pela solicitação.
import caminhos from 'node:path';
// Grava anexos do histórico e lê os modelos 3D autorizados para download.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
// Gera nomes exclusivos para os anexos adicionados ao histórico da solicitação.
import { randomUUID } from 'node:crypto';
// Aplica os esquemas de entrada antes de executar as operações da rota.
import { esquemas, validar } from "../utilitarios/validacao.js";
// Sinaliza os impedimentos da operação com o status HTTP e a mensagem tratados pelo roteador.
import { exigirCondicao as conferir, ErroHttp } from "../utilitarios/erros.js";
// Reutiliza a conversão de IDs e as formatações necessárias aos documentos apresentados por este módulo.
import { formatarDataBrasileira, validarPrazo, converterId, formatarEndereco, calcularSituacao } from "../utilitarios/auxiliares.js";
// Identifica a sessão e confere os vínculos exigidos pelas operações deste módulo.
import { usuarioAtual, organizacaoAtiva, exigirOrganizacao } from "../servicos/autenticacao.js";
// Aplica visibilidade, apresentação pública e transições das solicitações.
import { buscarSolicitacaoVisivel, salvarArquivo3d, solicitacaoPublica, eventoPublico, alterarEstado, montarEvento as criarEvento } from "../servicos/solicitacoes.js";

/**
 * Registrar uma nova solicitação.
 * Processamento: Valida solicitante, prazo/arquivo e obtém protocolo sequencial.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Solicitação pública com status Aberta.
 * Falhas: 401/403 sem acesso, 422 para dados/arquivo inválidos ou falha de banco/disco.
 */
export async function criar(contexto) {
  const { user: usuario, org: organizacao } = await exigirOrganizacao(contexto, 'organizacao'), { data: dados, files: arquivos } = await contexto.body();
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const dadosValidados = validar(esquemas.request, dados); 
  validarPrazo(dadosValidados.prazo);
  const arquivo = arquivos.arquivo3d ? await salvarArquivo3d(contexto, arquivos.arquivo3d) : null;
  // Busca e altera um documento atomicamente; quando o filtro exige um estado, impede repetir uma transição já realizada.
  const contador = await contexto.db.contadores.findOneAndUpdate({ _id: 'solicitacoes' }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after', includeResultMetadata: false });
  const agora = formatarDataBrasileira(), documento = { ...dadosValidados, prazo: dadosValidados.prazo || 'A definir', material: dadosValidados.material || 'A definir', protocolo: `#${String(contador.seq).padStart(4, '0')}`, requerente_org_id: organizacao._id, requerente_nome: organizacao.nome, atribuido_org_id: null, atribuido_nome: null, status: 'Aberta', abertura: formatarDataBrasileira(new Date(), false), ultima_atualizacao: agora, arquivo3d: arquivo, producao: null, concluida_em: null, retirada: null, ajuste: null,
    historico: [criarEvento(usuario, organizacao, agora, 'Criação', 'Solicitação criada', `Solicitação registrada por ${organizacao.nome} e enviada para a fila de novas solicitações.`)] };
  // Registra solicitações em solicitacoes; o ID resultante vincula os demais documentos quando necessário.
  await contexto.db.solicitacoes.insertOne(documento); 
  return solicitacaoPublica(contexto.db, documento);
}
/**
 * Listar solicitações do contexto ativo.
 * Processamento: Filtra pelo solicitante dono ou fabricante atribuído.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Lista pública ordenada de solicitações.
 * Falhas: 401/403 sem contexto permitido ou falha de consulta.
 */
export async function listar(contexto) {
  await usuarioAtual(contexto); 
  const solicitante = await organizacaoAtiva(contexto, 'organizacao'); 
  let filtro;
  if (solicitante) filtro = { requerente_org_id: solicitante.org._id };
  else { 
    const fabricante = await organizacaoAtiva(contexto, 'fabricante'); 
    conferir(fabricante, 403, 'Nenhuma organização ativa associada à sua conta.'); 
    filtro = { atribuido_org_id: fabricante.org._id }; 
  }
  // Carrega solicitações em solicitacoes para compor a listagem permitida ao perfil autenticado.
  return Promise.all((await contexto.db.solicitacoes.find(filtro).sort({ _id: -1 }).toArray()).map(dadosValidados => solicitacaoPublica(contexto.db, dadosValidados)));
}
/**
 * Consultar solicitações abertas para fabricantes.
 * Processamento: Filtra status Aberta sem fabricante atribuído.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Lista de solicitações públicas.
 * Falhas: 401/403 sem perfil fabricante ou falha de consulta.
 */
export async function fila(contexto) {
  await exigirOrganizacao(contexto, 'fabricante');
  // Carrega solicitações em solicitacoes para compor a listagem permitida ao perfil autenticado.
  return Promise.all((await contexto.db.solicitacoes.find({ status: 'Aberta', atribuido_org_id: null }).sort({ _id: -1 }).toArray()).map(dadosValidados => solicitacaoPublica(contexto.db, dadosValidados)));
}
/**
 * Consultar os detalhes de uma solicitação visível.
 * Processamento: Exige sessão, verifica visibilidade e monta o contrato público.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Solicitação pública.
 * Falhas: 401 sem login ou 404 sem visibilidade.
 */
export async function obter(contexto) { 
  await usuarioAtual(contexto); 
  return solicitacaoPublica(contexto.db, await buscarSolicitacaoVisivel(contexto)); 
}
/**
 * Editar campos permitidos de uma solicitação própria.
 * Processamento: Valida PATCH/arquivo e registra evento sem aceitar troca livre de status/dono.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Solicitação pública atualizada.
 * Falhas: 404 sem solicitação própria, 422 para dados inválidos ou 401/403 sem acesso.
 */
export async function atualizar(contexto) {
  const { user: usuario, org: organizacao } = await exigirOrganizacao(contexto, 'organizacao');
  // Consulta solicitações em solicitacoes com as condições da operação; a ausência do documento é tratada pelo controlador.
  const documento = await contexto.db.solicitacoes.findOne({ protocolo: contexto.params.protocolo, requerente_org_id: organizacao._id }); 
  conferir(documento, 404, 'Solicitação não encontrada.');
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const { data: dados, files: arquivos } = await contexto.body(), campos = validar(esquemas.request, dados, true);
  if ('prazo' in campos) validarPrazo(campos.prazo);
  if (arquivos.arquivo3d) campos.arquivo3d = await salvarArquivo3d(contexto, arquivos.arquivo3d);
  campos.ultima_atualizacao = formatarDataBrasileira();
  const atualizado = await alterarEstado(contexto, { _id: documento._id }, campos, criarEvento(usuario, organizacao, campos.ultima_atualizacao, 'Edição', 'Solicitação editada', 'Os dados da solicitação foram atualizados.'), 'Solicitação não encontrada.');
  return solicitacaoPublica(contexto.db, atualizado);
}
/**
 * Assumir uma solicitação da fila.
 * Processamento: Atualiza com filtro de estado esperado para impedir dois aceites.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Solicitação pública em análise.
 * Falhas: 404 sem solicitação ou 409 se outro aceite já ocorreu.
 */
export async function aceitar(contexto) {
  const { user: usuario, org: organizacao } = await exigirOrganizacao(contexto, 'fabricante'), agora = formatarDataBrasileira(), protocolo = contexto.params.protocolo;
  // Consulta solicitações em solicitacoes com as condições da operação; a ausência do documento é tratada pelo controlador.
  conferir(await contexto.db.solicitacoes.findOne({ protocolo }), 404, 'Solicitação não encontrada.');
  const dadosValidados = await alterarEstado(contexto, { protocolo, status: 'Aberta', atribuido_org_id: null }, { atribuido_org_id: organizacao._id, atribuido_nome: organizacao.nome, status: 'Em análise', ultima_atualizacao: agora },
  criarEvento(usuario, organizacao, agora, 'Atribuição', `Aceita por ${organizacao.nome}`, 'A solicitação saiu da fila e virou demanda do parceiro.'), 'Esta solicitação já foi aceita por outro parceiro.');
  return solicitacaoPublica(contexto.db, dadosValidados);
}
/**
 * Devolver uma demanda ainda em análise.
 * Processamento: Confere fabricante atribuído e limpa a atribuição.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Solicitação pública aberta novamente.
 * Falhas: 409 para estado/dono incompatível ou 401/403 sem acesso.
 */
export async function devolverFila(contexto) {
  const { user: usuario, org: organizacao } = await exigirOrganizacao(contexto, 'fabricante'), agora = formatarDataBrasileira();
  const dadosValidados = await alterarEstado(contexto, { protocolo: contexto.params.protocolo, status: 'Em análise', atribuido_org_id: organizacao._id }, { atribuido_org_id: null, atribuido_nome: null, status: 'Aberta', ultima_atualizacao: agora },
  criarEvento(usuario, organizacao, agora, 'Atribuição', 'Devolvida à fila', `${organizacao.nome} devolveu a solicitação para a fila global.`), 'Só é possível devolver uma solicitação que você aceitou e que ainda está em análise.');
  return solicitacaoPublica(contexto.db, dadosValidados);
}
/**
 * Localizar demanda do fabricante no estado esperado.
 * Processamento: Consulta protocolo/dono e compara status.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @param organizacao — documento da organização já identificado pelo chamador.
 * @param estadoHttp — código HTTP apropriado ao resultado/erro.
 * @param mensagem — texto apresentado ou encaminhado pela operação.
 * @returns Documento interno da solicitação.
 * Falhas: 404 sem demanda própria ou 409 para estado diferente.
 */
async function buscarDemandaAtribuida(contexto, organizacao, estadoHttp, mensagem) {
  // Consulta solicitações em solicitacoes com as condições da operação; a ausência do documento é tratada pelo controlador.
  const dadosValidados = await contexto.db.solicitacoes.findOne({ protocolo: contexto.params.protocolo, atribuido_org_id: organizacao._id });
  conferir(dadosValidados, 404, 'Solicitação não encontrada.'); 
  conferir(dadosValidados.status === estadoHttp, 409, mensagem); 
  return dadosValidados;
}
/**
 * Escolher um endereço da organização.
 * Processamento: Usa o ID informado ou o único endereço disponível.
 * @param organizacao — documento da organização já identificado pelo chamador.
 * @param id — identificador do recurso ou usuário que será selecionado.
 * @param mensagem — texto apresentado ou encaminhado pela operação.
 * @returns Endereço selecionado.
 * Falhas: 422 quando não existe uma seleção válida.
 */
function selecionarEndereco(organizacao, id, mensagem) {
  const itens = organizacao.enderecos || [], selecionado = id ? itens.find(endereco => endereco.id === id) : itens.length === 1 ? itens[0] : null;
  conferir(selecionado, 422, mensagem); 
  return selecionado;
}
/**
 * Preparar a produção e a origem do material.
 * Processamento: Exige análise, impressora válida e material/endereço; registra histórico.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Solicitação em produção ou aguardando material.
 * Falhas: 404/409 para demanda/estado; 422 para impressora/material/endereço inválido.
 */
export async function iniciarProducao(contexto) {
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const { user: usuario, org: organizacao } = await exigirOrganizacao(contexto, 'fabricante'), dadosValidados = validar(esquemas.start, (await contexto.body()).data);
  const documento = await buscarDemandaAtribuida(contexto, organizacao, 'Em análise', 'Só é possível iniciar a produção de uma solicitação em análise.');
  // Consulta impressoras em impressoras com as condições da operação; a ausência do documento é tratada pelo controlador.
  const impressora = await contexto.db.impressoras.findOne({ _id: converterId(dadosValidados.impressora_id, 422, 'Impressora inválida.'), org_id: organizacao._id });
  conferir(impressora && !['Inativa', 'Em manutenção'].includes(impressora.status), 422, 'Selecione uma impressora da sua organização que não esteja inativa nem em manutenção.');
  const producao = { impressora: { id: String(impressora._id), nome: impressora.nome, modelo: impressora.modelo || '', tecnologia: impressora.tecnologia } }, agora = formatarDataBrasileira();
  let estadoHttp, historico;
  if (dadosValidados.origem_material === 'doacao') {
    // Consulta materiais de doação em materiais com as condições da operação; a ausência do documento é tratada pelo controlador.
    const material = await contexto.db.materiais.findOne({ _id: converterId(dadosValidados.material_id, 422, 'Selecione um material do estoque de doação.'), org_id: organizacao._id });
    conferir(material && material.quantidade > 0, 422, 'Material indisponível no estoque.');
    producao.material = { origem: 'doacao', id: String(material._id), nome: material.material + (material.cor ? ` · ${material.cor}` : ''), tipo: material.tipo, quantidade_usada: 0 };
    estadoHttp = 'Em produção'; 
    historico = criarEvento(usuario, organizacao, agora, 'Status', 'Produção iniciada', `Produção iniciada na impressora ${impressora.nome} com material doado (${material.material}).`);
  } else {
    const especificacao = (dadosValidados.especificacao || '').trim(); 
    conferir(especificacao.length >= 3, 422, 'Descreva o material que precisa ser entregue (mínimo 3 caracteres).');
    const endereco = selecionarEndereco(organizacao, dadosValidados.endereco_id, 'Selecione o endereço de entrega do material.');
    producao.material = { origem: 'solicitante', nome: especificacao, especificacao: especificacao, entrega: { local: endereco.nome, endereco: formatarEndereco(endereco) }, recebido_em: null };
    estadoHttp = 'Aguardando material'; 
    historico = criarEvento(usuario, organizacao, agora, 'Status', 'Aguardando material do solicitante', `É necessário entregar: ${especificacao}. Local de entrega: ${endereco.nome} — ${formatarEndereco(endereco)}.`);
  }
  const atualizado = await alterarEstado(contexto, { _id: documento._id, status: 'Em análise' }, { status: estadoHttp, producao: producao, ultima_atualizacao: agora }, historico, 'A solicitação já mudou de status.');
  // Atualiza impressoras em impressoras apenas nos campos definidos nesta operação.
  if (estadoHttp === 'Em produção') await contexto.db.impressoras.updateOne({ _id: impressora._id }, { $set: { status: 'Em uso' } });
  return solicitacaoPublica(contexto.db, atualizado);
}
/**
 * Iniciar produção após a entrega do material.
 * Processamento: Exige Aguardando material, registra recebimento e marca impressora em uso.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Solicitação pública em produção.
 * Falhas: 409 para estado diferente ou 404 sem demanda própria.
 */
export async function receberMaterial(contexto) {
  const { user: usuario, org: organizacao } = await exigirOrganizacao(contexto, 'fabricante');
  const documento = await buscarDemandaAtribuida(contexto, organizacao, 'Aguardando material', 'A solicitação não está aguardando material.'), agora = formatarDataBrasileira();
  const producao = documento.producao; 
  producao.material.recebido_em = agora;
  const atualizado = await alterarEstado(contexto, { _id: documento._id, status: 'Aguardando material' }, { status: 'Em produção', producao: producao, ultima_atualizacao: agora }, criarEvento(usuario, organizacao, agora, 'Status', 'Material recebido — produção iniciada', 'O material entregue pelo solicitante foi recebido e a produção foi iniciada.'), 'A solicitação já mudou de status.');
  // Atualiza impressoras em impressoras apenas nos campos definidos nesta operação.
  if (producao.impressora?.id) await contexto.db.impressoras.updateOne({ _id: converterId(producao.impressora.id) }, { $set: { status: 'Em uso' } });
  return solicitacaoPublica(contexto.db, atualizado);
}
/**
 * Concluir a produção sem deixar baixa parcial de estoque.
 * Processamento: Executa atualização da demanda, estoque e impressora na mesma transação.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Solicitação pública pronta para retirada.
 * Falhas: 409 para mudança concorrente; 422 para estoque/endereço/quantidade inválidos.
 */
export async function concluirProducao(contexto) {
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const { user: usuario, org: organizacao } = await exigirOrganizacao(contexto, 'fabricante'), dadosValidados = validar(esquemas.finish, (await contexto.body()).data);
  // Em Atlas, estoque, demanda e impressora são atualizados na mesma transação.
  // O servidor normal injeta a transação real; o cenário de teste injeta o dublê apropriado sem alterar a regra do controlador.
  const executar = contexto.config.transaction || (operacao => operacao(contexto.db));
  return executar(async colecoes => {
    const contextoTransacao = { ...contexto, db: colecoes }, documento = await buscarDemandaAtribuida(contextoTransacao, organizacao, 'Em produção', 'Só é possível concluir uma produção em andamento.');
    conferir(organizacao.enderecos?.length, 422, 'Cadastre um endereço de retirada antes de concluir a produção.');
    const endereco = selecionarEndereco(organizacao, dadosValidados.endereco_id, dadosValidados.endereco_id ? 'Endereço de retirada inválido.' : 'Selecione o endereço de retirada.');
    const producao = documento.producao || {}, material = producao.material || {}; 
    let descricaoMaterial = '';
    // Material doado exige baixa de estoque; material fornecido pelo solicitante segue a etapa de recebimento já existente.
    if (material.origem === 'doacao') {
      conferir(dadosValidados.quantidade_usada > 0, 422, 'Informe a quantidade de material usada.');
      // Consulta materiais de doação em materiais com as condições da operação; a ausência do documento é tratada pelo controlador.
      const item = material.id ? await colecoes.materiais.findOne({ _id: converterId(material.id), org_id: organizacao._id }) : null;
      if (item) {
        const proximaQuantidade = item.quantidade - dadosValidados.quantidade_usada;
        // O consumo não pode tornar o estoque negativo; quantidade insuficiente interrompe a transação.
        conferir(proximaQuantidade >= 0, 422, `Quantidade maior que o estoque disponível (${item.quantidade} ${item.unidade}).`);
        // A alteração numérica usa $inc no banco; o filtro ainda exige o estoque/estado necessário para esta operação.
        const retorno = await colecoes.materiais.updateOne({ _id: item._id, quantidade: { $gte: dadosValidados.quantidade_usada } }, { $inc: { quantidade: -dadosValidados.quantidade_usada }, $set: { situacao: calcularSituacao(proximaQuantidade, item.estoque_minimo) } });
        conferir(retorno.matchedCount, 409, 'O estoque mudou. Atualize a página e tente novamente.');
        descricaoMaterial = ` Material usado: ${dadosValidados.quantidade_usada} ${item.unidade} de ${item.material}${item.cor ? ` · ${item.cor}` : ''} (baixado do estoque de doação).`;
      } else descricaoMaterial = ` Material usado: ${dadosValidados.quantidade_usada} ${material.nome || ''} (item removido do estoque).`;
      material.quantidade_usada = (material.quantidade_usada || 0) + dadosValidados.quantidade_usada; 
      producao.material = material;
    }
    const agora = formatarDataBrasileira(), retirada = { local: endereco.nome, endereco: formatarEndereco(endereco), instrucoes: dadosValidados.instrucoes || '', parceiro: organizacao.nome, telefone: organizacao.telefone_institucional || '', data: agora };
    const descricao = `A produção foi concluída e a peça está disponível para retirada em ${endereco.nome}: ${formatarEndereco(endereco)}.${dadosValidados.instrucoes ? ` Instruções: ${dadosValidados.instrucoes}.` : ''}${descricaoMaterial}`;
    const atualizado = await alterarEstado(contextoTransacao, { _id: documento._id, status: 'Em produção' }, { status: 'Pronta para retirada', retirada: retirada, ajuste: null, producao: producao, ultima_atualizacao: agora }, criarEvento(usuario, organizacao, agora, 'Retirada', 'Disponível para retirada', descricao), 'A solicitação já mudou de status.');
    const idImpressora = producao.impressora?.id;
    // Atualiza solicitações em solicitacoes e impressoras em impressoras apenas nos campos definidos nesta operação.
    if (idImpressora && !await colecoes.solicitacoes.countDocuments({ _id: { $ne: documento._id }, status: 'Em produção', 'producao.impressora.id': idImpressora })) await colecoes.impressoras.updateOne({ _id: converterId(idImpressora) }, { $set: { status: 'Disponível' } });
    return solicitacaoPublica(colecoes, atualizado);
  });
}
/**
 * Encerrar a solicitação após aceitar a peça.
 * Processamento: Exige dono solicitante e Pronta para retirada; grava conclusão e histórico.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Solicitação pública concluída.
 * Falhas: 409 para estado/dono incompatível ou 401/403 sem acesso.
 */
export async function aprovar(contexto) {
  const { user: usuario, org: organizacao } = await exigirOrganizacao(contexto, 'organizacao'), agora = formatarDataBrasileira();
  const dadosValidados = await alterarEstado(contexto, { protocolo: contexto.params.protocolo, requerente_org_id: organizacao._id, status: 'Pronta para retirada' }, { status: 'Concluída', concluida_em: agora, ultima_atualizacao: agora }, criarEvento(usuario, organizacao, agora, 'Aprovação', 'Peça aprovada', 'A organização solicitante aprovou a peça recebida.'), 'Só é possível aprovar uma peça que esteja pronta para retirada.');
  return solicitacaoPublica(contexto.db, dadosValidados);
}
/**
 * Solicitar ajuste da peça recebida.
 * Processamento: Valida motivo, volta à produção e marca impressora em uso.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Solicitação pública com ajuste.
 * Falhas: 422 para motivo inválido; 409 para estado/dono incompatível.
 */
export async function reprovar(contexto) {
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const { user: usuario, org: organizacao } = await exigirOrganizacao(contexto, 'organizacao'), dadosValidados = validar(esquemas.reject, (await contexto.body()).data), agora = formatarDataBrasileira();
  const historico = criarEvento(usuario, organizacao, agora, 'Devolução', 'Devolvida para ajuste', `Motivo: ${dadosValidados.motivo}`);
  const resultado = await alterarEstado(contexto, { protocolo: contexto.params.protocolo, requerente_org_id: organizacao._id, status: 'Pronta para retirada' }, { status: 'Em produção', retirada: null, ajuste: { motivo: dadosValidados.motivo, data: agora, autor: historico.autor, autor_user_id: usuario._id, autor_org_id: organizacao._id }, ultima_atualizacao: agora }, historico, 'Só é possível devolver para ajuste uma peça que esteja pronta para retirada.');
  // Atualiza impressoras em impressoras apenas nos campos definidos nesta operação.
  if (resultado.producao?.impressora?.id) await contexto.db.impressoras.updateOne({ _id: converterId(resultado.producao.impressora.id) }, { $set: { status: 'Em uso' } });
  return solicitacaoPublica(contexto.db, resultado);
}
/**
 * Consultar os eventos visíveis da solicitação.
 * Processamento: Aplica permissão e resolve os nomes atuais dos autores.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Lista de eventos públicos.
 * Falhas: 404 sem solicitação visível ou 401 sem login.
 */
export async function historico(contexto) { 
  await usuarioAtual(contexto); 
  const documento = await buscarSolicitacaoVisivel(contexto);
  return Promise.all((documento.historico || []).map((endereco, indice) => eventoPublico(contexto.db, endereco, documento.protocolo, indice)));
}
/**
 * Registrar comentário ou anexo na solicitação.
 * Processamento: Confere visibilidade, lê texto/arquivo e acrescenta evento.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Evento público adicionado.
 * Falhas: 422 sem conteúdo; 404 sem visibilidade; falha de banco/disco.
 */
export async function adicionarHistorico(contexto) {
  const usuario = await usuarioAtual(contexto), documento = await buscarSolicitacaoVisivel(contexto), { data: dados, files: arquivos } = await contexto.body(), arquivo = arquivos.arquivo;
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const dadosValidados = validar(esquemas.history, dados), mensagem = dadosValidados.mensagem.trim(); 
  conferir(mensagem || arquivo, 422, 'Escreva uma mensagem ou anexe um arquivo.');
  const solicitante = await organizacaoAtiva(contexto, 'organizacao'), fabricante = await organizacaoAtiva(contexto, 'fabricante');
  const organizacao = solicitante && String(documento.requerente_org_id) === String(solicitante.org._id) ? solicitante.org : fabricante?.org;
  let anexo = null;
  if (arquivo) {
    const nomeOriginal = caminhos.win32.basename(arquivo.filename || '');
    const extensao = caminhos.extname(nomeOriginal).slice(1).toLowerCase();
    conferir(TIPOS_ANEXO_HISTORICO[extensao], 422, 'Formato de anexo não suportado. Use modelos 3D (STL, OBJ, 3MF, STEP/STP, IGES/IGS), imagens (PNG, JPG, WEBP, GIF) ou PDF.');
    conferir(arquivo.content.length <= 50 * 1024 * 1024, 422, 'Anexo maior que 50 MB.');
    const diretorio = caminhos.join(contexto.config.uploadDir, 'arquivos3d'), nomeDisco = `${randomUUID().replaceAll('-', '')}.${extensao}`;
    // Grava os bytes em uploads; o arquivo é tratado como conteúdo e não executado pelo servidor.
    await mkdir(diretorio, { recursive: true });
    await writeFile(caminhos.join(diretorio, nomeDisco), arquivo.content, { flag: 'wx' });
    const bytes = arquivo.content.length;
    anexo = { nome: nomeOriginal, formato: extensao.toUpperCase(), tamanho: bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`, arquivo_disco: nomeDisco, content_type: TIPOS_ANEXO_HISTORICO[extensao] };
  }
  const endereco = criarEvento(usuario, organizacao, formatarDataBrasileira(), arquivo ? 'Anexo' : 'Comentário', arquivo ? 'Anexo adicionado' : 'Comentário', arquivo ? `${mensagem} (anexo: ${anexo.nome})`.trim() : mensagem);
  if (anexo) endereco.anexo = anexo;
  // Atualiza solicitações em solicitacoes apenas nos campos definidos nesta operação.
  await contexto.db.solicitacoes.updateOne({ _id: documento._id }, { $push: { historico: endereco } });
  return eventoPublico(contexto.db, endereco, documento.protocolo, (documento.historico || []).length);
}
// Tipos aceitos nos anexos do histórico; o Content-Type servido vem desta tabela, não do navegador.
const TIPOS_ANEXO_HISTORICO = {
  stl: 'model/stl', obj: 'model/obj', '3mf': 'model/3mf', step: 'model/step', stp: 'model/step', iges: 'model/iges', igs: 'model/iges',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf',
};
/**
 * Entregar um anexo do histórico.
 * Processamento: Confere sessão/visibilidade, localiza o evento pelo índice e lê o arquivo referenciado.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Resposta binária; imagens e PDF abrem no navegador, os demais são baixados.
 * Falhas: 404 sem anexo/visibilidade ou 401 sem login.
 */
export async function baixarAnexoHistorico(contexto) {
  await usuarioAtual(contexto);
  const documento = await buscarSolicitacaoVisivel(contexto), indice = Number(contexto.params.indice);
  const anexo = Number.isInteger(indice) && indice >= 0 ? (documento.historico || [])[indice]?.anexo : null;
  conferir(anexo && caminhos.basename(anexo.arquivo_disco) === anexo.arquivo_disco, 404, 'Anexo não encontrado.');
  let conteudo;
  try {
    conteudo = await readFile(caminhos.join(contexto.config.uploadDir, 'arquivos3d', anexo.arquivo_disco));
  } catch {
    throw new ErroHttp(404, 'Arquivo não encontrado no servidor.');
  }
  const tipo = anexo.content_type || 'application/octet-stream', exibir = /^(image\/(png|jpeg|webp|gif)|application\/pdf)$/.test(tipo);
  contexto.res.setHeader('Content-Type', tipo);
  contexto.res.setHeader('X-Content-Type-Options', 'nosniff');
  contexto.res.setHeader('Content-Disposition', `${exibir ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(anexo.nome).replaceAll("'", '%27')}`);
  contexto.res.end(conteudo);
}
/**
 * Entregar o modelo 3D protegido.
 * Processamento: Confere sessão/visibilidade e lê o arquivo referenciado.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Resposta binária com nome original para download.
 * Falhas: 404 sem arquivo/visibilidade ou 401 sem login.
 */
export async function baixarArquivo(contexto) {
  await usuarioAtual(contexto); 
  const documento = await buscarSolicitacaoVisivel(contexto), arquivo = documento.arquivo3d;
  conferir(arquivo, 404, 'Esta solicitação não tem arquivo 3D.');
  conferir(caminhos.basename(arquivo.arquivo_disco) === arquivo.arquivo_disco, 404, 'Arquivo não encontrado no servidor.');
  let conteudo; 
  try { 
    // Lê o modelo 3D cuja visibilidade e referência local já foram conferidas.
    conteudo = await readFile(caminhos.join(contexto.config.uploadDir, 'arquivos3d', arquivo.arquivo_disco)); 
  } catch { 
    throw new ErroHttp(404, 'Arquivo não encontrado no servidor.'); 
  }
  contexto.res.setHeader('Content-Type', arquivo.content_type || 'application/octet-stream');
  contexto.res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(arquivo.nome).replaceAll("'", '%27')}`);
  contexto.res.end(conteudo);
}
