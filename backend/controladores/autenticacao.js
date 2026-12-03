/**
 * LABIELOS — Controlador de autenticação e perfil
 * Módulo: controladores/autenticacao.js
 * Objetivo: Atender as rotas de conta, cadastro, login e recuperação de acesso.
 * Responsabilidades: Validar entradas, coordenar banco/sessões/e-mail e montar respostas públicas.
 * Integração: Usa utilitários de validação e serviços de autenticação e e-mail.
 * Tecnologias e conceitos: CRUD MongoDB, códigos com expiração, cookies, hash e permissões.
 */

// Gera os códigos de confirmação e os identificadores dos endereços cadastrados.
import { randomInt, randomUUID } from 'node:crypto';
// Lê e remove fotos legadas em disco; as fotos novas são persistidas em fotos_perfil.
import { readFile, unlink } from 'node:fs/promises';
// Localiza fotos antigas no diretório de uploads e confere seus nomes.
import caminhos from 'node:path';
// Aplica os esquemas de entrada antes de executar as operações da rota.
import { validar, esquemas } from "../utilitarios/validacao.js";
// Sinaliza os impedimentos da operação com o status HTTP e a mensagem tratados pelo roteador.
import { ErroHttp, exigirCondicao as conferir } from "../utilitarios/erros.js";
// Confere e converte identificadores de vínculos e contas para o tipo BSON ObjectId.
import { converterId } from "../utilitarios/auxiliares.js";
// Reutiliza identificação do usuário, vínculos, sessões e proteção de senhas nos fluxos de conta.
import { usuarioAtual, listarVinculos, criarSessao, limparCookie, lerTokenCookie, revogarSessao, revogarSessoes, gerarHashSenha, verificarSenha } from "../servicos/autenticacao.js";
// Encaminha as mensagens de cadastro, recuperação ou contato pelo transporte configurado.
import { montarEmailCodigo, enviarEmail } from "../servicos/email.js";

/**
 * Ler e validar os dados de uma rota de conta.
 * Processamento: Aguarda o corpo HTTP e aplica o esquema recebido.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @param esquema — descrição dos campos e limites permitidos.
 * @returns Dados validados.
 * Falhas: Erro de leitura ou validação HTTP 400/413/415/422.
 */
const lerEntradaValidada = async (contexto, esquema) => validar(esquema, (await contexto.body()).data);
/**
 * Criar um código numérico de confirmação.
 * Processamento: Usa randomInt e completa com zeros à esquerda.
 * @returns Texto com seis dígitos.
 * Falhas: Falha criptográfica inesperada.
 */
const gerarCodigo = () => String(randomInt(1000000)).padStart(6, '0');
/**
 * Conferir se um código ainda pode ser usado.
 * Processamento: Compara conteúdo e expiração do registro.
 * @param registro — documento de confirmação com código e data de expiração.
 * @param codigo — código de confirmação recebido ou gerado.
 * @returns Booleano ou valor falsy se não houver registro.
 * Efeitos: Não grava dados nem confirma o código por si só.
 */
const codigoValido = (registro, codigo) => registro && registro.codigo === codigo && registro.expira_em >= new Date();
/**
 * Encaminhar o e-mail pelo transporte selecionado.
 * Processamento: Usa o transporte de teste injetado quando existe; caso contrário, chama enviarEmail.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @param mensagem — texto apresentado ou encaminhado pela operação.
 * @returns Promise booleana de confirmação do transporte.
 * Falhas: O transporte real captura falhas e retorna false; o teste pode rejeitar para sinalizar falha.
 */
const entregarMensagem = (contexto, mensagem) => (contexto.config.sendEmail || enviarEmail)(mensagem);

/**
 * Autenticar e iniciar uma sessão.
 * Processamento: Confere e-mail/senha e impede acesso exclusivamente pendente.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Objeto message; cookie é enviado no cabeçalho.
 * Falhas: 401 para credenciais inválidas, 403 para ingresso pendente ou falha de banco.
 */
