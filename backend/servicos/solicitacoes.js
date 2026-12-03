/**
 * LABIELOS — Serviço de solicitações
 * Módulo: servicos/solicitacoes.js
 * Objetivo: Reunir regras de visibilidade e a apresentação dos documentos de solicitação.
 * Responsabilidades: Resolver nomes atuais, montar histórico público, salvar modelos 3D e alterar estados.
 * Integração: Usado pelo controlador de solicitações e pelas coleções relacionadas.
 * Tecnologias e conceitos: ObjectId, arquivos binários, autoria, filtros e atualização atômica.
 */

// Gera o nome exclusivo dos modelos 3D para evitar colisões entre uploads.
import { randomUUID } from 'node:crypto';
// Cria o diretório de modelos e grava o conteúdo binário recebido no upload.
import { mkdir, writeFile } from 'node:fs/promises';
// Confere a extensão e compõe o caminho do modelo em uploads/arquivos3d.
import caminhos from 'node:path';
// Sinaliza os impedimentos da operação com o status HTTP e a mensagem tratados pelo roteador.
import { exigirCondicao as conferir } from "../utilitarios/erros.js";
// Compara referências e reúne os dados de autoria dos eventos da solicitação.
import { mesmoId, camposAutor } from "../utilitarios/auxiliares.js";
// Resolve a organização ativa do usuário para determinar a visibilidade da solicitação.
import { organizacaoAtiva } from "./autenticacao.js";

/**
 * Resolver o nome atual de quem registrou um evento.
 * Processamento: Consulta usuário/organização por ID e usa o texto histórico como alternativa.
 * @param colecoes — referências às coleções, sem recriar seus documentos.
 * @param evento — documento de histórico com autoria e dados de apresentação.
 * @returns Nome legível para a interface.
 * Falhas: Falha de consulta; registros removidos usam alternativa.
 */
export async function autorAtual(colecoes, evento) {
  // Consulta contas em usuarios com as condições da operação; a ausência do documento é tratada pelo controlador.
  const usuarioAtualBanco = evento.autor_user_id ? await colecoes.usuarios.findOne({ _id: evento.autor_user_id }) : null;
  // Consulta organizações em organizacoes com as condições da operação; a ausência do documento é tratada pelo controlador.
  const organizacaoConsultada = evento.autor_org_id ? await colecoes.organizacoes.findOne({ _id: evento.autor_org_id }) : null;
  const nome = usuarioAtualBanco ? `${usuarioAtualBanco.nome || ''} ${usuarioAtualBanco.sobrenome || ''}`.trim() : null;
  return nome && organizacaoConsultada?.nome ? `${nome} (${organizacaoConsultada.nome})` : nome || organizacaoConsultada?.nome || evento.autor || '';
}
/**
 * Selecionar os campos públicos do histórico.
 * Processamento: Resolve autoria e remove referências BSON internas.
 * @param colecoes — referências às coleções, sem recriar seus documentos.
 * @param evento — documento de histórico com autoria e dados de apresentação.
 * @returns Objeto com data, tipo, título, descrição e autor.
 * Falhas: Falha de consulta de autoria.
 */
export async function eventoPublico(colecoes, evento, protocolo, indice) {
  const publico = { data: evento.data, tipo: evento.tipo, titulo: evento.titulo, descricao: evento.descricao, autor: await autorAtual(colecoes, evento) };
  // Anexos novos do histórico ganham URL protegida; o nome em disco não é exposto.
  if (evento.anexo && protocolo !== undefined && indice !== undefined) publico.anexo = { nome: evento.anexo.nome, formato: evento.anexo.formato, tamanho: evento.anexo.tamanho, tipo: evento.anexo.content_type, url: `/api/solicitacoes/${encodeURIComponent(protocolo)}/historico/${indice}/anexo` };
  return publico;
}
/**
 * Montar o contrato público de uma solicitação.
 * Processamento: Resolve nomes e cria URL protegida do arquivo, sem expor caminho interno.
 * @param colecoes — referências às coleções, sem recriar seus documentos.
 * @param documento — documento selecionado para leitura ou atualização conforme a finalidade.
 * @returns Objeto de solicitação esperado pelo front-end.
 * Falhas: Falha de consulta ou documento inconsistente.
 */
export async function solicitacaoPublica(colecoes, documento) {
  // Consulta organizações em organizacoes com as condições da operação; a ausência do documento é tratada pelo controlador.
  const requerente = documento.requerente_org_id ? await colecoes.organizacoes.findOne({ _id: documento.requerente_org_id }) : null;
  // Consulta organizações em organizacoes com as condições da operação; a ausência do documento é tratada pelo controlador.
  const fabricanteAtribuido = documento.atribuido_org_id ? await colecoes.organizacoes.findOne({ _id: documento.atribuido_org_id }) : null;
  const resultado = { protocolo: documento.protocolo, solicitacao: documento.solicitacao, requerente: requerente?.nome || documento.requerente_nome, atribuido: fabricanteAtribuido?.nome || documento.atribuido_nome || null,
    prioridade: documento.prioridade, status: documento.status, categoria: documento.categoria, abertura: documento.abertura, prazo: documento.prazo, material: documento.material, descricao: documento.descricao,
    arquivo3d: documento.arquivo3d ? { nome: documento.arquivo3d.nome, tamanho: documento.arquivo3d.tamanho, formato: documento.arquivo3d.formato, url: `/api/solicitacoes/${encodeURIComponent(documento.protocolo)}/arquivo3d` } : null,
    ultima_atualizacao: documento.ultima_atualizacao, producao: documento.producao || null, concluida_em: documento.concluida_em || null, retirada: documento.retirada || null, ajuste: null };
  if (documento.ajuste) {
    // IDs BSON de autoria são internos; a interface recebe apenas texto.
    resultado.ajuste = { motivo: documento.ajuste.motivo, data: documento.ajuste.data, autor: await autorAtual(colecoes, documento.ajuste) };
  }
  return resultado;
}
/**
 * Impedir leitura de solicitações de outras organizações.
 * Processamento: Permite dono, fabricante atribuído ou fabricante avaliando a fila.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Documento interno permitido.
 * Falhas: 404 para solicitação ausente ou sem visibilidade; 401 sem sessão.
 */
