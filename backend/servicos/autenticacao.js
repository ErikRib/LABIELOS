/**
 * LABIELOS — Serviço de autenticação
 * Módulo: servicos/autenticacao.js
 * Objetivo: Proteger senhas, identificar sessões e conferir permissões.
 * Responsabilidades: Gerar/verificar hashes, criar/revogar sessões e localizar vínculos ativos.
 * Integração: É usado pelos controladores; armazena sessões no MongoDB.
 * Tecnologias e conceitos: PBKDF2, salt, comparação de tempo constante, cookies HttpOnly e BSON.
 */

// Calcula senha_hash com PBKDF2, compara hashes e protege os tokens das novas sessões com SHA-256.
import { pbkdf2, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
// Adapta PBKDF2 para Promise, permitindo aguardar o cálculo da senha com await.
import { promisify } from 'node:util';
// Sinaliza os impedimentos da operação com o status HTTP e a mensagem tratados pelo roteador.
import { ErroHttp } from "../utilitarios/erros.js";
// Confere e converte identificadores de vínculos e contas para o tipo BSON ObjectId.
import { converterId } from "../utilitarios/auxiliares.js";

// promisify adapta a função PBKDF2 de callback para Promise, para podermos aguardar o hash com await.
const derivarHash = promisify(pbkdf2);
export const nomeCookie = 'labielos_session';

/**
 * Derivar o identificador persistido sem armazenar o token que autoriza o acesso.
 * Recebe o token aleatório enviado apenas ao navegador e retorna seu SHA-256.
 * O prefixo distingue este formato do identificador bruto das sessões antigas.
 * SHA-256 é apropriado aqui porque o token já tem 256 bits aleatórios; senhas
 * humanas continuam usando PBKDF2, com salt e iterações, conforme abaixo.
 */
export function resumirTokenSessao(token) {
  return `sha256:${createHash('sha256').update(token).digest('hex')}`;
}

/**
 * Buscar uma sessão nova pelo hash ou uma sessão antiga ainda válida pelo token.
 * O formato de 43 caracteres corresponde aos 32 bytes base64url já utilizados.
 * Recusar outros formatos também impede usar o hash vazado como se fosse cookie.
 * A leitura de compatibilidade não migra ou altera documentos existentes.
 */
export async function buscarSessao(colecoes, token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return await colecoes.sessoes.findOne({ _id: resumirTokenSessao(token) })
    || await colecoes.sessoes.findOne({ _id: token });
}

/**
 * Revogar a sessão do cookie, cobrindo os formatos novo e legado.
 * Recebe as coleções e o token bruto; não revoga sessões de outros usuários.
 * As duas exclusões permitem sair normalmente antes ou depois desta atualização.
 */
export async function revogarSessao(colecoes, token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return;
  await colecoes.sessoes.deleteOne({ _id: resumirTokenSessao(token) });
  await colecoes.sessoes.deleteOne({ _id: token });
}
/**
 * Proteger a senha antes de armazená-la.
 * Processamento: Gera salt aleatório e deriva 32 bytes com PBKDF2-SHA256, em 200.000 iterações.
 * @param senha — senha recebida, utilizada apenas no cálculo/verificação do hash.
 * @returns Texto pbkdf2$salt$hash compatível com os registros existentes.
 * Falhas: Falha no mecanismo criptográfico ou entrada fora do tipo esperado.
 */
export async function gerarHashSenha(senha) {
  // O salt é aleatório por senha: duas pessoas com a mesma senha recebem hashes diferentes.
  const salt = randomBytes(16).toString('hex');
  // PBKDF2 repete o cálculo 200.000 vezes; o formato permanece compatível com as contas já armazenadas.
  const hash = await derivarHash(senha, Buffer.from(salt, 'hex'), 200000, 32, 'sha256');
  return `pbkdf2$${salt}$${hash.toString('hex')}`;
}
/**
 * Conferir a senha sem recuperar a senha original.
 * Processamento: Lê o formato armazenado, deriva o mesmo hash e compara com tempo constante.
 * @param senha — senha recebida, utilizada apenas no cálculo/verificação do hash.
 * @param hashArmazenado — hash persistido no formato compatível com a versão anterior.
 * @returns Promise booleana; false para texto de hash fora do formato esperado ou senha diferente.
 * Falhas: Entrada que não seja texto ou falha criptográfica; senhas e hashes são dados sensíveis.
 */
export async function verificarSenha(senha, hashArmazenado = '') {
  const [metodo, salt, hash] = hashArmazenado.split('$');
  if (metodo !== 'pbkdf2' || !/^[a-f\d]{32}$/i.test(salt || '') || !/^[a-f\d]{64}$/i.test(hash || '')) return false;
  // PBKDF2 repete o cálculo 200.000 vezes; o formato permanece compatível com as contas já armazenadas.
  const valorAtual = await derivarHash(senha, Buffer.from(salt, 'hex'), 200000, 32, 'sha256');
  // A comparação de tempo constante evita parar no primeiro byte diferente e reduz vazamento de informação por tempo.
  return timingSafeEqual(valorAtual, Buffer.from(hash, 'hex'));
}
/**
 * Obter o identificador da sessão enviado pelo navegador.
 * Processamento: Procura labielos_session no cabeçalho Cookie.
 * @param requisicao — objeto de requisição HTTP do Node.
 * @returns Token encontrado ou undefined.
 * Falhas: Cookie ausente não causa erro nesta função.
 */
export function lerTokenCookie(requisicao) {
  // O navegador devolve o cookie nas requisições seguintes; ele contém apenas o token, não a senha do usuário.
  return (requisicao.headers.cookie || '').split(';').map(trechoCookie => trechoCookie.trim()).find(trechoCookie => trechoCookie.startsWith(`${nomeCookie}=`))?.slice(nomeCookie.length + 1);
}
/**
 * Mandar o navegador remover o cookie da sessão.
 * Processamento: Envia Set-Cookie com Max-Age=0 e as mesmas restrições.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Nenhum valor; altera o cabeçalho da resposta.
 * Falhas: Erro se o cabeçalho já não puder ser alterado.
 */
export function limparCookie(contexto) { 
  // Set-Cookie orienta o navegador; HttpOnly impede leitura pelo JavaScript da página e SameSite limita o envio entre sites.
  contexto.res.setHeader('Set-Cookie', `${nomeCookie}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${contexto.config.secureCookie ? '; Secure' : ''}`); 
}
/**
 * Registrar um usuário autenticado.
 * Processamento: Gera token imprevisível, grava validade no banco e envia cookie HttpOnly.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @param idUsuario — identificador BSON do usuário.
 * @param lembrar — define se o cookie persiste ao fechar o navegador.
 * @returns Promise sem corpo público; o cookie identifica as próximas requisições.
 * Falhas: Falha ao gravar sessão ou enviar cabeçalho.
 */
export async function criarSessao(contexto, idUsuario, lembrar = true) {
  // Bytes aleatórios tornam o identificador imprevisível; não é seguro usar um contador para autenticar sessões.
  // O token de login é aleatório e opaco: seu conteúdo não descreve o usuário nem contém a senha.
  const token = randomBytes(32).toString('base64url');
  // Registra sessões em sessoes; o ID resultante vincula os demais documentos quando necessário.
  // O banco recebe somente o resumo. O token bruto permanece no cookie HttpOnly.
  await contexto.db.sessoes.insertOne({ _id: resumirTokenSessao(token), user_id: idUsuario, criado_em: new Date(), expira_em: new Date(Date.now() + 30 * 86400000) });
  // Set-Cookie orienta o navegador; HttpOnly impede leitura pelo JavaScript da página e SameSite limita o envio entre sites.
  contexto.res.setHeader('Set-Cookie', `${nomeCookie}=${token}; Path=/; HttpOnly; SameSite=Lax${lembrar ? '; Max-Age=2592000' : ''}${contexto.config.secureCookie ? '; Secure' : ''}`);
}
/**
 * Invalidar os acessos de um usuário.
 * Processamento: Remove todos os documentos de sessão com aquele user_id.
 * @param colecoes — referências às coleções, sem recriar seus documentos.
 * @param id — identificador do recurso ou usuário que será selecionado.
 * @returns Promise concluída após a remoção.
 * Falhas: Falha de acesso ao banco.
 */
export async function revogarSessoes(colecoes, id) { 
  // Remove sessões em sessoes correspondentes ao filtro; os documentos de outros usuários ou organizações permanecem intactos.
  await colecoes.sessoes.deleteMany({ user_id: id }); 
}
/**
 * Identificar quem faz a requisição.
 * Processamento: Valida cookie, sessão, expiração e existência do usuário; reaproveita o contexto.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Documento do usuário autenticado.
 * Falhas: Erro 401 sem sessão válida ou sem usuário correspondente.
 */
export async function usuarioAtual(contexto) {
  // Reutilizar o usuário já verificado evita repetir consultas dentro da mesma requisição; não compartilha login entre requisições.
  if (contexto.user) return contexto.user;
  const token = lerTokenCookie(contexto.req);
  if (!token) throw new ErroHttp(401, 'Sessão não encontrada. Faça login novamente.');
  // Localiza o recurso pelo ID e pela organização autenticada antes de permitir a operação.
  const sessao = await buscarSessao(contexto.db, token);
  // Mesmo que o TTL do MongoDB ainda não tenha removido uma sessão vencida, esta comparação impede aceitá-la.
  if (!sessao || sessao.expira_em < new Date()) throw new ErroHttp(401, 'Sessão inválida ou expirada. Faça login novamente.');
  // Consulta contas em usuarios com as condições da operação; a ausência do documento é tratada pelo controlador.
  const usuario = await contexto.db.usuarios.findOne({ _id: sessao.user_id });
  if (!usuario) throw new ErroHttp(401, 'Usuário não encontrado.');
  return contexto.user = usuario;
}
/**
 * Carregar as organizações associadas a um usuário.
 * Processamento: Consulta memberships e busca a organização de cada vínculo.
 * @param colecoes — referências às coleções, sem recriar seus documentos.
 * @param idUsuario — identificador BSON do usuário.
 * @returns Lista de pares membership/org com as chaves internas preservadas.
 * Falhas: Falha de consulta; organizações já ausentes são ignoradas.
 */
export async function listarVinculos(colecoes, idUsuario) {
  const saida = [];
  for (const vinculo of await colecoes.memberships.find({ user_id: idUsuario }).toArray()) {
    // Consulta organizações em organizacoes com as condições da operação; a ausência do documento é tratada pelo controlador.
    const organizacao = await colecoes.organizacoes.findOne({ _id: vinculo.org_id });
    if (organizacao) saida.push({ membership: vinculo, org: organizacao });
  }
  return saida;
}
/**
 * Selecionar o contexto organizacional da operação.
 * Processamento: Busca o primeiro vínculo e organização ativos, filtrando o tipo quando informado.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @param tipo — tipo de organização ou de informação exigido.
 * @returns Par de vínculo/organização ou undefined.
 * Falhas: Erro de autenticação ou consulta.
 */
export async function organizacaoAtiva(contexto, tipo) {
  const usuario = await usuarioAtual(contexto);
  // O cache de vínculos vale somente para o contexto do pedido atual; alteração de permissões será vista no próximo pedido.
  contexto.memberships ||= await listarVinculos(contexto.db, usuario._id);
  return contexto.memberships.find(({ membership: vinculo, org: organizacao }) => vinculo.status === 'active' && organizacao.status === 'active' && (!tipo || organizacao.tipo === tipo));
}
/**
 * Restringir uma operação ao perfil exigido.
 * Processamento: Confere a organização ativa do tipo solicitado.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @param tipo — tipo de organização ou de informação exigido.
 * @returns Contexto com usuário, vínculo e organização.
 * Falhas: Erro 401 sem login ou 403 sem organização permitida.
 */
export async function exigirOrganizacao(contexto, tipo) {
  const item = await organizacaoAtiva(contexto, tipo);
  if (!item) throw new ErroHttp(403, tipo === 'fabricante' ? 'Ação disponível apenas para organizações fabricantes.' : 'Ação disponível apenas para organizações solicitantes.');
  return { ...item, user: contexto.user };
}
/**
 * Proteger uma operação administrativa.
 * Processamento: Confere o ID da rota, o papel admin, o vínculo e a organização ativa.
 * @param contexto — dados internos da requisição: objetos HTTP, banco, parâmetros e configuração.
 * @returns Contexto administrativo.
 * Falhas: Erro 401 sem login ou 403 sem permissão.
 */
export async function exigirAdministrador(contexto) {
  const usuario = await usuarioAtual(contexto);
  const id = converterId(contexto.params.org_id, 403, 'Organização inválida.');
  // Consulta vínculos em memberships com as condições da operação; a ausência do documento é tratada pelo controlador.
  const vinculo = await contexto.db.memberships.findOne({ user_id: usuario._id, org_id: id, role: 'admin', status: 'active' });
  // Consulta organizações em organizacoes com as condições da operação; a ausência do documento é tratada pelo controlador.
  const organizacao = await contexto.db.organizacoes.findOne({ _id: id, status: 'active' });
  if (!vinculo || !organizacao) throw new ErroHttp(403, 'Apenas administradores ativos da organização podem fazer isso.');
  return { user: usuario, org: organizacao, membership: vinculo };
}
