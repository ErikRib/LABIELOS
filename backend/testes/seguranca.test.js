/**
 * LABIELOS — Testes de segurança e formatos
 * Módulo: testes/seguranca.test.js
 * Objetivo: Conferir proteção de senhas, validações, multipart e montagem do envio Brevo.
 * Responsabilidades: Testar casos corretos/incorretos sem enviar e-mails reais.
 * Integração: Importa funções reais dos serviços e utilitários.
 * Tecnologias e conceitos: Vetores de hash, assert, Buffer e transporte de e-mail simulado.
 */

// Executa casos de senha, validação, multipart e envio simulado de e-mail.
import test from 'node:test';
// Compara os resultados de segurança aos valores esperados pelos cenários.
import assert from 'node:assert/strict';
// Calcula o vetor de referência usado para conferir a compatibilidade dos hashes de senha.
import { pbkdf2Sync } from 'node:crypto';
// Exercita a derivação e a verificação de senhas com o formato PBKDF2 utilizado pelas contas.
import { gerarHashSenha, verificarSenha } from "../servicos/autenticacao.js";
// Exercita os esquemas de entrada com tipos inválidos, campos extras e valores padrão.
import { validar, esquemas } from "../utilitarios/validacao.js";
// Exercita o parser multipart real com bytes de arquivo e entradas malformadas.
import { interpretarMultipart } from "../utilitarios/http.js";
// Confere prazos e formatação de datas nos mesmos formatos utilizados pelas solicitações.
import { validarPrazo, formatarDataBrasileira } from "../utilitarios/auxiliares.js";
// Verifica a mensagem enviada à Brevo usando um transporte simulado, sem entrega real.
import { enviarEmail } from "../servicos/email.js";

test('Senhas: formato legado Python, salt, Unicode, hash inválido e comparação', async () => {
  // Mesmo vetor que hashlib.pbkdf2_hmac("sha256", senha, bytes.fromhex(salt), 200000).
  const senha = 'Senha com acentuação çã!', salt = '00112233445566778899aabbccddeeff';
  // Interpreta o salt hexadecimal como bytes para reproduzir o vetor PBKDF2 da versão Python.
  const legado = `pbkdf2$${salt}$${pbkdf2Sync(senha, Buffer.from(salt, 'hex'), 200000, 32, 'sha256').toString('hex')}`;
  // A senha digitada é comparada ao hash; a aplicação não precisa armazenar nem recuperar a senha em texto puro.
  assert.equal(await verificarSenha(senha, legado), true);
  // A senha digitada é comparada ao hash; a aplicação não precisa armazenar nem recuperar a senha em texto puro.
  assert.equal(await verificarSenha('incorreta', legado), false);
  const primeiro = await gerarHashSenha(senha), segundo = await gerarHashSenha(senha);
  
  assert.notEqual(primeiro, segundo); 
  // A senha digitada é comparada ao hash; a aplicação não precisa armazenar nem recuperar a senha em texto puro.
  assert.equal(await verificarSenha(senha, primeiro), true);
  // A senha digitada é comparada ao hash; a aplicação não precisa armazenar nem recuperar a senha em texto puro.
  for (const invalido of ['', 'texto puro', 'pbkdf2$xx$yy']) assert.equal(await verificarSenha(senha, invalido), false);
});
test('Validações: tipos, números, defaults, campos extras e datas reais', () => {
  
  assert.throws(() => validar(esquemas.login, { email: { $ne: null }, senha: 'x' }), { status: 422 });
  
  assert.throws(() => validar(esquemas.login, []), { status: 422 });
  
  assert.throws(() => validar(esquemas.material, { material: 'PLA', tipo: 'Filamento', quantidade: -1, unidade: 'kg' }), { status: 422 });
  
  assert.throws(() => validar(esquemas.printer, { nome: 'Teste', tecnologia: 'FDM', largura_mm: 0 }), { status: 422 });
  
  assert.throws(() => validar(esquemas.printer, { nome: 'Teste', tecnologia: 'FDM', largura_mm: 1.5 }), { status: 422 });
  
  assert.deepEqual(validar(esquemas.profile, { telefone: '123', role: 'admin' }, true), { telefone: '123' });
  
  assert.equal(validar(esquemas.login, { email: 'a@example.test', senha: 'x' }).lembrar, false);
  
  for (const dadosValidados of ['31/02/2030', '29/02/2027', '2030-01-01', '01/01/2000']) assert.throws(() => validarPrazo(dadosValidados), { status: 422 });
  validarPrazo('A definir'); 
  validarPrazo('29/02/2032');
  
  assert.equal(formatarDataBrasileira(new Date('2026-12-01T01:30:00Z')), '30/11/2026 22:30');
});
test('Multipart: conteúdo binário preservado, boundary citado e entrada malformada', () => {
  // Inclui bytes não textuais no arquivo fictício para detectar corrupção durante a leitura multipart.
  const conteudo = Buffer.from([0, 255, 13, 10, 45, 45, 66, 120, 0, 9]);
  // Monta um formulário multipart fictício ao redor dos bytes para testar a extração do arquivo.
  const conteudoAcumulado = Buffer.concat([Buffer.from('--B\r\nContent-Disposition: form-data; name="photo"; filename="foto.png"\r\nContent-Type: image/png\r\n\r\n'), conteudo, Buffer.from('\r\n--B--\r\n')]);
  const resultado = interpretarMultipart(conteudoAcumulado, 'multipart/form-data; boundary="B"');
  
  assert.deepEqual(resultado.files.photo.content, conteudo);
  
  assert.equal(resultado.files.photo.contentType, 'image/png');
  
  assert.throws(() => interpretarMultipart(conteudoAcumulado, 'multipart/form-data'), { status: 400 });
  
  assert.throws(() => interpretarMultipart(conteudoAcumulado.subarray(0, -8), 'multipart/form-data; boundary=B'), { status: 400 });
});
test('Brevo: payload e prioridade sobre SMTP sem enviar e-mails reais', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, opcoes) => {
    
    assert.equal(url, 'https://api.brevo.com/v3/smtp/email');
    // Interpreta os dados estruturados utilizados por este módulo.
    const dadosEnvio = JSON.parse(opcoes.body);
    
    assert.equal(dadosEnvio.sender.email, 'remetente@example.test');
    
    assert.equal(dadosEnvio.replyTo.email, 'resposta@example.test');
    
    assert.equal(opcoes.headers['api-key'], 'chave-ficticia');
    return { ok: true };
  };
  try { 
    
    assert.equal(await enviarEmail({ to: 'destino@example.test', subject: 'Teste', text: 'Teste', html: '<p>Teste</p>', replyTo: 'resposta@example.test' }, { BREVO_API_KEY: 'chave-ficticia', SMTP_FROM: 'remetente@example.test', SMTP_HOST: 'nao-utilizar.test' }), true); 
  }
  finally { 
    globalThis.fetch = original; 
  }
  
  assert.equal(await enviarEmail({ to: 'destino@example.test' }, {}), false);
});
