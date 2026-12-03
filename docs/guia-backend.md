# Guia de estudos do back-end — LABIELOS

> Segurança de sessões: novas sessões persistem o hash do token; sessões legadas continuam aceitas até expiração ou revogação. Os mecanismos e suas limitações estão em [revisao-tecnica.md](./revisao-tecnica.md).

Este guia acompanha a implementação em JavaScript/Node.js puro. Seu objetivo é apoiar o estudo dos módulos e do percurso de uma requisição. As explicações relacionam os conceitos aos arquivos citados e às limitações da implementação.

## 1. O que o sistema faz

O LABIELOS conecta organizações solicitantes da área da saúde a fabricantes de peças por manufatura aditiva. A organização cria uma solicitação; um fabricante a aceita, organiza a produção, informa a retirada e recebe a aprovação ou um pedido de ajuste.

O **front-end** é a parte que roda no navegador: HTML, CSS e JavaScript. O **back-end** é o programa que recebe pedidos HTTP, confere dados e permissões, consulta o banco e devolve uma resposta. O **banco de dados** guarda usuários, organizações, solicitações, recursos e sessões mesmo depois que o servidor é encerrado.

Uma API é a interface de comunicação entre programas. Aqui, ela é um conjunto de caminhos que começam por `/api`. O servidor também entrega os arquivos do site, por isso front e API funcionam na mesma origem: protocolo, endereço e porta.

## 2. Node.js, JavaScript, biblioteca e framework

**JavaScript** é a linguagem em que escrevemos as instruções. **Node.js** é o ambiente que permite executar JavaScript fora do navegador, com acesso controlado a recursos como arquivos, rede e criptografia.

Node.js **não é um framework de desenvolvimento web**. Ele fornece módulos nativos: `node:http`, `node:crypto`, `node:fs`, `node:path`, entre outros. Um framework web, como Express ou FastAPI, fornece uma estrutura pronta para receber requisições e definir rotas. Neste projeto, esse trabalho foi implementado manualmente.

Uma **biblioteca** oferece funções que o nosso código chama. O driver oficial `mongodb` é a única dependência direta: ele implementa a comunicação com o MongoDB. Ele não cria as rotas, o servidor, as validações ou as regras do LABIELOS. Não usamos Express, Mongoose ou outro framework/ODM.

O arquivo `package.json` informa como executar o programa e quais dependências instalar. O `package-lock.json` registra versões resolvidas para tornar a instalação reproduzível. `node_modules` é o resultado da instalação; não é o local onde escrevemos as regras do projeto.

## 3. Pastas e arquivos

```text
backend/
├── configuracao.js
├── banco.js
├── servidor.js
├── rotas/
│   └── indice.js
├── controladores/
│   ├── autenticacao.js
│   ├── organizacoes.js
│   ├── recursos.js
│   └── solicitacoes.js
├── servicos/
│   ├── autenticacao.js
│   ├── email.js
│   ├── solicitacoes.js
│   └── transacao.js
├── utilitarios/
│   ├── erros.js
│   ├── auxiliares.js
│   ├── validacao.js
│   └── http.js
├── scripts/
│   ├── verificar-banco.js
│   ├── criar-indices.js
│   ├── criar-postman.js
│   ├── verificar-servidor.js
│   └── testar-atlas.js
├── testes/
│   ├── api.test.js
│   ├── seguranca.test.js
│   └── banco-memoria.js
└── uploads/                  # arquivos enviados ao servidor
```

