/**
 * LABIELOS — Banco simulado para testes
 * Módulo: testes/banco-memoria.js
 * Objetivo: Permitir testes locais sem acessar o banco original.
 * Responsabilidades: Imitar somente as operações MongoDB necessárias aos testes e desfazer falhas.
 * Integração: Usado exclusivamente por api.test.js; nunca pelo servidor normal.
 * Tecnologias e conceitos: Arrays, cópia de BSON/Date/Buffer, filtros e simulação limitada de transação.
 */

// Dublê de teste próprio. Não é usado pelo servidor nem substitui o MongoDB
// em execução normal; permite testar HTTP sem tocar os dados do Atlas.
// Preserva ObjectId nas cópias do banco simulado, mantendo o tipo esperado pelos controladores.
import { ObjectId } from 'mongodb';
// Reutiliza a lista de coleções da aplicação para montar as referências correspondentes neste módulo.
import { nomesColecoes } from "../banco.js";

/**
 * Copiar dados sem compartilhar objetos mutáveis.
 * Processamento: Trata ObjectId, Date, Buffer, arrays e objetos recursivamente.
 * @param valorAtualItem — valor do registro que precisa ser copiado no banco simulado.
 * @returns Cópia compatível com os testes.
 * Limites: A cópia atende aos tipos usados nos testes e não substitui um backup real.
 */
const copiar = valorAtualItem => valorAtualItem instanceof ObjectId ? new ObjectId(valorAtualItem) : valorAtualItem instanceof Date ? new Date(valorAtualItem) : Buffer.isBuffer(valorAtualItem) ? Buffer.from(valorAtualItem) : Array.isArray(valorAtualItem) ? valorAtualItem.map(copiar) : valorAtualItem && typeof valorAtualItem === 'object' ? Object.fromEntries(Object.entries(valorAtualItem).map(([chaveCampo, registro]) => [chaveCampo, copiar(registro)])) : valorAtualItem;
/**
 * Ler um campo, inclusive um caminho com pontos.
 * Processamento: Percorre as partes da chave em um objeto simulado.
 * @param documento — documento selecionado para leitura ou atualização conforme a finalidade.
 * @param chave — nome do campo ou caminho com pontos dentro do objeto.
 * @returns Valor encontrado ou undefined.
 * Efeitos: Não consulta MongoDB.
 */
const lerCampo = (documento, chave) => chave.split('.').reduce((valorAtualItem, chaveCampo) => valorAtualItem?.[chaveCampo], documento);
/**
 * Comparar valores usados pelo banco simulado.
 * Processamento: Trata ObjectId e Date antes da igualdade simples.
 * @param primeiro — primeiro valor da comparação.
 * @param segundo — segundo valor da comparação.
 * @returns Booleano.
 * Limites: Compara apenas os tipos e valores necessários aos cenários locais.
 */
const iguais = (primeiro, segundo) => primeiro instanceof ObjectId || segundo instanceof ObjectId ? String(primeiro) === String(segundo) : primeiro instanceof Date || segundo instanceof Date ? +primeiro === +segundo : primeiro === segundo || (primeiro == null && segundo == null);
/**
 * Simular um filtro MongoDB.
 * Processamento: Avalia apenas os operadores usados pela suíte, sem implementar o driver inteiro.
 * @param documento — documento selecionado para leitura ou atualização conforme a finalidade.
 * @param filtro — condições que restringem os documentos acessados.
 * @returns Booleano indicando se o documento corresponde.
 * Limites: Implementa somente os operadores utilizados pela suíte.
 */
