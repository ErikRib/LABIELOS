/**
 * LABIELOS — Erros da aplicação
 * Módulo: utilitarios/erros.js
 * Objetivo: Representar uma falha de validação ou de acesso com status HTTP.
 * Responsabilidades: Criar erros legíveis e interromper operações quando uma condição falha.
 * Integração: O servidor transforma esses erros em JSON com a propriedade detail.
 * Tecnologias e conceitos: Classes, Error, throw e códigos HTTP.
 */

/**
 * Representar uma falha que o cliente pode compreender.
 * Processamento: Guarda mensagem e status para a camada HTTP.
 * @returns Uma instância de Error com status.
 * Uso: A instância é lançada com throw e tratada pela camada HTTP.
 */
export class ErroHttp extends Error {
  /**
   * Inicializa um erro HTTP com mensagem pública e código de status.
   * Processamento: Encaminha a mensagem à classe Error e registra o status utilizado na resposta.
   * @param estadoHttp — código HTTP apropriado ao resultado/erro.
   * @param mensagem — texto apresentado ou encaminhado pela operação.
   * @returns Instância de ErroHttp criada pelo operador new.
   * Uso: A construção representa a falha; o lançamento ocorre no ponto que utiliza throw.
   */
  constructor(estadoHttp, mensagem) { 
    // super inicializa a parte Error da classe; a mensagem continua disponível para o tratamento central.
    super(mensagem); 
    // A propriedade status é lida pelo servidor para escolher o código HTTP, sem mudar o campo JSON detail.
    this.status = estadoHttp; 
  }
}
/**
 * Interromper uma operação inválida antes de prosseguir.
 * Processamento: Verifica a condição fornecida.
 * @param condicao — resultado booleano que precisa ser verdadeiro.
 * @param estadoHttp — código HTTP apropriado ao resultado/erro.
 * @param mensagem — texto apresentado ou encaminhado pela operação.
 * @returns Nenhum valor quando a condição é verdadeira.
 * Falhas: Lança ErroHttp com status/mensagem recebidos quando a condição é falsa.
 */
export function exigirCondicao(condicao, estadoHttp, mensagem) {
  if (!condicao) throw new ErroHttp(estadoHttp, mensagem);
}