| Pasta/arquivo | Responsabilidade e motivo da separação |
|---|---|
| `configuracao.js` | Localiza o projeto e lê opções do processo e dos arquivos .env. Evita repetir configurações e expor segredos no código. |
| `banco.js` | Cria MongoClient, conecta, executa ping e fornece referências às coleções existentes. Não popula nem apaga o banco ao iniciar. |
| `servidor.js` | Integra banco, rotas e HTTP; começa a escutar a porta e encerra os recursos ao receber os sinais do processo. |
| `rotas/indice.js` | Tabela dos 53 métodos/caminhos. Indica função, status de sucesso e perfil previsto. A verificação efetiva do acesso ocorre nos controladores/serviços. |
| `controladores/autenticacao.js` | Recebe pedidos de cadastro, login, perfil, foto, cargo, códigos, troca de credenciais e exclusão da conta. |
| `controladores/organizacoes.js` | Busca organizações e administra dados, pedidos de ingresso, membros e endereços. |
| `controladores/recursos.js` | Gerencia materiais/impressoras e monta a consulta de parceiros; recebe contato e solicita envio de e-mail. |
| `controladores/solicitacoes.js` | Coordena criação, fila, aceite, produção, estoque, retirada, aprovação, ajuste, histórico e download. |
| `servicos/autenticacao.js` | Implementa hash, token, cookie, sessão e regras de contexto/permissão que várias rotas reutilizam. |
| `servicos/email.js` | Monta HTML e envia por Brevo ou SMTP nativo; não substitui validação/permissão das rotas. |
| `servicos/solicitacoes.js` | Confere visibilidade, resolve nomes atuais, monta documentos públicos, salva modelos e faz transições atômicas. |
| `servicos/transacao.js` | Associa as operações da conclusão da produção à mesma sessão MongoDB, para confirmar ou desfazer o conjunto. |
| `utilitarios/erros.js` | Representa erros HTTP esperados e fornece uma função para conferir condições. |
| `utilitarios/auxiliares.js` | Converte IDs, formata datas/endereços, valida prazo e calcula a situação do estoque. |
| `utilitarios/validacao.js` | Define e aplica regras próprias sobre tipos, limites, campos obrigatórios e atualizações parciais. Não é um schema automático do banco. |
| `utilitarios/http.js` | Implementa servidor/roteador, leitura JSON/multipart, CORS, erros, respostas e arquivos estáticos permitidos. |
| `scripts/verificar-banco.js` | Faz ping e contagens somente de leitura. |
| `scripts/criar-indices.js` | Ferramenta manual para confirmar índices únicos, de consulta e TTL; não é executada pelo startup. |
| `scripts/criar-postman.js` | Gera collection/environment a partir das rotas e dos exemplos fictícios já registrados. |
| `scripts/verificar-servidor.js` | Inicia o servidor, faz GETs de verificação e o encerra; não cria contas ou solicitações. |
| `scripts/testar-atlas.js` | Inicia o processo de teste com a flag de uso de bancos temporários. |
| `testes/api.test.js` | Testa o contrato HTTP e os fluxos completos, com banco simulado ou Atlas temporário. Também confere as rotas e os arquivos do Postman. |
| `testes/seguranca.test.js` | Testa hashes, validações, datas, multipart e montagem do envio Brevo sem mandar e-mails reais. |
| `testes/banco-memoria.js` | Imita apenas as operações MongoDB usadas pelos testes. Não é o banco utilizado pelo sistema normal. |

Os mesmos nomes em pastas diferentes têm responsabilidades diferentes. O **controlador de autenticação** atende uma requisição; o **serviço de autenticação** oferece operações reutilizáveis, como identificar o usuário ou verificar uma senha. Um **utilitário** trata uma tarefa menor, como validar um ID.

## 4. Como o servidor inicia

Dentro de `LABIELOS/`, executamos:

```powershell
npm install
npm start
```

`npm start` executa `node backend/servidor.js`. `iniciarServidor()` aguarda `conectarBanco()`, cria o servidor com `criarServidorHttp()` e chama o método nativo `listen()` com endereço e porta da configuração. O padrão é `127.0.0.1:8000`.

O método nativo `createServer()` cria o objeto servidor e recebe uma função chamada para cada pedido. Ele não conhece, por si só, as regras de cadastro ou os endpoints do LABIELOS. A implementação local confere método/caminho e escolhe o controlador.