export async function entrar(contexto) {
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const dadosValidados = await lerEntradaValidada(contexto, esquemas.login);
  // Consulta contas em usuarios com as condições da operação; a ausência do documento é tratada pelo controlador.
  const usuario = await contexto.db.usuarios.findOne({ email: dadosValidados.email.toLowerCase() });
  // A senha digitada é comparada ao hash; a aplicação não precisa armazenar nem recuperar a senha em texto puro.
  conferir(usuario && await verificarSenha(dadosValidados.senha, usuario.senha_hash), 401, 'E-mail ou senha inválidos.');
  const itens = await listarVinculos(contexto.db, usuario._id);
  // O ingresso pendente precisa da aprovação do administrador antes de liberar o login sem outro vínculo ativo.
  conferir(itens.some(itemVinculo => itemVinculo.membership.status === 'active' && itemVinculo.org.status === 'active') || !itens.some(itemVinculo => itemVinculo.membership.status === 'pending'), 403, 'Seu acesso ainda não foi aprovado por um administrador da organização.');
  await criarSessao(contexto, usuario._id, dadosValidados.lembrar);
  return { message: 'Login realizado com sucesso.' };
}
/**
 * Criar a conta/vínculo solicitado.
 * Processamento: Confere código/termos, reaproveita conta compatível e cria organização ou ingresso.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns message e acesso_liberado; organização nova recebe sessão.
 * Falhas: 422 para entrada inválida, 409 para conflito ou falha de banco.
 */
export async function cadastrar(contexto) {
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const dadosValidados = await lerEntradaValidada(contexto, esquemas.register), colecoes = contexto.db;
  // O cadastro só continua com o aceite explícito dos termos, conforme a regra já existente.
  conferir(dadosValidados.termos, 422, 'É necessário aceitar os termos de uso.');
  const email = dadosValidados.email.toLowerCase(), agora = new Date();
  // Consulta códigos de cadastro em codigos_verificacao_cadastro com as condições da operação; a ausência do documento é tratada pelo controlador.
  const verificacao = await colecoes.codigos_verificacao_cadastro.findOne({ _id: email });
  // Ter recebido um código não basta: o cadastro exige código confirmado e ainda válido.
  conferir(verificacao?.verificado && codigoValido(verificacao, dadosValidados.verificacao_codigo), 422, 'Confirme seu e-mail antes de continuar.');
  // Consulta contas em usuarios com as condições da operação; a ausência do documento é tratada pelo controlador.
  let usuario = await colecoes.usuarios.findOne({ email });
  // A senha digitada é comparada ao hash; a aplicação não precisa armazenar nem recuperar a senha em texto puro.
  if (usuario) conferir(await verificarSenha(dadosValidados.senha, usuario.senha_hash), 409, 'Este e-mail já tem uma conta. Faça login (ou use "Esqueci minha senha") para continuar.');
  // Validar organização antes de gravar evita contas órfãs em pedidos inválidos.
  let organizacao;
  if (dadosValidados.vinculo === 'existente') {
    const id = converterId(dadosValidados.organizacao_id, 422, 'Selecione uma organização válida.');
    // Consulta organizações em organizacoes com as condições da operação; a ausência do documento é tratada pelo controlador.
    organizacao = await colecoes.organizacoes.findOne({ _id: id, status: 'active', tipo: dadosValidados.tipo });
    conferir(organizacao, 422, 'Organização não encontrada.');
  } else {
    conferir(dadosValidados.nome_organizacao?.trim() && dadosValidados.cnpj, 422, 'Informe os dados da nova organização.');
    const cnpj = dadosValidados.cnpj.replace(/\D/g, ''); 
    conferir(cnpj.length === 14, 422, 'CNPJ inválido.');
    // Consulta organizações em organizacoes com as condições da operação; a ausência do documento é tratada pelo controlador.
    conferir(!await colecoes.organizacoes.findOne({ cnpj, status: { $ne: 'removed' } }), 409, 'Já existe uma organização cadastrada com este CNPJ.');
    conferir(dadosValidados.tipo !== 'fabricante' || dadosValidados.endereco, 422, 'Endereço de retirada é obrigatório para organizações fabricantes.');
    organizacao = { nome: dadosValidados.nome_organizacao.trim(), tipo: dadosValidados.tipo, status: 'active', cnpj, email_institucional: (dadosValidados.email_institucional || '').toLowerCase(), telefone_institucional: dadosValidados.telefone_institucional || '', enderecos: dadosValidados.tipo === 'fabricante' ? [{ id: randomUUID(), nome: 'Sede', ...dadosValidados.endereco }] : [], criado_em: agora };
  }
  if (!usuario) {
    usuario = { nome: dadosValidados.nome.trim(), sobrenome: dadosValidados.sobrenome.trim(), email, senha_hash: await gerarHashSenha(dadosValidados.senha), telefone: '', foto_arquivo: null, criado_em: agora };
    // Registra contas em usuarios; o ID resultante vincula os demais documentos quando necessário.
    usuario._id = (await colecoes.usuarios.insertOne(usuario)).insertedId;
  }
  // Registra organizações em organizacoes; o ID resultante vincula os demais documentos quando necessário.
  if (dadosValidados.vinculo === 'nova') organizacao._id = (await colecoes.organizacoes.insertOne(organizacao)).insertedId;
  const ehNova = dadosValidados.vinculo === 'nova';
  // Registra vínculos em memberships; o ID resultante vincula os demais documentos quando necessário.
  await colecoes.memberships.insertOne({ user_id: usuario._id, org_id: organizacao._id, role: ehNova ? 'admin' : 'member', status: ehNova ? 'active' : 'pending', justification: ehNova ? '' : (dadosValidados.justificativa || '').trim(), job_title: ehNova ? (dadosValidados.cargo || '').trim() : '', created_at: agora, ...(ehNova ? { joined_at: agora, approved_by: null, approved_at: agora } : {}) });
  if (ehNova) await criarSessao(contexto, usuario._id);
  return { message: ehNova ? 'Organização criada com sucesso.' : `Pedido enviado para ${organizacao.nome}. Você poderá entrar assim que um administrador aprovar.`, acesso_liberado: ehNova };
}
/**
 * Montar o perfil público do usuário.
 * Processamento: Carrega vínculos e seleciona dados pessoais permitidos, sem senha_hash.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Objeto user/memberships usado pelo front-end.
 * Falhas: 401 sem sessão ou falha de consulta.
 */
