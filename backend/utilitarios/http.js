/**
 * LABIELOS — Servidor HTTP e leitura de dados
 * Módulo: utilitarios/http.js
 * Objetivo: Implementar a camada HTTP manualmente, sem framework.
 * Responsabilidades: Localizar rotas, ler JSON/multipart, aplicar CORS, responder e servir arquivos públicos.
 * Integração: Chama os controladores e converte seus resultados em respostas HTTP.
 * Tecnologias e conceitos: node:http, eventos, Promise, Buffer, JSON, URLs e códigos HTTP.
 */

// Cria o servidor que recebe os pedidos do site e da API; a seleção das rotas é feita neste módulo.
import { createServer } from 'node:http';
// Obtém o caminho real e lê os arquivos públicos permitidos, sem publicar backend ou uploads diretamente.
import { readFile, stat, realpath } from 'node:fs/promises';
// Resolve os caminhos dos arquivos públicos em relação à raiz da aplicação.
import caminhos from 'node:path';
// Sinaliza os impedimentos da operação com o status HTTP e a mensagem tratados pelo roteador.
import { ErroHttp } from "./erros.js";
// Usa ../configuracao.js para carregar configurações sem escrever no arquivo .env.
import { raizProjeto, configuracao } from "../configuracao.js";

const tiposMime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.pdf': 'application/pdf' };
/**
 * Enviar uma resposta HTTP padronizada.
 * Processamento: Define status/tipo e transforma o valor JavaScript em texto JSON.
 * @param resposta — objeto de resposta HTTP do Node.
 * @param estadoHttp — código HTTP apropriado ao resultado/erro.
 * @param dados — conteúdo de dados desta operação.
 * @returns Não retorna dados; encerra a resposta HTTP.
 * Falhas: Serialização de um valor não suportado ou conexão já encerrada.
 */
export function responderJson(resposta, estadoHttp, dados) {
  // O código HTTP comunica o resultado ao cliente; ele é independente do texto JSON enviado no corpo.
  resposta.statusCode = estadoHttp;
  // HTTP 204 representa sucesso sem conteúdo: o navegador não deve receber um JSON nesta resposta.
  if (estadoHttp === 204) return resposta.end();
  resposta.setHeader('Content-Type', 'application/json; charset=utf-8');
  // Converte o resultado do controlador no corpo JSON recebido pelo front-end.
  resposta.end(JSON.stringify(dados));
}
/**
 * Ler os dados enviados pelo cliente.
 * Processamento: Acumula partes recebidas, limita o tamanho e interpreta JSON ou multipart.
 * @param requisicao — objeto de requisição HTTP do Node.
 * @param limite — tamanho máximo admitido em bytes.
 * @returns Promise com propriedades data e files, preservadas como interface interna.
 * Falhas: Corpo excessivo, requisição interrompida, JSON inválido ou tipo não aceito.
 */