Se a conexão falhar, o servidor não anuncia que está funcionando. Se a porta falhar depois da conexão, o cliente MongoDB é fechado. Os sinais `SIGINT` e `SIGTERM` acionam o encerramento para liberar conexões. Importar o módulo em um teste não abre uma porta automaticamente: o teste de `import.meta.url` distingue importação de execução direta.

O `INICIAR.bat` procura o Node.js no PATH e, como alternativa, utiliza a distribuição portátil localizada em `.tools/`, na pasta superior a `LABIELOS/`. Em seguida verifica a instalação do driver MongoDB e executa `npm start`. A distribuição portátil conserva seus nomes e arquivos oficiais.

## 5. O que são Promise, async e await

Algumas operações demoram: consultar o Atlas depende da rede; ler um arquivo depende do disco. Uma **Promise** representa um resultado que ainda vai ficar disponível, ou uma falha futura.

`async` faz uma função devolver uma Promise. `await` pausa a continuação daquela função até a Promise resolver; isso não pausa todas as requisições do servidor. O Node pode continuar atendendo eventos enquanto aguarda a rede. Isso não significa que toda operação JavaScript executa em paralelo ou que qualquer trabalho pesado deixa de bloquear o programa.

```javascript
// Exemplo baseado no serviço real: o método do driver mantém seu nome.
const usuario = await colecoes.usuarios.findOne({ email: emailInformado });
```

O resultado dessa consulta só pode ser usado com segurança depois do `await`. Ele pode ser `null`: consultar não garante que um usuário exista.

Em alguns pontos, como esperar `listen()` ou a resposta de SMTP, usamos `new Promise`. Uma função confirma o resultado; outra rejeita a Promise em caso de falha. `try/catch` permite tratar a falha e responder corretamente; `finally` executa a limpeza tanto no sucesso quanto no erro.

## 6. Configuração e conexão ao Atlas

O `.env` contém configurações locais e segredos. O `.env.example` demonstra os nomes sem credenciais reais. Não mostre o `.env` durante a apresentação, não o publique e não coloque sua URI em slides ou comentários.

A prioridade é: variáveis já presentes no processo, `.env` da raiz e `backend/.env`. A leitura usa `parseEnv` nativo. O código não precisa de dotenv e não altera o arquivo .env.

`MongoClient` é fornecido pelo driver oficial. Depois da conexão, `client.db()` seleciona o banco configurado, cujo padrão continua **labielos_db**. `collection()` obtém uma referência para consultar aquela coleção; isso não significa apagar ou recriar seus registros.

**Documento** é um registro formado por campos e valores. **Coleção** agrupa documentos. **BSON** é o formato de dados usado pelo MongoDB: inclui tipos como `ObjectId`, datas e binários. Não tratamos todos os IDs/datas como texto no banco: o driver mantém os tipos necessários às consultas existentes.

As coleções são `usuarios`, `organizacoes`, `memberships`, `sessoes`, `solicitacoes`, `materiais`, `impressoras`, `fornecedores`, `contadores`, `codigos_recuperacao`, `codigos_verificacao_cadastro` e `fotos_perfil`.

`memberships` mantém esse nome porque faz parte dos dados existentes. Ele registra o vínculo entre pessoa e organização, o papel, o cargo e o status. Renomear variáveis locais para português não autoriza renomear essa coleção nem seus campos.

## 7. Como funcionam rotas e HTTP

Uma rota combina **método + caminho**. O mesmo caminho pode ter operações distintas:

| Método | Significado no projeto | Exemplo |
|---|---|---|
| GET | Consultar | `GET /api/me` |
| POST | Criar ou executar ação | `POST /api/solicitacoes` ou `/aceitar` |
| PATCH | Alterar apenas os campos enviados | `PATCH /api/me` |
| DELETE | Remover o recurso quando permitido | `DELETE /api/materiais/:id` |
| PUT | Normalmente substituir uma representação completa | Não existe rota PUT na API atual. |

`OPTIONS` atende a consulta prévia de CORS; `HEAD` pode consultar cabeçalhos de um arquivo público sem receber seu corpo. Eles não criam novas regras de negócio.