export async function buscarSolicitacaoVisivel(contexto) {
  // Consulta solicitações em solicitacoes com as condições da operação; a ausência do documento é tratada pelo controlador.
  const documento = await contexto.db.solicitacoes.findOne({ protocolo: contexto.params.protocolo });
  conferir(documento, 404, 'Solicitação não encontrada.');
  const solicitante = await organizacaoAtiva(contexto, 'organizacao');
  if (solicitante && mesmoId(documento.requerente_org_id, solicitante.org._id)) return documento;
  const fabricante = await organizacaoAtiva(contexto, 'fabricante');
  conferir(fabricante && (mesmoId(documento.atribuido_org_id, fabricante.org._id) || (documento.status === 'Aberta' && !documento.atribuido_org_id)), 404, 'Solicitação não encontrada.');
  return documento;
}
/**
 * Gravar um arquivo de modelo 3D.
 * Processamento: Confere extensão/tamanho e escolhe nome aleatório no diretório existente.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @param arquivoRecebido — nome, tipo e conteúdo binário do arquivo enviado.
 * @returns Metadados do arquivo para guardar no MongoDB.
 * Falhas: 422 para formato/tamanho ou falha no disco.
 */
export async function salvarArquivo3d(contexto, arquivoRecebido) {
  const extensao = caminhos.extname(arquivoRecebido.filename).slice(1).toLowerCase();
  conferir(['stl', 'obj', '3mf', 'step', 'stp', 'iges', 'igs'].includes(extensao), 422, 'Formato de arquivo 3D não suportado. Use STL, OBJ, 3MF, STEP/STP ou IGES/IGS.');
  conferir(arquivoRecebido.content.length <= 50 * 1024 * 1024, 422, 'Arquivo 3D maior que 50 MB.');
  const nomeDisco = `${randomUUID().replaceAll('-', '')}.${extensao}`, diretorio = caminhos.join(contexto.config.uploadDir, 'arquivos3d');
  // Grava os bytes em uploads; o arquivo é tratado como conteúdo e não executado pelo servidor.
  await mkdir(diretorio, { recursive: true }); 
  // Grava os bytes em uploads; o arquivo é tratado como conteúdo e não executado pelo servidor.
  await writeFile(caminhos.join(diretorio, nomeDisco), arquivoRecebido.content, { flag: 'wx' });
  const quantidadeBytes = arquivoRecebido.content.length;
  return { nome: arquivoRecebido.filename, formato: extensao.toUpperCase(), tamanho: quantidadeBytes < 1024 ? `${quantidadeBytes} B` : quantidadeBytes < 1024 * 1024 ? `${Math.round(quantidadeBytes / 1024)} KB` : `${(quantidadeBytes / 1024 / 1024).toFixed(1)} MB`, arquivo_disco: nomeDisco, content_type: arquivoRecebido.contentType };
}
/**
 * Montar o documento interno de um evento.
 * Processamento: Combina data, descrição e autoria por texto/IDs.
 * @param usuario — documento do usuário obtido pela autenticação.
 * @param organizacao — documento da organização já identificado pelo chamador.
 * @param instante — data/hora de referência.
 * @param tipo — tipo de organização ou de informação exigido.
 * @param titulo — título da mensagem ou do evento.
 * @param descricao — texto que explica o acontecimento registrado no histórico.
 * @returns Objeto de histórico a ser persistido.
 * Efeitos: Não consulta ou grava o banco por si só.
 */
export const montarEvento = (usuario, organizacao, instante, tipo, titulo, descricao) => ({ data: instante, tipo: tipo, titulo: titulo, descricao: descricao, ...camposAutor(usuario, organizacao) });
/**
 * Alterar solicitação e histórico atomicamente.
 * Processamento: Usa findOneAndUpdate com filtro recebido e devolve o documento posterior.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @param filtro — condições que restringem os documentos acessados.
 * @param campos — campos que podem ser alterados.
 * @param historico — evento a acrescentar ao histórico junto da alteração de estado.
 * @param mensagem — texto apresentado ou encaminhado pela operação.
 * @returns Documento atualizado.
 * Falhas: 409 se o estado esperado não foi encontrado ou falha de banco.
 */
export async function alterarEstado(contexto, filtro, campos, historico, mensagem) {
  // Busca e altera um documento atomicamente; quando o filtro exige um estado, impede repetir uma transição já realizada.
  const resultado = await contexto.db.solicitacoes.findOneAndUpdate(filtro, { $set: campos, $push: { historico: historico } }, { returnDocument: 'after', includeResultMetadata: false });
  conferir(resultado, 409, mensagem); 
  return resultado;
}
