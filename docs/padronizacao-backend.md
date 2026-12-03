# Estrutura e convenções de desenvolvimento do back-end

Organizamos o back-end em módulos com responsabilidades distintas para facilitar o estudo, a manutenção e a identificação das regras de negócio. Utilizamos nomes internos em português brasileiro, sem acentos nos caminhos, mantendo os termos definidos pelas interfaces externas.

## Estrutura

```text
backend/
  servidor.js
  configuracao.js
  banco.js
  rotas/indice.js
  controladores/{autenticacao,organizacoes,recursos,solicitacoes}.js
  servicos/{autenticacao,email,solicitacoes,transacao}.js
  utilitarios/{http,validacao,erros,auxiliares}.js
  scripts/{verificar-banco,criar-indices,criar-postman,verificar-servidor,testar-atlas}.js
  testes/{api.test,seguranca.test,banco-memoria}.js
  uploads/
```

## Separação de responsabilidades

O servidor conecta o banco, prepara a camada HTTP e inicia a escuta. A configuração centraliza ambiente e caminhos. A tabela de rotas associa cada método e caminho a um controlador, sem conferir permissões por si só.

Os controladores coordenam a operação HTTP: obtêm o contexto autenticado, validam entradas, consultam os documentos e montam o resultado. Os serviços concentram operações reutilizadas, como sessões, e-mail, visibilidade e transações. Os utilitários tratam HTTP, leitura de corpos, conversão de IDs, datas e regras de campos.

Os scripts são ferramentas operacionais explícitas; não executam durante o startup. Os testes utilizam servidor local e banco simulado por padrão. O banco simulado é restrito aos cenários automatizados e não substitui o driver da aplicação.

## Nomenclatura

Funções, variáveis e parâmetros usam camelCase, por exemplo `conectarBanco`, `usuarioAtual`, `gerarHashSenha` e `exigirAdministrador`. Classes usam a convenção PascalCase, como `ErroHttp`. Os caminhos são escritos sem espaços e acentos; nomes técnicos convencionais como `http.js`, `email.js` e `api.test.js` são mantidos.

Distinguimos `banco`, o objeto de banco do driver, de `colecoes`, o conjunto de referências utilizado pelos serviços. Essa distinção evita ambiguidade em funções que precisam dos dois objetos.

Métodos e propriedades de tecnologias externas conservam sua grafia: `MongoClient`, `ObjectId`, `findOne`, `updateOne`, `JSON.stringify`, `statusCode` e `Set-Cookie`. Palavras reservadas JavaScript não são traduzidas.

O mesmo princípio vale para o contrato persistido e HTTP. Em `{ user: usuario }`, a variável local está em português e a chave `user` continua compatível com o front-end. Nomes como `memberships`, `user_id`, `org_id`, `job_title` e os endpoints existentes não são alterados por padronização editorial.

## Comentários e JSDoc

Os cabeçalhos identificam a finalidade do módulo e suas integrações. A documentação das funções informa o significado dos parâmetros, o resultado e os impedimentos relevantes. Comentários locais explicam a regra aplicada, a coleção consultada e as razões de segurança ou consistência.

A documentação acompanha o nível de responsabilidade da função. Um construtor de regra descreve limites; a validação dos dados ocorre em `validar`. Uma rota indica o perfil previsto; a autorização ocorre nos controladores e serviços. Um teste com transporte simulado não comprova entrega de e-mail. Esses limites evitam atribuir proteções a operações que não as implementam.

## Convenções de dados

IDs de documentos principais são BSON ObjectId, enquanto IDs de cópias resumidas de produção e os identificadores de endereços são strings. Sessões, códigos e contadores têm identificadores próprios. As datas também possuem formatos distintos conforme o campo. O [modelo de dados](./database.md) detalha essas diferenças; uniformizá-las exige planejamento de compatibilidade, não apenas alteração de nomenclatura.

## Registros de desenvolvimento

O mapeamento histórico de caminhos está em `nomes-backend.json`. Os arquivos `arquivos-migracao.json`, `arquivos-removidos.json`, `validacao-padronizacao.json` e `validacao-preservacao.json` registram verificações anteriores. São evidências datadas de evolução, não contratos da API nem resultados automaticamente renovados a cada alteração.

Os arquivos originais de etapas anteriores e os manifestos privados permanecem em `.migration-backups/`. Ferramentas auxiliares ficam em `.tools/`, fora do diretório servido pelo site. Os caminhos dos artefatos referenciados pelos testes são mantidos. O [histórico da migração](./migracao-node.md) contextualiza a substituição de Python por Node.js.
