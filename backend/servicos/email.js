/**
 * LABIELOS — Serviço de e-mail
 * Módulo: servicos/email.js
 * Objetivo: Enviar mensagens sem biblioteca externa de e-mail.
 * Responsabilidades: Montar HTML, usar a API Brevo ou conversar com SMTP por conexão protegida.
 * Integração: Chamado no cadastro, recuperação de senha, troca de e-mail e contato.
 * Tecnologias e conceitos: fetch, SMTP, TLS, eventos, filas, Buffer, MIME e Promise.
 */

// Abre uma conexão de rede TCP para conversar com SMTP.
import net from 'node:net';
// Protege a conexão de rede com TLS e verifica o certificado do servidor.
import tls from 'node:tls';
// Aguarda a conclusão da negociação TLS antes de prosseguir na conversa SMTP.
import { once } from 'node:events';
// Gera o separador MIME que distingue as partes texto e HTML do e-mail.
import { randomBytes } from 'node:crypto';

/**
 * Evitar interpretar texto do usuário como marcação HTML.
 * Processamento: Substitui caracteres especiais por entidades.
 * @param valor — valor que será convertido, validado ou formatado.
 * @returns Texto escapado para o corpo de e-mail.
 * Efeitos: Não envia e-mail.
 */
export const escaparHtml = valor => String(valor).replace(/[&<>"']/g, caractere => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[caractere]);
/**
 * Montar a mensagem visual de confirmação.
 * Processamento: Escapa título/nome/código e apresenta validade de 10 minutos.
 * @param titulo — título da mensagem ou do evento.
 * @param codigo — código de confirmação recebido ou gerado.
 * @param nome — nome usado para identificar o campo ou coleção.
 * @returns Texto HTML para o serviço de envio.
 * Efeitos: Não grava nem envia a mensagem.
 */
export function montarEmailCodigo(titulo, codigo, nome = '') {
  return `<html lang="pt-BR"><body style="font-family:Arial;background:#f4f5f7;padding:32px"><div style="max-width:480px;background:white;padding:32px;border-radius:12px"><h2 style="color:#0B2740">LABIELOS · ${escaparHtml(titulo)}</h2><p>Olá${nome ? `, ${escaparHtml(nome)}` : ''}!</p><p>Use o código abaixo para continuar. Ele expira em 10 minutos.</p><p style="background:#0B2740;color:white;padding:20px;font-size:32px;letter-spacing:10px;text-align:center">${escaparHtml(codigo)}</p><p>Se você não pediu isso, ignore este e-mail.</p></div></body></html>`;
}
// Canal SMTP com respostas multilinha e fila, inclusive para mensagens que
// chegam antes de o próximo comando começar a esperar.
/**
 * Organizar a conversa assíncrona com o servidor SMTP.
 * Processamento: Acumula linhas, reconhece respostas completas e resolve quem estiver aguardando.
 * @param conexaoRede — socket da conversa SMTP.
 * @returns Objeto com métodos lerResposta, enviarComando e removerOuvintes.
 * Falhas: Interrupção/timeout ou resposta com código inesperado.
 */
function criarCanalSmtp(conexaoRede) {
  let conteudoAcumulado = '', linhas = [], respostasPendentes = [], aguardando;
  /**
   * Entregar uma resposta ao consumidor do canal SMTP.
   * Processamento: Resolve/rejeita a espera atual; se ninguém espera, guarda o resultado na fila.
   * @param item — resposta SMTP completa ou erro a entregar à função que está aguardando.
   * @returns Nenhum valor; a resposta fica disponível à leitura.
   * Falhas: Um objeto Error rejeita a espera em vez de ser tratado como resposta válida.
   */
  function entregarMensagem(item) { 
    if (aguardando) { 
      const esperaAtual = aguardando; 
      aguardando = null; 
      item instanceof Error ? esperaAtual.reject(item) : esperaAtual.resolve(item); 
    } else respostasPendentes.push(item); 
  }
  const dados = parteRecebida => {
    conteudoAcumulado += parteRecebida.toString('utf8');
    let indice;
    while ((indice = conteudoAcumulado.indexOf('\r\n')) >= 0) {
      const linha = conteudoAcumulado.slice(0, indice); 
      conteudoAcumulado = conteudoAcumulado.slice(indice + 2); 
      linhas.push(linha);
      if (/^\d{3} /.test(linha)) { 
        entregarMensagem({ code: Number(linha.slice(0, 3)), text: linhas.join('\n') }); 
        linhas = []; 
      }
    }
  };
  const erro = () => entregarMensagem(new Error('Conexão SMTP interrompida.'));
  conexaoRede.on('data', dados); 
  conexaoRede.on('error', erro); 
  conexaoRede.on('end', erro);
  conexaoRede.setTimeout(10000, () => conexaoRede.destroy(new Error('Timeout SMTP')));
  return {
    /**
     * Aguardar uma resposta SMTP completa.
     * Processamento: Obtém resposta da fila ou aguarda uma Promise e confere o código.
     * @param codigosAceitos — códigos SMTP que indicam sucesso nesta etapa.
     * @returns Resposta SMTP recebida.
     * Falhas: Conexão interrompida ou código diferente do esperado.
     */
    async lerResposta(codigosAceitos) {
      // Aguarda a etapa assíncrona e encaminha sua conclusão ou falha ao chamador.
      const item = respostasPendentes.length ? respostasPendentes.shift() : await new Promise((resolverPromise, rejeitarPromise) => { 
        aguardando = { resolve: resolverPromise, reject: rejeitarPromise }; 
      });
      if (item instanceof Error) throw item;
      if (!codigosAceitos.includes(item.code)) throw new Error('Resposta SMTP inesperada.');
      return item;
    },
    /**
     * Enviar uma linha do protocolo SMTP.
     * Processamento: Escreve comando com CRLF e aguarda o código esperado.
     * @param texto — comando SMTP que será enviado com a terminação de linha do protocolo.
     * @param codigosAceitos — códigos SMTP que indicam sucesso nesta etapa.
     * @returns Promise da resposta do servidor SMTP.
     * Falhas: Falha de conexão ou resposta inesperada.
     */
    async enviarComando(texto, codigosAceitos = [250]) { 
      conexaoRede.write(`${texto}\r\n`); 
      return this.lerResposta(codigosAceitos); 
    },
    /**
     * Desativar os eventos de um canal SMTP.
     * Processamento: Retira ouvintes e timeout antes de trocar/encerrar a conexão.
     * @returns Nenhum valor.
     * Efeitos: Não altera credenciais nem o conteúdo da mensagem.
     */
    removerOuvintes() { 
      conexaoRede.off('data', dados); 
      conexaoRede.off('error', erro); 
      conexaoRede.off('end', erro); 
      conexaoRede.setTimeout(0); 
    },
  };
}
/**
 * Validar um endereço usado no envelope SMTP.
 * Processamento: Recusa espaços/caracteres que possam quebrar o comando.
 * @param valor — valor que será convertido, validado ou formatado.
 * @returns Texto do endereço validado.
 * Falhas: Error para formato inválido.
 */
function validarEnderecoEmail(valor) {
  if (!/^[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+$/.test(valor || '')) throw new Error('Endereço de e-mail inválido.');
  return valor;
}
/**
 * Enviar mensagem pelo protocolo SMTP.
 * Processamento: Conecta, protege com TLS, autentica se configurado e envia envelope/MIME.
 * Entrada estruturada: { to: destinatario, subject: assunto, text: texto, html, replyTo: responderPara }; as chaves do objeto permanecem compatíveis.
 * @param ambiente — configurações do processo ou ambiente fictício de teste.
 * @returns Promise concluída quando o servidor aceita e encerra a conversa.
 * Falhas: Rede, certificado, autenticação ou resposta SMTP inesperada.
 */
export async function enviarSmtp({ to: destinatario, subject: assunto, text: texto, html, replyTo: responderPara }, ambiente = process.env) {
  const enderecoServidor = ambiente.SMTP_HOST, porta = Number(ambiente.SMTP_PORT || 587);
  const remetente = validarEnderecoEmail(ambiente.SMTP_FROM || ambiente.SMTP_USER); 
  validarEnderecoEmail(destinatario); 
  if (responderPara) validarEnderecoEmail(responderPara);
  let conexaoRede = porta === 465 ? tls.connect({ host: enderecoServidor, port: porta, servername: enderecoServidor }) : net.connect({ host: enderecoServidor, port: porta });
  let canal = criarCanalSmtp(conexaoRede);
  try {
    await canal.lerResposta([220]);
    await canal.enviarComando('EHLO labielos.local');
    // Na porta 465 o TLS começa na conexão; nas demais portas configuradas, STARTTLS protege antes da autenticação.
    if (porta !== 465) {
      await canal.enviarComando('STARTTLS', [220]); 
      canal.removerOuvintes();
      conexaoRede = tls.connect({ socket: conexaoRede, servername: enderecoServidor }); 
      canal = criarCanalSmtp(conexaoRede);
      await once(conexaoRede, 'secureConnect'); 
      await canal.enviarComando('EHLO labielos.local');
    }
    if (ambiente.SMTP_USER && ambiente.SMTP_PASSWORD) {
      // A autenticação SMTP ocorre depois de ativar TLS; Base64 é apenas uma codificação, não criptografia.
      await canal.enviarComando('AUTH LOGIN', [334]);
      // Codifica os dados da autenticação ou da mensagem SMTP em base64; essa codificação não substitui o TLS.
      await canal.enviarComando(Buffer.from(ambiente.SMTP_USER).toString('base64'), [334]);
      // Codifica os dados da autenticação ou da mensagem SMTP em base64; essa codificação não substitui o TLS.
      await canal.enviarComando(Buffer.from(ambiente.SMTP_PASSWORD).toString('base64'), [235]);
    }
    await canal.enviarComando(`MAIL FROM:<${remetente}>`); 
    await canal.enviarComando(`RCPT TO:<${destinatario}>`, [250, 251]);
    await canal.enviarComando('DATA', [354]);
    // Bytes aleatórios tornam o identificador imprevisível; não é seguro usar um contador para autenticar sessões.
    const separador = randomBytes(16).toString('hex');
    const codificarBase64 = valor => Buffer.from(valor).toString('base64').match(/.{1,76}/g)?.join('\r\n') || '';
    // Codifica os dados da autenticação ou da mensagem SMTP em base64; essa codificação não substitui o TLS.
    // MIME organiza as versões texto/HTML da mesma mensagem; Base64 preserva caracteres UTF-8 no conteúdo enviado.
    const mime = [`From: LABIELOS <${remetente}>`, `To: <${destinatario}>`, `Subject: =?UTF-8?B?${Buffer.from(assunto).toString('base64')}?=`,
      `Date: ${new Date().toUTCString()}`, 'MIME-Version: 1.0', ...(responderPara ? [`Reply-To: <${responderPara}>`] : []),
      `Content-Type: multipart/alternative; boundary="${separador}"`, '', `--${separador}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', codificarBase64(texto),
      `--${separador}`, 'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', codificarBase64(html || escaparHtml(texto)), `--${separador}--`, ''].join('\r\n');
    await canal.enviarComando(`${mime}\r\n.`, [250]); 
    await canal.enviarComando('QUIT', [221]);
  } finally { 
    canal.removerOuvintes(); 
    conexaoRede.destroy(); 
  }
}
/**
 * Escolher o transporte configurado.
 * Processamento: Prioriza Brevo e usa SMTP como alternativa de configuração.
 * @param mensagem — texto apresentado ou encaminhado pela operação.
 * @param ambiente — configurações do processo ou ambiente fictício de teste.
 * @returns true se o transporte confirmar; false sem configuração ou em falha capturada.
 * Falhas: Falhas de envio são capturadas sem imprimir credenciais.
 */
export async function enviarEmail(mensagem, ambiente = process.env) {
  try {
    // A configuração mantém a prioridade já existente: Brevo quando há chave; caso contrário, SMTP quando houver host.
    if (ambiente.BREVO_API_KEY) {
      const dadosEnvio = { sender: { name: 'LABIELOS', email: ambiente.SMTP_FROM || ambiente.SMTP_USER || 'no-reply@labielos.local' }, to: [{ email: mensagem.to }], subject: mensagem.subject, textContent: mensagem.text };
      if (mensagem.html) dadosEnvio.htmlContent = mensagem.html;
      if (mensagem.replyTo) dadosEnvio.replyTo = { email: mensagem.replyTo };
      // Serializa o conteúdo exigido pela API HTTPS da Brevo.
      const resposta = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': ambiente.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(dadosEnvio), signal: AbortSignal.timeout(10000) });
      if (!resposta.ok) throw new Error('Falha Brevo');
      return true;
    }
    if (ambiente.SMTP_HOST) { 
      await enviarSmtp(mensagem, ambiente); 
      return true; 
    }
    return false;
  } catch { 
    console.error('[LABIELOS] Não foi possível enviar o e-mail.'); 
    return false; 
  }
}