Em `rotas/indice.js`, a função `rota()` apenas monta os metadados. O roteador compara o caminho em partes, extrai parâmetros como `:protocolo`, escolhe o método e chama o controlador. **404** indica caminho/recurso não encontrado; **405** indica caminho existente com método não aceito.

Parâmetros no caminho identificam um recurso. A **query string** começa com `?` e acrescenta opções de consulta, por exemplo `/api/organizations?q=Lab&tipo=fabricante`. O corpo contém os dados de uma criação/edição.

## 8. Comunicação com o front-end e JSON

`js/api.js` usa `fetch` e envia credenciais da mesma origem. Em uma chamada típica, o front monta um objeto e usa `JSON.stringify()` para transformá-lo em texto JSON. O servidor lê esse texto e usa `JSON.parse()` para recuperar um objeto JavaScript.

JSON é formato de troca de dados, não banco de dados e não uma função de validação. Depois de interpretar o texto, ainda precisamos conferir quais campos e tipos são aceitos. O servidor também serializa as respostas: o navegador interpreta o resultado e atualiza a tela.

Os erros esperados seguem a forma:

```json
{ "detail": "Sessão não encontrada. Faça login novamente." }
```

O código HTTP acompanha a mensagem: 200/201 indicam sucesso; 204 indica sucesso sem corpo; 400 indica erro como JSON/código inválido; 401 falta de autenticação; 403 falta de permissão; 409 conflito; 422 dados que não passam na validação. O servidor também trata 413 para corpo excessivo e 415 para tipo de corpo não aceito. Uma falha inesperada retorna 500 sem expor credenciais ou detalhes internos.

CORS controla quais origens extras o navegador pode usar com credenciais. Ele não é o login e não impede, sozinho, uma ferramenta como Postman de fazer requisições. Toda operação protegida ainda precisa de sessão e permissão.

## 9. Cadastro, login e autenticação

### Cadastro

1. `POST /api/auth/email/verify/start` gera código de seis dígitos com validade de 10 minutos.
2. `POST /api/auth/email/verify/confirm` confere e marca o código como verificado.
3. `POST /api/auth/register` exige esse código confirmado, os termos e os dados válidos.
4. Para organização nova, cria a organização e o vínculo admin ativo, depois inicia a sessão. Fabricante precisa de endereço.
5. Para organização existente, cria pedido de vínculo pendente. Um administrador precisa aprovar antes do login sem outro vínculo ativo.

Se o e-mail já tiver conta e a senha informada corresponder, o fluxo existente pode reaproveitar a conta para o novo vínculo. Esse reaproveitamento depende da confirmação das credenciais da conta existente.

### Proteção da senha

Não guardamos a senha em texto puro. Usamos **PBKDF2-HMAC-SHA256**, com salt aleatório e 200.000 iterações. O salt faz senhas iguais gerarem hashes diferentes. **Hash não é criptografia reversível**: o sistema verifica um novo cálculo, não descriptografa uma senha antiga.

O formato continua `pbkdf2$salt$hash`, compatível com os registros existentes. A comparação usa `timingSafeEqual` para não encerrar no primeiro byte diferente. O contrato atual exige no mínimo seis caracteres no cadastro/troca autenticada e oito na recuperação; essa diferença entre os fluxos constitui uma inconsistência de política de senha.

### Login e sessão

`POST /api/auth/login` busca o e-mail, verifica o hash e confere o vínculo. Em seguida gera um token aleatório e guarda em `sessoes` o hash SHA-256 desse token, associado ao usuário e com expiração de 30 dias. O token bruto vai somente para o cookie. Sessões antigas ainda podem ter o token bruto no banco: a compatibilidade não elimina retroativamente esse risco.

O servidor envia `Set-Cookie` para o cookie **labielos_session**. O navegador passa a devolver esse token nas próximas requisições. **HttpOnly** impede que scripts da página leiam o cookie; **SameSite=Lax** limita seu envio entre sites; **Secure**, quando habilitado, exige HTTPS. A opção lembrar define se o cookie persiste ao fechar o navegador; o prazo de sessão no banco continua sendo verificado.