export async function obterPerfil(contexto) {
  const usuarioAtualBanco = await usuarioAtual(contexto), itens = await listarVinculos(contexto.db, usuarioAtualBanco._id);
  const ativo = itens.find(itemVinculo => itemVinculo.membership.status === 'active' && itemVinculo.org.status === 'active');
  const usuario = { id: String(usuarioAtualBanco._id), nome: usuarioAtualBanco.nome || '', sobrenome: usuarioAtualBanco.sobrenome || '', email: usuarioAtualBanco.email || '', telefone: usuarioAtualBanco.telefone || '', organizacao: ativo?.org.nome || null };
  if (usuarioAtualBanco.foto_arquivo) usuario.foto = `/api/me/photo?v=${usuarioAtualBanco.foto_atualizada_em ? Math.floor(usuarioAtualBanco.foto_atualizada_em.getTime() / 1000) : 0}`;
  return { user: usuario, memberships: itens.map(({ membership: vinculo, org: organizacao }) => ({ membership_id: String(vinculo._id), org_id: String(organizacao._id), organization: organizacao.nome, organization_type: organizacao.tipo, organization_status: organizacao.status, role: vinculo.role, membership_status: vinculo.status, job_title: vinculo.job_title || '' })) };
}
/**
 * Alterar os campos públicos permitidos do próprio usuário.
 * Processamento: Valida os campos enviados e usa $set apenas neles.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Mensagem de confirmação.
 * Falhas: 401 sem sessão, 422 para nomes inválidos ou falha de banco.
 */
export async function atualizarPerfil(contexto) {
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const usuarioAtualBanco = await usuarioAtual(contexto), dadosValidados = validar(esquemas.profile, (await contexto.body()).data, true);
  conferir(!('nome' in dadosValidados) || dadosValidados.nome?.trim(), 422, 'Nome não pode ser vazio.');
  conferir(!('sobrenome' in dadosValidados) || dadosValidados.sobrenome?.trim(), 422, 'Sobrenome não pode ser vazio.');
  // Atualiza contas em usuarios apenas nos campos definidos nesta operação.
  if (Object.keys(dadosValidados).length) await contexto.db.usuarios.updateOne({ _id: usuarioAtualBanco._id }, { $set: dadosValidados });
  return { message: 'Perfil atualizado.' };
}
/**
 * Alterar o cargo do próprio vínculo ativo.
 * Processamento: Filtra simultaneamente ID, usuário e status do vínculo.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Mensagem de confirmação.
 * Falhas: 404 se o vínculo não pertence ao usuário ou 422 para cargo inválido.
 */