function correspondeFiltro(documento, filtro) {
  return Object.entries(filtro).every(([chave, valorEsperado]) => {
    const valorAtual = lerCampo(documento, chave);
    if (valorEsperado && typeof valorEsperado === 'object' && !(valorEsperado instanceof ObjectId) && !(valorEsperado instanceof Date)) {
      return Object.entries(valorEsperado).every(([operador, valorAtualItem]) => operador === '$ne' ? !iguais(valorAtual, valorAtualItem) : operador === '$in' ? valorAtualItem.some(registro => iguais(valorAtual, registro)) : operador === '$gt' ? valorAtual > valorAtualItem : operador === '$gte' ? valorAtual >= valorAtualItem : operador === '$regex' ? new RegExp(valorAtualItem, valorEsperado.$options || '').test(valorAtual) : operador === '$options');
    }
    return iguais(valorAtual, valorEsperado);
  });
}
/**
 * Simular os operadores de atualização necessários.
 * Processamento: Aplica $set/$unset/$inc/$push sobre o documento em memória.
 * @param documento — documento selecionado para leitura ou atualização conforme a finalidade.
 * @param atualizacao — objeto de operadores MongoDB usados para alterar os campos selecionados.
 * @returns Nenhum valor; modifica apenas o dublê de teste.
 * Efeitos: Não altera o banco Atlas.
 */