Não usamos JWT nem autenticação Bearer. O token é opaco: não precisa conter nome, papel, e-mail ou senha. Para identificar o usuário, o serviço procura a sessão no banco e confere a validade. O TTL pode remover registros vencidos automaticamente, mas a própria aplicação também confere a expiração.

Alterar a senha, confirmar a troca de e-mail ou recuperar a senha revoga as sessões do usuário. O usuário precisa entrar novamente. Sair remove a sessão atual e orienta o navegador a limpar o cookie.

### Autenticação e autorização são diferentes

Autenticação responde **quem é a pessoa**. Autorização responde **se ela pode realizar aquela ação**. Ter login não permite administrar qualquer organização. O serviço confere vínculos ativos, organização ativa, tipo solicitante/fabricante e papel admin/member.

O contexto utiliza a primeira organização ativa compatível com o tipo da operação. Um usuário pode ter mais de um vínculo no banco; os fluxos de operação não oferecem um seletor geral para definir esse contexto.

## 10. CRUD e filtros seguros

CRUD resume quatro operações: **Create** (criar), **Read** (ler), **Update** (atualizar) e **Delete** (remover). No driver são usados métodos como `insertOne`, `findOne`, `find`, `updateOne` e `deleteOne`. Esses métodos pertencem à interface do driver oficial.

```javascript
// Exemplo conceitual baseado nas operações reais de materiais.
await colecoes.materiais.insertOne(documentoMaterial);
const material = await colecoes.materiais.findOne({ _id: idMaterial, org_id: idOrganizacao });
await colecoes.materiais.updateOne(
  { _id: idMaterial, org_id: idOrganizacao },
  { $set: { cor: 'Branco' } }
);
await colecoes.materiais.deleteOne({ _id: idMaterial, org_id: idOrganizacao });
```

Esse exemplo usa variáveis explicativas, não credenciais nem IDs reais. O filtro conjunto garante que o recurso pertence à organização autorizada. `$set` altera só os campos indicados; `$inc` soma um número, inclusive negativo para baixar estoque; `$push` acrescenta um evento ao histórico; `$unset` remove um campo.

`insertedId` identifica o registro criado. `matchedCount` informa se um filtro encontrou documento. `deletedCount` informa se houve exclusão. `find()` devolve um cursor; `toArray()` lê seus resultados para montar uma lista.

O validador aceita somente campos conhecidos. Um objeto enviado no lugar de um e-mail não passa como texto nem se transforma em um filtro MongoDB. IDs de rota também são conferidos antes de virar `ObjectId`. Validação não substitui o filtro de dono: as duas proteções são necessárias.

## 11. Fluxo de produção e transações

O fluxo principal é:

```text
Aberta → aceitar → Em análise
  → iniciar com doação → Em produção
  → iniciar com material do solicitante → Aguardando material → material recebido → Em produção
Em produção → concluir → Pronta para retirada
  → aprovar → Concluída
  → reprovar → Em produção, com motivo de ajuste
```

O aceite usa `findOneAndUpdate` com o estado esperado no filtro. Se dois fabricantes tentarem aceitar a mesma solicitação, só uma atualização encontra o documento aberto. A outra recebe 409. Uma busca seguida de uma atualização sem a condição no filtro não ofereceria a mesma garantia.

Ao concluir com material doado, o sistema precisa baixar estoque, atualizar a solicitação e liberar a impressora quando cabível. Uma **transação** agrupa as alterações: se alguma falhar, o conjunto não fica parcialmente confirmado. O serviço acrescenta a mesma opção `session` às operações do driver e usa `withTransaction`.

A sessão MongoDB de transação não é a sessão de login. São conceitos diferentes com o mesmo nome comum. No Atlas, o fluxo transacional foi testado em bancos temporários; um MongoDB local sem replica set não oferece essa execução transacional.