export async function atualizarCargo(contexto) {
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const usuarioAtualBanco = await usuarioAtual(contexto), dadosValidados = await lerEntradaValidada(contexto, esquemas.cargo);
  // Atualiza vínculos em memberships apenas nos campos definidos nesta operação.
  const retorno = await contexto.db.memberships.updateOne({ _id: converterId(contexto.params.membership_id, 404, 'Vínculo não encontrado.'), user_id: usuarioAtualBanco._id, status: 'active' }, { $set: { job_title: dadosValidados.cargo.trim() } });
  conferir(retorno.matchedCount, 404, 'Vínculo não encontrado.'); 
  return { message: 'Cargo atualizado.' };
}
/**
 * Remover a própria conta respeitando os administradores.
 * Processamento: Impede deixar organização sem admin; encerra vínculos, foto, conta e sessões.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Resposta HTTP 204 sem corpo.
 * Falhas: 409 se for único admin; falhas de autenticação, banco ou arquivo.
 */
export async function excluirConta(contexto) {
  const usuarioAtualBanco = await usuarioAtual(contexto), itens = await listarVinculos(contexto.db, usuarioAtualBanco._id), bloqueios = [];
  for (const { membership: vinculo, org: organizacao } of itens) {
    // Conta os administradores ativos para impedir que a organização fique sem responsável.
    if (vinculo.status === 'active' && organizacao.status === 'active' && vinculo.role === 'admin' && !await contexto.db.memberships.countDocuments({ org_id: organizacao._id, role: 'admin', status: 'active', user_id: { $ne: usuarioAtualBanco._id } })) bloqueios.push(organizacao.nome);
  }
  // Excluir a conta não pode deixar uma organização ativa sem administrador responsável.
  conferir(!bloqueios.length, 409, `Você é o único administrador de ${bloqueios.join(', ')}. Promova outro membro a admin ou remova a organização antes de excluir sua conta.`);
  // Altera todos os documentos que correspondem ao filtro, preservando os demais registros.
  await contexto.db.memberships.updateMany({ user_id: usuarioAtualBanco._id }, { $set: { status: 'removed' } });
  if (usuarioAtualBanco.foto_arquivo && caminhos.basename(usuarioAtualBanco.foto_arquivo) === usuarioAtualBanco.foto_arquivo) await unlink(caminhos.join(contexto.config.uploadDir, 'fotos', usuarioAtualBanco.foto_arquivo)).catch(elemento => { 
    if (elemento.code !== 'ENOENT') throw elemento; 
  });
  // Exclui fotos em fotos_perfil após a verificação de permissão e das condições de remoção.
  await contexto.db.fotos_perfil.deleteOne({ _id: usuarioAtualBanco._id }); 
  // Exclui contas em usuarios após a verificação de permissão e das condições de remoção.
  await contexto.db.usuarios.deleteOne({ _id: usuarioAtualBanco._id });
  await revogarSessoes(contexto.db, usuarioAtualBanco._id); 
  limparCookie(contexto);
}
/**
 * Salvar a foto de perfil no MongoDB.
 * Processamento: Confere MIME/tamanho, substitui binário e atualiza versão para o cache.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Mensagem de confirmação.
 * Falhas: 422 para formato/tamanho ou falha de autenticação/banco.
 */
export async function enviarFoto(contexto) {
  const usuarioAtualBanco = await usuarioAtual(contexto), arquivoRecebido = (await contexto.body()).files.photo;
  const extensao = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[arquivoRecebido?.contentType];
  conferir(extensao, 422, 'Formato de imagem inválido. Use JPG, PNG ou WebP.');
  conferir(arquivoRecebido.content.length <= 2 * 1024 * 1024, 422, 'Imagem maior que 2 MB.');
  // Substitui o documento correspondente; upsert permite cadastrar a foto quando ela ainda não existe.
  await contexto.db.fotos_perfil.replaceOne({ _id: usuarioAtualBanco._id }, { _id: usuarioAtualBanco._id, conteudo: arquivoRecebido.content, mime: arquivoRecebido.contentType }, { upsert: true });
  // Atualiza contas em usuarios apenas nos campos definidos nesta operação.
  await contexto.db.usuarios.updateOne({ _id: usuarioAtualBanco._id }, { $set: { foto_arquivo: `${usuarioAtualBanco._id}.${extensao}`, foto_atualizada_em: new Date() } });
  return { message: 'Foto atualizada.' };
}
/**
 * Entregar a foto do usuário autenticado.
 * Processamento: Lê BSON binário ou o arquivo antigo compatível e define Content-Type.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Resposta HTTP binária, sem serialização JSON.
 * Falhas: 404 sem foto ou falha de autenticação/leitura.
 */