function aplicarAtualizacao(documento, atualizacao) {
  // No dublê, $set substitui apenas os campos indicados, imitando a operação usada pelos controladores.
  for (const [chaveCampo, valorAtualItem] of Object.entries(atualizacao.$set || {})) documento[chaveCampo] = copiar(valorAtualItem);
  for (const chaveCampo of Object.keys(atualizacao.$unset || {})) delete documento[chaveCampo];
  // No dublê, $inc soma o valor informado; é usado, por exemplo, no protocolo sequencial e no estoque.
  for (const [chaveCampo, valorAtualItem] of Object.entries(atualizacao.$inc || {})) documento[chaveCampo] = (documento[chaveCampo] || 0) + valorAtualItem;
  // No dublê, $push acrescenta um item ao array, como acontece com eventos do histórico.
  for (const [chaveCampo, valorAtualItem] of Object.entries(atualizacao.$push || {})) (documento[chaveCampo] ||= []).push(copiar(valorAtualItem));
}
class ColecaoSimulada {
  docs = [];
  /**
   * Simular find para os testes locais.
   * Processamento: Opera apenas no array do dublê e mantém a assinatura que os controladores esperam do driver.
   * @param filtro — condições que restringem os documentos acessados.
   * @returns Resultado limitado ao comportamento usado pela suíte, como documento, cursor ou contagem.
   * Limites: Executa somente em memória e implementa a parcela do driver utilizada pela suíte.
   */
  find(filtro = {}) {
    let documentos = this.docs.filter(documento => correspondeFiltro(documento, filtro)).map(copiar);
    const cursor = { sort(ordenacao) { 
        const [chave, direction] = Object.entries(ordenacao)[0]; 
        documentos.sort((primeiro, segundo) => { 
          const registro = lerCampo(primeiro, chave), segundoValor = lerCampo(segundo, chave); 
          return String(registro) < String(segundoValor) ? -direction : String(registro) > String(segundoValor) ? direction : 0; 
        }); 
        return cursor; 
      }, limit(quantidadeItens) { 
        documentos = documentos.slice(0, quantidadeItens); 
        return cursor; 
      }, async toArray() { 
        return documentos; 
      } };
    return cursor;
  }
  /**
   * Simular findOne para os testes locais.
   * Processamento: Opera apenas no array do dublê e mantém a assinatura que os controladores esperam do driver.
   * @param filtro — condições que restringem os documentos acessados.
   * @returns Resultado limitado ao comportamento usado pela suíte, como documento, cursor ou contagem.
   * Limites: Executa somente em memória e implementa a parcela do driver utilizada pela suíte.
   */
  async findOne(filtro) { 
    return copiar(this.docs.find(documento => correspondeFiltro(documento, filtro)) || null); 
  }
  /**
   * Simular insertOne para os testes locais.
   * Processamento: Opera apenas no array do dublê e mantém a assinatura que os controladores esperam do driver.
   * @param documento — documento selecionado para leitura ou atualização conforme a finalidade.
   * @returns Resultado limitado ao comportamento usado pela suíte, como documento, cursor ou contagem.
   * Limites: Executa somente em memória e implementa a parcela do driver utilizada pela suíte.
   */
  async insertOne(documento) { 
    documento._id ??= new ObjectId(); 
    this.docs.push(copiar(documento)); 
    return { insertedId: documento._id }; 
  }
  /**
   * Simular countDocuments para os testes locais.
   * Processamento: Opera apenas no array do dublê e mantém a assinatura que os controladores esperam do driver.
   * @param filtro — condições que restringem os documentos acessados.
   * @returns Resultado limitado ao comportamento usado pela suíte, como documento, cursor ou contagem.
   * Limites: Executa somente em memória e implementa a parcela do driver utilizada pela suíte.
   */
  async countDocuments(filtro) { 
    return this.docs.filter(documento => correspondeFiltro(documento, filtro)).length; 
  }
  /**
   * Simular updateOne para os testes locais.
   * Processamento: Opera apenas no array do dublê e mantém a assinatura que os controladores esperam do driver.
   * @param filtro — condições que restringem os documentos acessados.
   * @param atualizacao — objeto de operadores MongoDB usados para alterar os campos selecionados.
   * @param opcoes — opções adicionais da operação.
   * @returns Resultado limitado ao comportamento usado pela suíte, como documento, cursor ou contagem.
   * Limites: Executa somente em memória e implementa a parcela do driver utilizada pela suíte.
   */
  async updateOne(filtro, atualizacao, opcoes = {}) {
    let documento = this.docs.find(registro => correspondeFiltro(registro, filtro));
    if (!documento && opcoes.upsert) { 
      documento = copiar(filtro); 
      documento._id ??= new ObjectId(); 
      this.docs.push(documento); 
    }
    if (!documento) return { matchedCount: 0, modifiedCount: 0 };
    aplicarAtualizacao(documento, atualizacao); 
    return { matchedCount: 1, modifiedCount: 1 };
  }
  /**
   * Simular updateMany para os testes locais.
   * Processamento: Opera apenas no array do dublê e mantém a assinatura que os controladores esperam do driver.
   * @param filtro — condições que restringem os documentos acessados.
   * @param atualizacao — objeto de operadores MongoDB usados para alterar os campos selecionados.
   * @returns Resultado limitado ao comportamento usado pela suíte, como documento, cursor ou contagem.
   * Limites: Executa somente em memória e implementa a parcela do driver utilizada pela suíte.
   */
  async updateMany(filtro, atualizacao) { 
    for (const documento of this.docs.filter(registro => correspondeFiltro(registro, filtro))) aplicarAtualizacao(documento, atualizacao); 
  }
  /**
   * Simular findOneAndUpdate para os testes locais.
   * Processamento: Opera apenas no array do dublê e mantém a assinatura que os controladores esperam do driver.
   * @param filtro — condições que restringem os documentos acessados.
   * @param atualizacao — objeto de operadores MongoDB usados para alterar os campos selecionados.
   * @param opcoes — opções adicionais da operação.
   * @returns Resultado limitado ao comportamento usado pela suíte, como documento, cursor ou contagem.
   * Limites: Executa somente em memória e implementa a parcela do driver utilizada pela suíte.
   */
  async findOneAndUpdate(filtro, atualizacao, opcoes = {}) {
    let documento = this.docs.find(registro => correspondeFiltro(registro, filtro));
    if (!documento && opcoes.upsert) { 
      documento = copiar(filtro); 
      documento._id ??= new ObjectId(); 
      this.docs.push(documento); 
    }
    if (!documento) return null;
    const anterior = copiar(documento); 
    aplicarAtualizacao(documento, atualizacao); 
    return opcoes.returnDocument === 'after' ? copiar(documento) : anterior;
  }
  /**
   * Simular replaceOne para os testes locais.
   * Processamento: Opera apenas no array do dublê e mantém a assinatura que os controladores esperam do driver.
   * @param filtro — condições que restringem os documentos acessados.
   * @param valor — valor que será convertido, validado ou formatado.
   * @param opcoes — opções adicionais da operação.
   * @returns Resultado limitado ao comportamento usado pela suíte, como documento, cursor ou contagem.
   * Limites: Executa somente em memória e implementa a parcela do driver utilizada pela suíte.
   */
  async replaceOne(filtro, valor, opcoes = {}) {
    const indice = this.docs.findIndex(documento => correspondeFiltro(documento, filtro));
    if (indice >= 0) this.docs[indice] = copiar(valor); else if (opcoes.upsert) this.docs.push(copiar(valor));
  }
  /**
   * Simular deleteOne para os testes locais.
   * Processamento: Opera apenas no array do dublê e mantém a assinatura que os controladores esperam do driver.
   * @param filtro — condições que restringem os documentos acessados.
   * @returns Resultado limitado ao comportamento usado pela suíte, como documento, cursor ou contagem.
   * Limites: Executa somente em memória e implementa a parcela do driver utilizada pela suíte.
   */
  async deleteOne(filtro) { 
    const indice = this.docs.findIndex(documento => correspondeFiltro(documento, filtro)); 
    if (indice < 0) return { deletedCount: 0 }; 
    this.docs.splice(indice, 1); 
    return { deletedCount: 1 }; 
  }
  /**
   * Simular deleteMany para os testes locais.
   * Processamento: Opera apenas no array do dublê e mantém a assinatura que os controladores esperam do driver.
   * @param filtro — condições que restringem os documentos acessados.
   * @returns Resultado limitado ao comportamento usado pela suíte, como documento, cursor ou contagem.
   * Limites: Executa somente em memória e implementa a parcela do driver utilizada pela suíte.
   */
  async deleteMany(filtro) { 
    const anterior = this.docs.length; 
    this.docs = this.docs.filter(documento => !correspondeFiltro(documento, filtro)); 
    return { deletedCount: anterior - this.docs.length }; 
  }
}
/**
 * Preparar coleções vazias para os testes locais.
 * Processamento: Instancia uma ColecaoSimulada para cada nome real de coleção.
 * @returns Objeto de coleções simuladas.
 * Efeitos: Cria coleções simuladas sem conexão externa.
 */
