/**
 * LABIELOS — Validação dos dados
 * Módulo: utilitarios/validacao.js
 * Objetivo: Verificar o formato dos dados antes de consultar ou alterar o banco.
 * Responsabilidades: Descrever campos, aplicar limites, escolher campos aceitos e tratar PATCH.
 * Integração: Os controladores recebem dados validados ou um erro HTTP 422.
 * Tecnologias e conceitos: Tipos JavaScript, arrays, objetos, expressões regulares e proteção de consultas.
 */

// Sinaliza os impedimentos da operação com o status HTTP e a mensagem tratados pelo roteador.
import { ErroHttp } from "./erros.js";

/**
 * Descrever um campo de texto.
 * Processamento: Registra tipo, tamanho mínimo/máximo e opções adicionais.
 * @param minimo — limite mínimo definido pela regra.
 * @param maximo — limite máximo definido pela regra.
 * @param opcoesExtras — restrições adicionais da regra.
 * @returns Objeto de regra; a validação ocorre depois.
 * Efeitos: Não valida o conteúdo nesta etapa.
 */
const regraTexto = (minimo = 0, maximo = Infinity, opcoesExtras = {}) => ({ type: 'string', min: minimo, max: maximo, ...opcoesExtras });
/**
 * Descrever um campo numérico.
 * Processamento: Registra limites e opções, como inteiro ou limite exclusivo.
 * @param minimo — limite mínimo definido pela regra.
 * @param maximo — limite máximo definido pela regra.
 * @param opcoesExtras — restrições adicionais da regra.
 * @returns Objeto de regra numérica.
 * Efeitos: Não valida o conteúdo nesta etapa.
 */
const regraNumero = (minimo = -Infinity, maximo = Infinity, opcoesExtras = {}) => ({ type: 'number', min: minimo, max: maximo, ...opcoesExtras });
/**
 * Descrever um campo com opções limitadas.
 * Processamento: Armazena os valores aceitos.
 * @param valores — opções permitidas.
 * @returns Objeto de regra com uma lista de opções.
 * Efeitos: Não valida o conteúdo nesta etapa.
 */
const regraOpcoes = valores => ({ type: 'string', values: valores });
/**
 * Marcar uma regra como opcional.
 * Processamento: Copia a regra e permite ausência/null conforme o validador.
 * @param regra — limites e formato exigidos para um campo.
 * @returns Nova regra com optional=true.
 * Efeitos: Não realiza operações de banco.
 */
const opcional = regra => ({ ...regra, optional: true });
/**
 * Definir o valor usado quando um campo não é enviado.
 * Processamento: Copia a regra e acrescenta o valor padrão.
 * @param regra — limites e formato exigidos para um campo.
 * @param valor — valor que será convertido, validado ou formatado.
 * @returns Nova regra com a propriedade técnica default.
 * Efeitos: Não altera dados existentes nem aplica default em PATCH.
 */