export async function obterFoto(contexto) {
  const usuarioAtualBanco = await usuarioAtual(contexto); 
  conferir(usuarioAtualBanco.foto_arquivo, 404, 'Sem foto cadastrada.');
  // Consulta fotos em fotos_perfil com as condições da operação; a ausência do documento é tratada pelo controlador.
  const foto = await contexto.db.fotos_perfil.findOne({ _id: usuarioAtualBanco._id });
  let conteudo, mime;
  if (foto) { 
    // Recupera os bytes da foto BSON para enviá-los com o tipo de imagem registrado.
    conteudo = Buffer.isBuffer(foto.conteudo) ? foto.conteudo : Buffer.from(foto.conteudo.buffer); 
    mime = foto.mime; 
  }
  else {
    conferir(caminhos.basename(usuarioAtualBanco.foto_arquivo) === usuarioAtualBanco.foto_arquivo, 404, 'Sem foto cadastrada.');
    try { 
      // Lê a foto legada em disco quando não há conteúdo correspondente em fotos_perfil.
      conteudo = await readFile(caminhos.join(contexto.config.uploadDir, 'fotos', usuarioAtualBanco.foto_arquivo)); 
    } catch { 
      throw new ErroHttp(404, 'Sem foto cadastrada.'); 
    }
    mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' }[caminhos.extname(usuarioAtualBanco.foto_arquivo)] || 'application/octet-stream';
  }
  contexto.res.setHeader('Cache-Control', 'private, no-cache'); 
  contexto.res.setHeader('Content-Type', mime); 
  contexto.res.end(conteudo);
}
/**
 * Preparar a troca do e-mail da conta.
 * Processamento: Confere senha/unicidade, grava código de 15 minutos e tenta enviar ao e-mail atual.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Mensagem de orientação.
 * Falhas: 401 para senha incorreta, 409 para e-mail ocupado, 422 para entrada inválida.
 */
export async function iniciarTrocaEmail(contexto) {
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const usuarioAtualBanco = await usuarioAtual(contexto), dadosValidados = await lerEntradaValidada(contexto, esquemas.emailStart), email = dadosValidados.novo_email.toLowerCase();
  // A senha digitada é comparada ao hash; a aplicação não precisa armazenar nem recuperar a senha em texto puro.
  conferir(await verificarSenha(dadosValidados.senha_atual, usuarioAtualBanco.senha_hash), 401, 'Senha atual incorreta.');
  conferir(email !== usuarioAtualBanco.email, 422, 'Informe um e-mail diferente do atual.');
  // Consulta contas em usuarios com as condições da operação; a ausência do documento é tratada pelo controlador.
  conferir(!await contexto.db.usuarios.findOne({ email }), 409, 'Já existe uma conta com este e-mail.');
  const codigo = gerarCodigo();
  // Atualiza contas em usuarios apenas nos campos definidos nesta operação.
  await contexto.db.usuarios.updateOne({ _id: usuarioAtualBanco._id }, { $set: { pendente_novo_email: email, pendente_codigo_email: codigo, pendente_codigo_expira: new Date(Date.now() + 15 * 60000) } });
  const enviado = await entregarMensagem(contexto, { to: usuarioAtualBanco.email, subject: 'Confirmação de troca de e-mail — LABIELOS', text: `Seu código é ${codigo}. Válido por 15 minutos.`, html: `<p>Confirme a troca de e-mail com o código <b>${codigo}</b>. Válido por 15 minutos.</p>` });
  if (!enviado && contexto.config.demoCodes) console.log(`[LABIELOS] Código de troca de e-mail: ${codigo}`);
  return { message: enviado ? 'Enviamos um código de confirmação para seu e-mail atual.' : 'Código de confirmação disponível no console do servidor em modo demonstração.' };
}
/**
 * Confirmar o novo e-mail.
 * Processamento: Confere código/expiração, troca o e-mail e revoga todas as sessões.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Mensagem pedindo novo login.
 * Falhas: 422 sem troca válida, conflito de unicidade ou falha de banco.
 */