export async function lerCorpo(requisicao, limite = 52 * 1024 * 1024) {
  // Aguarda todos os eventos do corpo HTTP antes de disponibilizar os dados ao controlador.
  const conteudoAcumulado = await new Promise((resolverPromise, rejeitarPromise) => {
    const partesRecebidas = []; 
    let tamanho = 0;
    // Ao terminar ou falhar a leitura, retiramos os eventos para não processar o mesmo corpo novamente.
    const limparOuvintes = () => { 
      requisicao.off('data', dados); 
      requisicao.off('end', fim); 
      requisicao.off('error', falhar); 
      requisicao.off('aborted', interrompida); 
    };
    const falhar = erro => { 
      limparOuvintes(); 
      rejeitarPromise(erro); 
    };
    const interrompida = () => falhar(new ErroHttp(400, 'Requisição interrompida.'));
    const dados = parteRecebida => {
      tamanho += parteRecebida.length;
      // O limite evita acumular uma requisição sem tamanho controlado; o erro será convertido em resposta 413.
      if (tamanho > limite) { 
        limparOuvintes(); 
        requisicao.resume(); 
        rejeitarPromise(new ErroHttp(413, 'Corpo da requisição maior que o limite permitido.')); 
      }
      else partesRecebidas.push(parteRecebida);
    };
    const fim = () => { 
      limparOuvintes(); 
      // Reúne os blocos binários recebidos para interpretar o corpo HTTP completo, preservando os bytes dos arquivos.
      resolverPromise(Buffer.concat(partesRecebidas)); 
    };
    // O corpo pode chegar em várias partes (eventos data); end indica que todas chegaram e aborted indica interrupção.
    requisicao.on('data', dados); 
    requisicao.once('end', fim); 
    requisicao.once('error', falhar); 
    requisicao.once('aborted', interrompida);
  });
  if (!conteudoAcumulado.length) return { data: {}, files: {} };
  const tipo = requisicao.headers['content-type'] || '';
  // Multipart é o formato usado pelo front quando há arquivo; JSON é usado nas demais chamadas com dados.
  if (tipo.startsWith('multipart/form-data')) return interpretarMultipart(conteudoAcumulado, tipo);
  if (!/^application\/json(?:;|$)/i.test(tipo)) throw new ErroHttp(415, 'Use application/json ou multipart/form-data.');
  try { 
    // Interpreta o corpo JSON antes da validação; a exceção de sintaxe é convertida em erro HTTP 400.
    return { data: JSON.parse(conteudoAcumulado.toString('utf8')), files: {} }; 
  }
  catch { 
    throw new ErroHttp(400, 'JSON inválido.'); 
  }
}
// Parser binário: nunca converte o conteúdo de arquivos para texto.
/**
 * Separar campos e arquivos de um formulário.
 * Processamento: Localiza cabeçalhos e limites diretamente no Buffer, sem corromper arquivos.
 * @param conteudoAcumulado — bytes ou texto acumulado para interpretação.
 * @param tipo — tipo de organização ou de informação exigido.
 * @returns Objeto com campos de texto e arquivos binários.
 * Falhas: Boundary ausente, estrutura incompleta, campos repetidos ou tamanho inválido.
 */
export function interpretarMultipart(conteudoAcumulado, tipo) {
  // O boundary é informado no Content-Type e separa os campos do formulário; ele não é o nome do arquivo.
  const separador = /boundary=(?:"([^"\r\n]+)"|([^;\s\r\n]+))/i.exec(tipo);
  if (!separador || (separador[1] || separador[2]).length > 200) throw new ErroHttp(400, 'Boundary multipart inválido.');
  // Converte o boundary em bytes para localizar separações sem transformar o arquivo inteiro em texto.
  const marcador = Buffer.from(`--${separador[1] || separador[2]}`);
  // Inclui a quebra de linha anterior ao boundary para delimitar corretamente o conteúdo de cada parte.
  const delimitador = Buffer.concat([Buffer.from('\r\n'), marcador]);
  // Objetos sem protótipo permitem usar os nomes dos campos recebidos sem herdar propriedades especiais do Object.
  const dados = Object.create(null), arquivos = Object.create(null);
  let posicao = 0, quantidade = 0;
  if (!conteudoAcumulado.subarray(0, marcador.length).equals(marcador)) throw new ErroHttp(400, 'Multipart inválido.');
  while (true) {
    posicao += marcador.length;
    if (conteudoAcumulado.subarray(posicao, posicao + 2).toString() === '--') break;
    if (conteudoAcumulado.subarray(posicao, posicao + 2).toString() !== '\r\n') throw new ErroHttp(400, 'Multipart inválido.');
    posicao += 2;
    const fimCabecalhos = conteudoAcumulado.indexOf('\r\n\r\n', posicao);
    if (fimCabecalhos < 0 || fimCabecalhos - posicao > 16384 || ++quantidade > 100) throw new ErroHttp(400, 'Cabeçalhos multipart inválidos.');
    const cabecalhos = conteudoAcumulado.subarray(posicao, fimCabecalhos).toString('utf8');
    const disposicao = /^content-disposition:\s*form-data;([^\r\n]*)/im.exec(cabecalhos)?.[1];
    const nome = /(?:^|;)\s*name="([^"\r\n]+)"/.exec(disposicao || '')?.[1];
    const nomeArquivo = /(?:^|;)\s*filename="([^"\r\n]*)"/.exec(disposicao || '')?.[1];
    if (!nome || Object.hasOwn(dados, nome) || Object.hasOwn(arquivos, nome)) throw new ErroHttp(400, 'Campo multipart inválido ou repetido.');
    const inicioConteudo = fimCabecalhos + 4;
    let fim = conteudoAcumulado.indexOf(delimitador, inicioConteudo);
    // Um prefixo igual ao boundary dentro do arquivo só delimita se terminar
    // em CRLF ou --, como exige a sintaxe multipart.
    while (fim >= 0 && !['\r\n', '--'].includes(conteudoAcumulado.subarray(fim + delimitador.length, fim + delimitador.length + 2).toString())) fim = conteudoAcumulado.indexOf(delimitador, fim + 1);
    if (fim < 0) throw new ErroHttp(400, 'Multipart incompleto.');
    // subarray seleciona os bytes do arquivo sem convertê-los para texto; isso preserva o binário original.
    const conteudo = conteudoAcumulado.subarray(inicioConteudo, fim);
    if (nomeArquivo) arquivos[nome] = { filename: caminhos.win32.basename(nomeArquivo), content: conteudo, contentType: /^content-type:\s*([^\r\n]+)/im.exec(cabecalhos)?.[1].trim() || 'application/octet-stream' };
    else if (nomeArquivo === undefined) {
      if (conteudo.length > 1024 * 1024) throw new ErroHttp(413, 'Campo de formulário muito grande.');
      dados[nome] = conteudo.toString('utf8');
    }
    posicao = fim + 2;
  }
  return { data: dados, files: arquivos };
}
/**
 * Entregar um arquivo permitido do front-end.
 * Processamento: Confere pasta, caminho real e tipo do arquivo antes de ler seu conteúdo.
 * @param requisicao — objeto de requisição HTTP do Node.
 * @param resposta — objeto de resposta HTTP do Node.
 * @param caminhoUrl — caminho solicitado pelo navegador.
 * @returns Encerra a resposta com o arquivo, ou sem corpo em HEAD.
 * Falhas: Caminho privado/inexistente, método não aceito ou falha de leitura.
 */