const comPadrao = (regra, valor) => ({ ...regra, default: valor });
const email = regraTexto(3, 200, { pattern: /^[^@\s]+@[^@\s]+\.[^@\s]+$/ });
const codigo = regraTexto(6, 6, { pattern: /^\d{6}$/ });
const regraBooleana = { type: 'boolean' };
const endereco = { cep: regraTexto(1), logradouro: regraTexto(1), numero: regraTexto(1), complemento: comPadrao(regraTexto(), ''), bairro: regraTexto(1), cidade: regraTexto(1), uf: regraTexto(2, 2) };
const enderecoOrganizacao = { ...endereco, id: opcional(regraTexto()), nome: comPadrao(regraTexto(1), 'Sede') };
const prioridade = regraOpcoes(['Baixa', 'Média', 'Alta']);
export const esquemas = {
  login: { email, senha: regraTexto(), lembrar: comPadrao(regraBooleana, false) },
  register: { nome: regraTexto(1), sobrenome: regraTexto(1), email, senha: regraTexto(6), tipo: regraOpcoes(['organizacao', 'fabricante']), vinculo: regraOpcoes(['existente', 'nova']), termos: regraBooleana,
    verificacao_codigo: opcional(regraTexto()), organizacao_id: opcional(regraTexto()), justificativa: opcional(regraTexto()), nome_organizacao: opcional(regraTexto()), cnpj: opcional(regraTexto()),
    email_institucional: opcional(email), telefone_institucional: opcional(regraTexto()), cargo: opcional(regraTexto()), endereco: opcional({ type: 'object', schema: endereco }) },
  profile: { nome: opcional(regraTexto(1)), sobrenome: opcional(regraTexto(1)), telefone: opcional(regraTexto()) },
  cargo: { cargo: regraTexto(1, 80) }, emailStart: { novo_email: email, senha_atual: regraTexto() }, emailConfirm: { codigo: regraTexto() },
  password: { senha_atual: regraTexto(), nova_senha: regraTexto(6) }, email: { email }, code: { email, codigo: codigo }, reset: { email, codigo: codigo, nova_senha: regraTexto(8) },
  organization: { nome: opcional(regraTexto(1)), cnpj: opcional(regraTexto()), email_institucional: opcional(email), telefone_institucional: opcional(regraTexto(1)), enderecos: opcional({ type: 'array', item: { type: 'object', schema: enderecoOrganizacao } }) },
  decision: { approve: regraBooleana }, role: { role: regraOpcoes(['admin', 'member']) },
  request: { solicitacao: regraTexto(1, 120), prioridade: prioridade, categoria: regraTexto(1), prazo: comPadrao(regraTexto(), 'A definir'), material: comPadrao(regraTexto(), 'A definir'), descricao: regraTexto(1, 4000) },
  start: { impressora_id: regraTexto(), origem_material: regraOpcoes(['doacao', 'solicitante']), material_id: opcional(regraTexto()), especificacao: opcional(regraTexto()), endereco_id: opcional(regraTexto()) },
  finish: { endereco_id: opcional(regraTexto()), instrucoes: comPadrao(regraTexto(0, 300), ''), quantidade_usada: opcional(regraNumero(0, Infinity, { exclusive: true })) },
  reject: { motivo: regraTexto(10, 1000) }, history: { tipo: comPadrao(regraOpcoes(['Comentário', 'Anexo']), 'Comentário'), mensagem: comPadrao(regraTexto(), '') },
  material: { material: regraTexto(1, 60), tipo: regraOpcoes(['Filamento', 'Resina', 'Pó', 'Outro']), cor: comPadrao(regraTexto(0, 40), ''), quantidade: regraNumero(0), unidade: regraOpcoes(['kg', 'g', 'L', 'mL', 'un']), estoque_minimo: opcional(regraNumero(0)), observacoes: comPadrao(regraTexto(0, 500), '') },
  printer: { nome: regraTexto(1, 80), modelo: comPadrao(regraTexto(0, 80), ''), tecnologia: regraOpcoes(['FDM', 'SLA', 'DLP', 'SLS', 'Outra']), largura_mm: opcional(regraNumero(1, 5000, { integer: true })), profundidade_mm: opcional(regraNumero(1, 5000, { integer: true })), altura_mm: opcional(regraNumero(1, 5000, { integer: true })), materiais: comPadrao(regraTexto(0, 200), ''), status: comPadrao(regraOpcoes(['Disponível', 'Em uso', 'Em manutenção', 'Inativa']), 'Disponível'), observacoes: comPadrao(regraTexto(0, 500), '') },
  contact: { primeiroNome: regraTexto(1, 80), segundoNome: regraTexto(1, 80), email, assunto: regraTexto(1, 150), mensagem: regraTexto(1, 5000) },
};
// Somente campos declarados passam ao banco; objetos enviados onde se espera
// uma string nunca viram operadores Mongo ($ne, $regex etc.).
/**
 * Conferir um valor individual.
 * Processamento: Verifica tipo, limites, enumeração e estruturas aninhadas.
 * @param valor — valor que será convertido, validado ou formatado.
 * @param regra — limites e formato exigidos para um campo.
 * @param nomeCampo — nome usado para identificar a origem de uma falha de validação.
 * @returns Valor aceito ou convertido para número quando a regra permite.
 * Falhas: Erro 422 quando qualquer regra do campo falha.
 */