export async function confirmarTrocaEmail(contexto) {
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const usuarioAtualBanco = await usuarioAtual(contexto), dadosValidados = await lerEntradaValidada(contexto, esquemas.emailConfirm);
  conferir(usuarioAtualBanco.pendente_novo_email && usuarioAtualBanco.pendente_codigo_email && usuarioAtualBanco.pendente_codigo_expira >= new Date(), 422, 'Nenhuma troca de e-mail pendente, ou o código expirou.');
  conferir(dadosValidados.codigo === usuarioAtualBanco.pendente_codigo_email, 422, 'Código incorreto.');
  // Atualiza contas em usuarios apenas nos campos definidos nesta operação.
  await contexto.db.usuarios.updateOne({ _id: usuarioAtualBanco._id }, { $set: { email: usuarioAtualBanco.pendente_novo_email }, $unset: { pendente_novo_email: '', pendente_codigo_email: '', pendente_codigo_expira: '' } });
  await revogarSessoes(contexto.db, usuarioAtualBanco._id); 
  return { message: 'E-mail atualizado. Faça login novamente.' };
}
/**
 * Alterar a senha do usuário autenticado.
 * Processamento: Confere senha atual, gera novo hash e revoga sessões.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Mensagem pedindo novo login.
 * Falhas: 401 para senha incorreta ou 422 para nova senha inválida.
 */
export async function trocarSenha(contexto) {
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const usuarioAtualBanco = await usuarioAtual(contexto), dadosValidados = await lerEntradaValidada(contexto, esquemas.password);
  // A senha digitada é comparada ao hash; a aplicação não precisa armazenar nem recuperar a senha em texto puro.
  conferir(await verificarSenha(dadosValidados.senha_atual, usuarioAtualBanco.senha_hash), 401, 'Senha atual incorreta.');
  // Atualiza contas em usuarios apenas nos campos definidos nesta operação.
  await contexto.db.usuarios.updateOne({ _id: usuarioAtualBanco._id }, { $set: { senha_hash: await gerarHashSenha(dadosValidados.nova_senha) } });
  await revogarSessoes(contexto.db, usuarioAtualBanco._id); 
  return { message: 'Senha atualizada. Faça login novamente.' };
}
/**
 * Encerrar a sessão do navegador.
 * Processamento: Remove a sessão do token recebido e limpa o cookie.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Mensagem de encerramento.
 * Falhas: Falha de banco; cookie ausente é tolerado.
 */
export async function sair(contexto) {
  const token = lerTokenCookie(contexto.req); 
  // Exclui o recurso pertencente ao fabricante autenticado; deletedCount permite detectar um ID inexistente.
  if (token) await revogarSessao(contexto.db, token);
  limparCookie(contexto); 
  return { message: 'Sessão encerrada.' };
}
/**
 * Preparar a confirmação de cadastro.
 * Processamento: Grava código com validade de 10 minutos e tenta envio.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns enviado e codigo; código só aparece quando o modo demonstração permite.
 * Falhas: 422 para e-mail inválido ou falha de banco.
 */
export async function iniciarVerificacaoEmail(contexto) {
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const dadosValidados = await lerEntradaValidada(contexto, esquemas.email), email = dadosValidados.email.toLowerCase(), codigo = gerarCodigo();
  // Atualiza códigos de cadastro em codigos_verificacao_cadastro apenas nos campos definidos nesta operação.
  await contexto.db.codigos_verificacao_cadastro.updateOne({ _id: email }, { $set: { codigo: codigo, expira_em: new Date(Date.now() + 600000), verificado: false } }, { upsert: true });
  const enviado = await entregarMensagem(contexto, { to: email, subject: 'Confirme seu e-mail — LABIELOS', text: `Seu código de confirmação de cadastro é ${codigo}. Ele vale por 10 minutos.`, html: montarEmailCodigo('Confirmação de cadastro', codigo) });
  return { enviado: enviado, codigo: !enviado && contexto.config.demoCodes ? codigo : null };
}
/**
 * Confirmar que o código de cadastro confere.
 * Processamento: Lê o registro e marca verificado=true quando ainda válido.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Mensagem de confirmação.
 * Falhas: 400 para código incorreto/expirado ou 422 para formato inválido.
 */