export function criarBancoMemoria() { 
  return Object.fromEntries(nomesColecoes.map(quantidadeItens => [quantidadeItens, new ColecaoSimulada()])); 
}
/**
 * Simular confirmação/desfazimento nos testes locais.
 * Processamento: Serializa ações e restaura uma cópia anterior se a ação falhar.
 * @param colecoes — referências às coleções, sem recriar seus documentos.
 * @returns Função que executa e retorna a ação simulada.
 * Falhas: Relança a falha depois de restaurar o dublê; não substitui teste de transação real.
 */
export function transacaoMemoria(colecoes) {
  let fila = Promise.resolve();
  return acao => {
    const executar = fila.then(async () => {
      // Guarda/restaura o estado anterior do dublê para testar o desfazimento sem afetar dados externos.
      const copiaAnterior = Object.fromEntries(Object.entries(colecoes).map(([chaveCampo, elemento]) => [chaveCampo, copiar(elemento.docs)]));
      try { 
        return await acao(colecoes); 
      } catch (erro) { 
        // Guarda/restaura o estado anterior do dublê para testar o desfazimento sem afetar dados externos.
        for (const [chaveCampo, docs] of Object.entries(copiaAnterior)) colecoes[chaveCampo].docs = docs; 
        throw erro; 
      }
    });
    fila = executar.catch(() => {}); 
    return executar;
  };
}