function validarCampo(valor, regra, nomeCampo) {
  const falhar = () => { 
    throw new ErroHttp(422, `Campo '${nomeCampo}': valor inválido.`); 
  };
  // null só é aceito para campo marcado como opcional; ausência e valor vazio não são a mesma coisa.
  if (valor === null) { 
    if (regra.optional) return null; 
    falhar(); 
  }
  // Objetos aninhados, como endereço, também precisam passar pelas regras de seus próprios campos.
  if (regra.type === 'object') return validar(regra.schema, valor);
  // Cada elemento da lista é validado; ter um array não garante que seus itens estejam corretos.
  if (regra.type === 'array') { 
    if (!Array.isArray(valor)) falhar(); 
    return valor.map(valorAtualItem => validarCampo(valorAtualItem, regra.item, nomeCampo)); 
  }
  // Formulários multipart enviam números como texto; a conversão só é tentada quando o campo exige número.
  if (regra.type === 'number' && typeof valor === 'string' && valor.trim()) valor = Number(valor);
  // Recusar objetos onde se espera texto impede que dados como {$ne: ...} sejam usados como operadores de consulta.
  if (typeof valor !== regra.type) falhar();
  // A regra textual confere tamanho, conteúdo obrigatório e expressão regular, quando houver.
  if (regra.type === 'string' && (valor.length < regra.min || valor.length > regra.max || (regra.min > 0 && !valor.trim()) || (regra.pattern && !regra.pattern.test(valor)))) falhar();
  // Além dos limites, rejeitamos NaN/Infinity e decimais quando a regra exige inteiro.
  if (regra.type === 'number' && (!Number.isFinite(valor) || valor < regra.min || valor > regra.max || (regra.exclusive && valor === regra.min) || (regra.integer && !Number.isInteger(valor)))) falhar();
  // Enumeração significa aceitar somente valores da lista, como os papéis admin/member ou as prioridades.
  if (regra.values && !regra.values.includes(valor)) falhar();
  return valor;
}
/**
 * Verificar o corpo contra as regras declaradas.
 * Processamento: Aceita apenas campos conhecidos e aplica obrigatoriedade/defaults conforme PATCH.
 * @param esquema — descrição dos campos e limites permitidos.
 * @param dadosEntrada — objeto recebido para validar.
 * @param parcial — indica PATCH; campos omitidos não recebem valores padrão.
 * @returns Objeto validado com os nomes originais dos campos da API.
 * Falhas: Erro 422 para corpo ou campo inválido.
 */
export function validar(esquema, dadosEntrada, parcial = false) {
  if (!dadosEntrada || typeof dadosEntrada !== 'object' || Array.isArray(dadosEntrada)) throw new ErroHttp(422, 'O corpo deve ser um objeto JSON.');
  // Construímos um novo objeto com campos conhecidos; copiar o corpo inteiro permitiria alterar campos não autorizados.
  const saida = {};
  for (const [nomeCampo, regra] of Object.entries(esquema)) {
    if (Object.hasOwn(dadosEntrada, nomeCampo)) saida[nomeCampo] = validarCampo(dadosEntrada[nomeCampo], regra, nomeCampo);
    // Um valor padrão só é aplicado quando não é PATCH: campos omitidos numa atualização parcial precisam continuar como estavam.
    else if (!parcial && Object.hasOwn(regra, 'default')) saida[nomeCampo] = regra.default;
    // Na criação, campo obrigatório ausente deve gerar 422 antes de qualquer gravação no banco.
    else if (!parcial && !regra.optional) throw new ErroHttp(422, `Campo '${nomeCampo}': obrigatório.`);
    else if (!parcial && regra.optional) saida[nomeCampo] = null;
  }
  return saida;
}