O sistema mantém as regras de estoque insuficiente, quantidade positiva, endereço válido, estados possíveis e fabricante responsável. A impressora só volta a disponível se não estiver em outra demanda em produção. Uma reprovação devolve a peça para ajuste e marca a impressora em uso.

## 12. Uploads e e-mails

JSON é usado quando há apenas dados. Quando há arquivo, o navegador usa `FormData`, que produz **multipart/form-data**. O boundary separa campos e arquivos. O parser trabalha com `Buffer`, um conjunto de bytes: converter uma imagem inteira em texto poderia corrompê-la.

Fotos de perfil aceitam PNG, JPEG e WebP até 2 MiB e ficam como binário em `fotos_perfil`. Há leitura alternativa para fotos antigas no disco. Modelos 3D aceitam STL, OBJ, 3MF, STEP/STP e IGES/IGS até 50 MiB; o arquivo fica no caminho preservado `backend/uploads/arquivos3d`, com referência no MongoDB. A rota de download exige autenticação e visibilidade. Anexos do histórico continuam sem uma rota própria de download, conforme a implementação existente.

No e-mail, a configuração dá prioridade à API Brevo por HTTPS. Se ela não estiver configurada, pode ser usado SMTP. O serviço SMTP utiliza `node:net`/`node:tls`, protege a conexão antes da autenticação e monta uma mensagem MIME com texto/HTML. Base64 é uma codificação, não uma forma de criptografar uma senha.

Em demonstração, quando o e-mail não é enviado, os códigos de cadastro/recuperação podem vir na resposta; `DEMO_CODES=false` desativa essa exposição. A troca de e-mail mantém a alternativa no console em demonstração. A disponibilidade do código na resposta ou no console não comprova sua entrega por e-mail.

## 13. Uma requisição completa: do navegador ao banco

Exemplo: o usuário altera seu telefone na tela de perfil.

```mermaid
sequenceDiagram
  participant Tela as Navegador
  participant Http as utilitarios/http.js
  participant Controlador as controladores/autenticacao.js
  participant Servico as servicos/autenticacao.js
  participant Banco as MongoDB Atlas
  Tela->>Http: PATCH /api/me + JSON + cookie
  Http->>Controlador: atualizarPerfil(contexto)
  Controlador->>Servico: usuarioAtual(contexto)
  Servico->>Banco: consultar sessão e usuário
  Banco-->>Servico: sessão válida e usuário
  Servico-->>Controlador: documento do usuário
  Controlador->>Controlador: validar campos permitidos
  Controlador->>Banco: updateOne pelo _id + $set
  Banco-->>Controlador: resultado da atualização
  Controlador-->>Http: objeto message
  Http-->>Tela: HTTP 200 + JSON
```

1. `js/perfil.js` usa a função `api` para enviar JSON com os campos editados.
2. O navegador acrescenta o cookie da mesma origem.
3. O roteador encontra a combinação PATCH + `/api/me`.
4. O controlador exige usuário atual; o serviço verifica sessão e expiração.
5. O validador seleciona apenas os campos do perfil e confere seus valores.
6. `updateOne` usa o ID do usuário autenticado, não um ID livre enviado para editar outra pessoa.
7. O controlador devolve um objeto; a camada HTTP o transforma em JSON e envia o status.
8. O front apresenta a confirmação ou a mensagem `detail` quando houver erro.

## 14. Exemplos de requisições e respostas

### Consultar se o servidor está ativo

```http
GET /api/health
```

```json
{ "status": "ok" }
```

Esse endpoint verifica a resposta do processo, não executa novo ping de banco por chamada. A conexão é conferida na inicialização e pelo comando `db:check`.

### Entrar com uma conta de teste

```http
POST /api/auth/login
Content-Type: application/json
```

```json
{ "email": "usuario@example.test", "senha": "SenhaDeExemplo123", "lembrar": true }
```

```json
{ "message": "Login realizado com sucesso." }
```

O corpo acima é fictício e exige uma conta previamente cadastrada. O token vem em `Set-Cookie`, não no JSON. Não use credenciais reais em exemplos da apresentação.

