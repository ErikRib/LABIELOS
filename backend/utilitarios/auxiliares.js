/**
 * LABIELOS — Funções auxiliares
 * Módulo: utilitarios/auxiliares.js
 * Objetivo: Reunir conversões e formatações usadas em mais de um módulo.
 * Responsabilidades: Tratar IDs, datas brasileiras, prazos, endereços, estoque e autoria.
 * Integração: Usado pelos controladores e serviços, sem abrir conexões próprias.
 * Tecnologias e conceitos: ObjectId, expressões regulares, Intl e funções puras.
 */

// Converte os IDs recebidos nas rotas para ObjectId após conferir seu formato.
import { ObjectId } from 'mongodb';
// Sinaliza os impedimentos da operação com o status HTTP e a mensagem tratados pelo roteador.
import { ErroHttp } from "./erros.js";

/**
 * Comparar dois identificadores possivelmente BSON.
 * Processamento: Confere ausência e compara suas representações textuais.
 * @param primeiro — primeiro valor da comparação.
 * @param segundo — segundo valor da comparação.
 * @returns Booleano.
 * Efeitos: Não realiza consultas.
 */
export const mesmoId = (primeiro, segundo) => primeiro != null && segundo != null && String(primeiro) === String(segundo);
/**
 * Transformar ID de rota em ObjectId seguro.
 * Processamento: Exige texto hexadecimal de 24 caracteres.
 * @param valor — valor que será convertido, validado ou formatado.
 * @param estadoHttp — código HTTP apropriado ao resultado/erro.
 * @param mensagem — texto apresentado ou encaminhado pela operação.
 * @returns Instância BSON ObjectId.
 * Falhas: Erro HTTP informado quando o formato é inválido.
 */
export function converterId(valor, estadoHttp = 404, mensagem = 'Registro não encontrado.') {
  if (typeof valor !== 'string' || !/^[a-f\d]{24}$/i.test(valor)) throw new ErroHttp(estadoHttp, mensagem);
  return new ObjectId(valor);
}
/**
 * Apresentar data no fuso de São Paulo.
 * Processamento: Obtém partes por Intl sem depender do fuso do computador.
 * @param instante — data/hora de referência.
 * @param incluirHora — define se a saída deve conter também horas e minutos.
 * @returns Texto dd/mm/aaaa, com hora se solicitado.
 * Falhas: Data não representável pelo Intl.
 */
export function formatarDataBrasileira(instante = new Date(), incluirHora = true) {
  const partes = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo',
    day: '2-digit', month: '2-digit', year: 'numeric', ...(incluirHora ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : {}) }).formatToParts(instante);
  const partesData = Object.fromEntries(partes.map(elementoAtual => [elementoAtual.type, elementoAtual.value]));
  return `${partesData.day}/${partesData.month}/${partesData.year}${incluirHora ? ` ${partesData.hour}:${partesData.minute}` : ''}`;
}
/**
 * Impedir prazos inexistentes ou passados.
 * Processamento: Aceita A definir ou data real no formato brasileiro e compara com hoje.
 * @param valor — valor que será convertido, validado ou formatado.
 * @returns Nenhum valor se o prazo é aceito.
 * Falhas: 422 para data malformada, inexistente ou anterior a hoje.
 */
export function validarPrazo(valor) {
  if (!valor || valor === 'A definir') return;
  const correspondencia = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor);
  if (!correspondencia) throw new ErroHttp(422, "Prazo inválido. Use o formato dd/mm/aaaa ou 'A definir'.");
  const [, dia, mes, ano] = correspondencia;
  const data = new Date(Date.UTC(+ano, +mes - 1, +dia));
  if (data.getUTCDate() !== +dia || data.getUTCMonth() !== +mes - 1 || data.getUTCFullYear() !== +ano)
  throw new ErroHttp(422, 'Prazo inválido.');
  const hoje = formatarDataBrasileira(new Date(), false).split('/').reverse().join('');
  if (`${ano}${mes}${dia}` < hoje) throw new ErroHttp(422, 'O prazo não pode ser uma data passada.');
}
/**
 * Descrever a disponibilidade do estoque.
 * Processamento: Compara quantidade com zero e estoque mínimo.
 * @param quantidadeEstoque — quantidade disponível para comparar com zero e com o estoque mínimo.
 * @param minimo — limite mínimo definido pela regra.
 * @returns Esgotado, Estoque baixo ou Disponível.
 * Efeitos: Não acessa o banco.
 */
export const calcularSituacao = (quantidadeEstoque, minimo) => quantidadeEstoque <= 0 ? 'Esgotado' : minimo && quantidadeEstoque < minimo ? 'Estoque baixo' : 'Disponível';
/**
 * Transformar endereço estruturado em texto.
 * Processamento: Combina rua/número, complemento, bairro, cidade/UF e CEP.
 * @param endereco — objeto com rua, número, cidade, UF e demais campos de endereço.
 * @returns Texto para entrega/retirada.
 * Efeitos: Não valida os campos; o controlador já fez a validação.
 */
export function formatarEndereco(endereco) {
  let primeiraLinha = [endereco.logradouro, endereco.numero].filter(Boolean).join(', ');
  if (endereco.complemento) primeiraLinha += ` — ${endereco.complemento}`;
  return [primeiraLinha, [endereco.bairro, [endereco.cidade, endereco.uf].filter(Boolean).join('/')].filter(Boolean).join(', '), endereco.cep ? `CEP ${endereco.cep}` : ''].filter(Boolean).join(' · ');
}
/**
 * Obter cidade/UF do primeiro endereço.
 * Processamento: Usa o primeiro endereço quando disponível.
 * @param organizacao — documento da organização já identificado pelo chamador.
 * @returns Texto da cidade ou vazio.
 * Efeitos: Não consulta o banco.
 */
export const cidadeOrganizacao = organizacao => (organizacao.enderecos?.length ? [organizacao.enderecos[0].cidade, organizacao.enderecos[0].uf].filter(Boolean).join(' - ') : '');
/**
 * Tratar a busca digitada como texto literal.
 * Processamento: Escapa símbolos que teriam significado especial em regex.
 * @param valor — valor que será convertido, validado ou formatado.
 * @returns Texto seguro para compor a busca por nome.
 * Falhas: A entrada deve ser texto.
 */
export const escaparExpressaoRegular = valor => valor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/**
 * Apresentar datas mantendo o contrato anterior.
 * Processamento: Converte Date em ISO sem o Z final, ou mantém valor já recebido.
 * @param data — Date que será formatada, ou valor já recebido para manter.
 * @returns Texto de data ou o próprio valor de entrada.
 * Falhas: Data inválida pode impedir a conversão.
 */
export const formatarDataIso = data => data instanceof Date ? data.toISOString().replace(/Z$/, '') : data;
/**
 * Preservar autoria legível e referências.
 * Processamento: Combina nome do usuário/organização e seus IDs.
 * @param usuario — documento do usuário obtido pela autenticação.
 * @param organizacao — documento da organização já identificado pelo chamador.
 * @returns Campos internos de autoria para o histórico.
 * Falhas: Exige um usuário carregado.
 */
export const camposAutor = (usuario, organizacao) => ({ autor: `${usuario.nome || ''} ${usuario.sobrenome || ''}`.trim() + (organizacao ? ` (${organizacao.nome})` : ''), autor_user_id: usuario._id, autor_org_id: organizacao?._id || null });