export async function confirmarVerificacaoEmail(contexto) {
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const dadosValidados = await lerEntradaValidada(contexto, esquemas.code), email = dadosValidados.email.toLowerCase();
  // Consulta códigos de cadastro em codigos_verificacao_cadastro com as condições da operação; a ausência do documento é tratada pelo controlador.
  conferir(codigoValido(await contexto.db.codigos_verificacao_cadastro.findOne({ _id: email }), dadosValidados.codigo), 400, 'Código inválido ou expirado.');
  // Atualiza códigos de cadastro em codigos_verificacao_cadastro apenas nos campos definidos nesta operação.
  await contexto.db.codigos_verificacao_cadastro.updateOne({ _id: email }, { $set: { verificado: true } }); 
  return { message: 'E-mail confirmado.' };
}
/**
 * Iniciar recuperação sem exigir sessão.
 * Processamento: Gera código, grava apenas para conta existente e tenta envio.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns enviado/codigo conforme o modo demonstração.
 * Falhas: 422 para e-mail inválido; ausência de conta não gera erro específico.
 */
export async function solicitarRecuperacaoSenha(contexto) {
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const dadosValidados = await lerEntradaValidada(contexto, esquemas.email), email = dadosValidados.email.toLowerCase(), codigo = gerarCodigo();
  // Consulta contas em usuarios com as condições da operação; a ausência do documento é tratada pelo controlador.
  const usuarioAtualBanco = await contexto.db.usuarios.findOne({ email }); 
  let enviado = false;
  if (usuarioAtualBanco) {
    // Atualiza códigos de recuperação em codigos_recuperacao apenas nos campos definidos nesta operação.
    await contexto.db.codigos_recuperacao.updateOne({ _id: email }, { $set: { codigo: codigo, expira_em: new Date(Date.now() + 600000), verificado: false } }, { upsert: true });
    enviado = await entregarMensagem(contexto, { to: email, subject: 'Recuperação de senha — LABIELOS', text: `Seu código de recuperação de senha é ${codigo}. Ele vale por 10 minutos.`, html: montarEmailCodigo('Recuperação de senha', codigo, usuarioAtualBanco.nome) });
  }
  return { enviado: enviado, codigo: !enviado && contexto.config.demoCodes ? codigo : null };
}
/**
 * Validar o código antes da redefinição.
 * Processamento: Confere código/expiração e marca o registro como verificado.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Mensagem de confirmação.
 * Falhas: 400 para código inválido ou expirado.
 */
export async function verificarCodigoRecuperacao(contexto) {
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const dadosValidados = await lerEntradaValidada(contexto, esquemas.code), email = dadosValidados.email.toLowerCase();
  // Consulta códigos de recuperação em codigos_recuperacao com as condições da operação; a ausência do documento é tratada pelo controlador.
  conferir(codigoValido(await contexto.db.codigos_recuperacao.findOne({ _id: email }), dadosValidados.codigo), 400, 'Código inválido ou expirado.');
  // Atualiza códigos de recuperação em codigos_recuperacao apenas nos campos definidos nesta operação.
  await contexto.db.codigos_recuperacao.updateOne({ _id: email }, { $set: { verificado: true } }); 
  return { message: 'Código verificado.' };
}
/**
 * Gravar a senha após recuperação verificada.
 * Processamento: Exige código confirmado, gera hash, remove código e revoga sessões.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Mensagem de sucesso.
 * Falhas: 400 sem código válido/verificado ou 422 para senha inválida.
 */
export async function redefinirSenha(contexto) {
  // Seleciona os campos permitidos e valida os valores antes de executar a operação da rota.
  const dadosValidados = await lerEntradaValidada(contexto, esquemas.reset), email = dadosValidados.email.toLowerCase();
  // Consulta códigos de recuperação em codigos_recuperacao e contas em usuarios com as condições da operação; a ausência do documento é tratada pelo controlador.
  const registro = await contexto.db.codigos_recuperacao.findOne({ _id: email }), usuarioAtualBanco = await contexto.db.usuarios.findOne({ email });
  conferir(usuarioAtualBanco && registro?.verificado && codigoValido(registro, dadosValidados.codigo), 400, 'Código inválido ou expirado.');
  // Atualiza contas em usuarios apenas nos campos definidos nesta operação.
  await contexto.db.usuarios.updateOne({ _id: usuarioAtualBanco._id }, { $set: { senha_hash: await gerarHashSenha(dadosValidados.nova_senha) } });
  // Exclui códigos de recuperação em codigos_recuperacao após a verificação de permissão e das condições de remoção.
  await contexto.db.codigos_recuperacao.deleteOne({ _id: email }); 
  await revogarSessoes(contexto.db, usuarioAtualBanco._id);
  return { message: 'Senha redefinida com sucesso.' };
}