### Criar uma solicitação

```http
POST /api/solicitacoes
Content-Type: application/json
Cookie: labielos_session=TOKEN_DA_CONTA_SOLICITANTE
```

```json
{
  "solicitacao": "Peça de teste",
  "prioridade": "Média",
  "categoria": "Prótese",
  "prazo": "A definir",
  "material": "PLA",
  "descricao": "Solicitação fictícia para explicar o funcionamento da API."
}
```

O sucesso é 201 e devolve o objeto completo da solicitação, com protocolo, status, nomes e demais campos do contrato. Os exemplos completos, obtidos com dados fictícios, estão em [exemplos-api.json](./exemplos-api.json). Para acessar `#0001`, use `%230001` no caminho: o caractere `#` cru começa um fragmento de URL e não é enviado ao servidor.

## 15. Como usar o Postman

Postman é um cliente HTTP: ele faz pedidos à API e mostra status, headers e corpo, sem exigir que se use a tela do site. Ele não substitui o servidor nem o banco.

A representação atual da coleção em `postman/` utiliza YAML. No workspace local do Postman, selecione o ambiente, confira `base_url` e configure as contas. Exportações JSON importáveis podem ser produzidas separadamente pelo gerador `postman:generate`; elas não estão presentes na distribuição atual. Requisições de escrita alteram o banco configurado e exigem ambiente de teste apropriado. As variáveis evitam repetir endereços, IDs e sessões. O login captura o token do cookie. Operações de fabricante e solicitante usam sessões separadas; rotas genéricas usam a sessão escolhida.

As 59 requisições cobrem as 53 rotas e variantes de arquivos/perfis. Os scripts conferem status e campos das respostas. Ao enviar arquivo, selecione um arquivo local e deixe Postman gerar o Content-Type com boundary. Siga [postman/README.md](../postman/README.md): não execute todas as requisições em sequência sem preparar estados, pois há ações alternativas e exclusões.

**Um teste que deu certo comprova aquele cenário, não todos os casos possíveis.** Uma resposta 200 não garante, sozinha, que o conteúdo ou a permissão esteja correto; por isso também usamos asserções sobre dados, estados e isolamento.

## 16. Testes e verificação

- `npm test`: usa `node:test` e banco simulado; não precisa escrever no Atlas.
- `npm run test:atlas`: roda o contrato HTTP em bancos `labielos_migration_test_<id>`, separados do banco normal, e os remove ao terminar.
- `npm run db:check`: somente ping e contagens do banco configurado.
- `npm run test:smoke`: inicia servidor real, faz GETs e encerra.

O dublê em memória torna testes locais rápidos, mas não implementa todo MongoDB. Por isso há também teste real de driver/transação em bancos temporários. Nunca mude `labielos_db` para um banco de testes de exclusão. O script de índices é manual e não precisa ser executado para demonstrar o sistema já configurado.

A [documentação de estrutura e convenções](./padronizacao-backend.md) detalha a organização do código. Os resultados e o alcance das verificações estão em [revisao-tecnica.md](./revisao-tecnica.md). Na distribuição atual, `npm test` registra nove aprovações e uma falha no teste de correspondência do contrato, devido às exportações JSON ausentes do Postman. Testes HTTP e transportes simulados não comprovam entrega real de e-mail nem validação visual completa.

## 17. Perguntas que a banca pode fazer