async function servirArquivoPublico(requisicao, resposta, caminhoUrl) {
  if (!['GET', 'HEAD'].includes(requisicao.method)) throw new ErroHttp(404, 'Rota não encontrada.');
  // A lista de pastas permitidas serve apenas arquivos do site; código interno, .env e uploads protegidos não são públicos.
  const caminhoLimpo = caminhoUrl === '/' ? '/index.html' : caminhoUrl;
  // Lista explícita: backend, .env, fontes internas e uploads nunca são públicos.
  if (!(caminhoLimpo === '/index.html' || /^\/(html|css|js|content)\//.test(caminhoLimpo)) || caminhoLimpo.includes('\\') || caminhoLimpo.includes('\0') || caminhoLimpo.split('/').some(parte => parte.startsWith('.') || parte === '..')) throw new ErroHttp(404, 'Arquivo não encontrado.');
  const nomeArquivo = caminhos.resolve(raizProjeto, `.${caminhoLimpo}`);
  // O caminho real é conferido para impedir escapar da pasta do projeto por atalhos ou caminhos manipulados.
  const raizReal = await realpath(raizProjeto);
  let arquivoReal;
  try { 
    arquivoReal = await realpath(nomeArquivo); 
  } catch { 
    throw new ErroHttp(404, 'Arquivo não encontrado.'); 
  }
  if (!arquivoReal.startsWith(raizReal + caminhos.sep) || !(await stat(arquivoReal)).isFile()) throw new ErroHttp(404, 'Arquivo não encontrado.');
  resposta.setHeader('Content-Type', tiposMime[caminhos.extname(nomeArquivo).toLowerCase()] || 'application/octet-stream');
  if (requisicao.method === 'HEAD') return resposta.end();
  // Lê o arquivo permitido para compor a resposta HTTP.
  resposta.end(await readFile(arquivoReal));
}
/**
 * Criar o servidor manual da aplicação.
 * Processamento: Prepara as rotas e trata cada requisição, origem, corpo e resposta.
 * @param rotas — tabela dos caminhos, métodos e controladores.
 * @param colecoes — referências às coleções, sem recriar seus documentos.
 * @param opcoes — opções adicionais da operação.
 * @returns Objeto Server do módulo nativo http, ainda sem escutar uma porta.
 * Falhas: Erros de cada requisição são convertidos em JSON pelo próprio servidor.
 */
export function criarServidorHttp(rotas, colecoes, opcoes = {}) {
  const configuracoes = { ...configuracao, ...opcoes };
  const rotasPreparadas = rotas.map(rota => ({ ...rota, segments: rota.path.split('/') }));
  // Esta função é chamada para cada requisição; método, URL e cookie pertencem a esse pedido específico.
  const servidor = createServer(async (requisicao, resposta) => {
    resposta.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const origem = requisicao.headers.origin;
      const mesmaOrigem = origem && origem === `${requisicao.socket.encrypted ? 'https' : 'http'}://${requisicao.headers.host}`;
      // A origem extra precisa constar na configuração; essa checagem de navegador não substitui o login exigido pelas rotas.
      if (origem && !mesmaOrigem && !configuracoes.origins.includes(origem)) throw new ErroHttp(403, 'Origem não permitida.');
      if (origem) {
        // CORS informa ao navegador qual origem pode usar a resposta; não substitui autenticação nem permissão de usuário.
        resposta.setHeader('Access-Control-Allow-Origin', origem);
        resposta.setHeader('Access-Control-Allow-Credentials', 'true');
        resposta.setHeader('Vary', 'Origin');
      }
      // OPTIONS responde à consulta prévia de CORS. PUT não está entre os métodos cadastrados na API atual.
      if (requisicao.method === 'OPTIONS') {
        resposta.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, PATCH, DELETE, OPTIONS');
        resposta.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        return responderJson(resposta, 204);
      }
      let url;
      try { 
        // URL separa caminho e parâmetros da requisição, em vez de comparar o endereço inteiro como texto.
        url = new URL(requisicao.url, 'http://localhost'); 
      } catch { 
        throw new ErroHttp(400, 'URL inválida.'); 
      }
      let segmentos;
      try { 
        segmentos = url.pathname.replace(/\/$/, '').split('/').map(decodeURIComponent); 
      } catch { 
        throw new ErroHttp(400, 'URL inválida.'); 
      }
      if (segmentos.some(trecho => trecho.includes('/') || trecho.includes('\\') || trecho.includes('\0'))) throw new ErroHttp(400, 'URL inválida.');
      let rotasCompativeis = [];
      for (const rota of rotasPreparadas) {
        if (rota.segments.length === segmentos.length && rota.segments.every((trecho, indice) => trecho.startsWith(':') || trecho === segmentos[indice])) rotasCompativeis.push(rota);
      }
      // O mesmo caminho pode ter GET e PATCH; o verbo HTTP determina qual função deve ser chamada.
      const rota = rotasCompativeis.find(retorno => retorno.method === requisicao.method);
      if (!rota) {
        if (rotasCompativeis.length) { 
          resposta.setHeader('Allow', rotasCompativeis.map(retorno => retorno.method).join(', ')); 
          throw new ErroHttp(405, 'Método não permitido.'); 
        }
        if (segmentos[1] === 'api') throw new ErroHttp(404, 'Rota não encontrada.');
        return await servirArquivoPublico(requisicao, resposta, decodeURIComponent(url.pathname));
      }
      // Trechos como :protocolo e :org_id são extraídos do caminho e enviados ao controlador, sem alterar os endpoints.
      const parametros = Object.fromEntries(rota.segments.flatMap((trecho, indice) => trecho.startsWith(':') ? [[trecho.slice(1), segmentos[indice]]] : []));
      // Contexto reúne apenas dados desta requisição: HTTP, coleções, parâmetros, query string, opções e status esperado.
      const contexto = { req: requisicao, res: resposta, db: colecoes, params: parametros, query: url.searchParams, config: configuracoes, status: rota.status || 200 };
      let corpo;
      // O corpo é lido uma única vez; chamadas seguintes reaproveitam a mesma Promise para não consumir o fluxo novamente.
      contexto.body = () => corpo ||= lerCorpo(requisicao);
      // O controlador recebe o contexto deste pedido; await aguarda a consulta/regra antes de produzir a resposta.
      const resultado = await rota.handler(contexto);
      if (!resposta.writableEnded) responderJson(resposta, contexto.status, resultado);
    } catch (erro) {
      if (resposta.writableEnded) return;
      if (resposta.headersSent) return resposta.destroy();
      // Erros previstos mantêm seu status; duplicidade MongoDB (11000) vira 409; falhas inesperadas viram 500 sem detalhes sensíveis.
      const estadoHttp = erro.status || (erro.code === 11000 ? 409 : 500);
      if (estadoHttp >= 500) console.error('[LABIELOS] Falha na requisição:', erro.name);
      responderJson(resposta, estadoHttp, { detail: erro.status ? erro.message : estadoHttp === 409 ? 'E-mail, CNPJ ou protocolo já cadastrado.' : 'Não foi possível concluir a operação.' });
    }
  });
  servidor.requestTimeout = 30000;
  servidor.headersTimeout = 15000;
  return servidor;
}