| Pergunta | Resposta baseada no código |
|---|---|
| Qual framework foi usado no back-end? | Nenhum. Node.js é o ambiente de execução. HTTP, rotas, validação e respostas foram implementados com recursos nativos; mongodb é o driver do banco. |
| Por que existe um driver externo? | Ele implementa o protocolo/conexão MongoDB. Não implementa nossa API nem substitui as regras dos controladores. |
| Onde as rotas estão definidas? | Em rotas/indice.js; a execução manual está em utilitarios/http.js e a lógica nos controladores. |
| Qual é a diferença entre GET e POST? | GET consulta; POST cria ou aciona uma ação. O método participa da identificação da rota. |
| Existe PUT? | Não na API atual. PATCH faz as atualizações parciais. A API implementa edição parcial por PATCH. |
| O que await faz? | Espera uma Promise antes de continuar aquela função. Outras tarefas de I/O podem continuar sendo atendidas. |
| Onde a senha fica guardada? | O banco guarda senha_hash, não a senha em texto puro. O login compara um novo cálculo PBKDF2 ao hash existente. |
| O salt é a senha criptografada? | Não. É um valor aleatório usado junto da senha para derivar o hash. Ele não permite recuperar a senha. |
| Usamos JWT? | Não. Um token opaco no cookie identifica uma sessão armazenada no MongoDB. |
| Estar logado permite editar qualquer organização? | Não. O sistema também verifica o vínculo, o papel de admin, o tipo e a organização ativa. |
| O usuário pode alterar o próprio papel para admin pelo JSON? | Apenas campos declarados são aceitos; as rotas administrativas exigem permissão e impedem alterar o próprio vínculo. |
| Como evitamos dois fabricantes aceitarem o mesmo pedido? | O findOneAndUpdate exige que a solicitação ainda esteja aberta e sem atribuição; só uma atualização vence. |
| Por que usar transação ao concluir produção? | Estoque, demanda e impressora precisam ficar coerentes; se uma operação falhar, o conjunto deve ser desfeito. |
| Onde os arquivos ficam? | Modelos 3D no disco, com referências no MongoDB; fotos atuais como binário no MongoDB, com compatibilidade com fotos antigas em disco. |
| Qual a diferença entre 401 e 403? | 401 indica sessão ausente/inválida; 403 indica pessoa autenticada sem a permissão necessária, conforme o fluxo. |
| O endpoint health garante que o Atlas está funcionando agora? | Não; ele retorna o estado do HTTP. O startup faz ping e db:check permite verificar a conexão explicitamente. |
| CORS é um sistema de login? | Não. É uma regra do navegador sobre origens; sessão e permissão continuam necessárias. |
| Os e-mails dos testes são enviados para pessoas? | Não. Os testes injetam transporte simulado ou verificam o payload; não provam entrega real pelo provedor. |
| Por que há campos em inglês e módulos em português? | Os módulos internos usam português, mas as chaves persistidas e os contratos mantêm a nomenclatura existente para preservar compatibilidade. |
| O que os testes comprovam? | Verificam os cenários e asserções executados. A comparação estrutural do código identifica alterações executáveis; nenhuma dessas verificações substitui todos os testes de integração e de interface. |

## 18. Sugestão de apresentação em grupo

Uma pessoa pode explicar a separação entre navegador, servidor e Atlas; outra acompanha o exemplo de PATCH; outra apresenta cadastro/login/segurança; outra mostra a fila e a transação de produção; a última executa as requisições preparadas no Postman e comenta os testes. Ensaiem com dados fictícios e estados já conhecidos, sem mostrar o .env nem executar exclusões em registros que desejam manter.

## 19. Limites de documentos, datas e arquivos

O limite BSON é 16 MiB por documento. Os bytes dos modelos 3D ficam no disco, não no documento; o upload atual admite 50 MiB. É preciso preservar/copiar a pasta uploads junto do servidor. GridFS ou armazenamento de objetos seriam alternativas futuras; a existência de um bucket antigo no Atlas não significa uso pelo Node atual.

As datas de solicitações/eventos são strings brasileiras. O MongoDB consegue convertê-las em agregações, mas ordenar essas strings diretamente não oferece ordenação cronológica nem consulta indexada como BSON Date. A fila usa _id decrescente como aproximação de criação; não é ordenação por última atualização. A padronização das datas exige uma migração planejada, não uma troca de nomes no código.

Campos como user_id e requerente_org_id permanecem misturados por compatibilidade. Isso é dívida de nomenclatura, não uma falha funcional que justifique quebrar o contrato. O modelo atual e suas limitações estão em [database.md](./database.md).
