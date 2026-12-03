# Back-end do LABIELOS

Implementamos a API HTTP do LABIELOS em JavaScript com Node.js puro. O back-end atende as organizações solicitantes e fabricantes, controla o acesso aos documentos e coordena o fluxo de produção. A persistência utiliza MongoDB Atlas e o driver oficial `mongodb`.

## Organização e responsabilidades

| Módulo ou diretório | Responsabilidade |
|---|---|
| `servidor.js` | Conexão inicial, escuta HTTP e encerramento |
| `configuracao.js` | Ambiente, arquivos de configuração e caminhos |
| `banco.js` | MongoClient e referências às coleções |
| `rotas/indice.js` | 53 combinações de método/caminho e seus controladores |
| `controladores/autenticacao.js` | Cadastro, login, perfil, foto, cargo e credenciais |
| `controladores/organizacoes.js` | Organizações, membros, pedidos de ingresso e endereços |
| `controladores/recursos.js` | Materiais, impressoras, parceiros e contato |
| `controladores/solicitacoes.js` | Fila, produção, retirada, avaliação, histórico e download |
| `servicos/autenticacao.js` | Hash de senha, sessões e permissões |
| `servicos/email.js` | Mensagens por Brevo ou SMTP nativo |
| `servicos/solicitacoes.js` | Visibilidade, autoria, documentos públicos e arquivos 3D |
| `servicos/transacao.js` | Operações da conclusão de produção na mesma sessão MongoDB |
| `utilitarios/` | HTTP, multipart, validações, erros, IDs, datas e formatações |
| `scripts/` | Verificação, índices, testes opcionais e geração do Postman |
| `testes/` | Cenários HTTP, segurança e banco simulado |
| `uploads/` | Modelos locais e compatibilidade com fotos antigas |

## Contrato e funcionalidades

As rotas usam o prefixo `/api`. O roteador recebe a requisição, resolve os parâmetros e chama o controlador. Os serviços identificam o usuário, conferem vínculos e aplicam operações reutilizáveis. Os controladores validam os dados e usam as coleções necessárias à operação. A resposta é serializada como JSON; arquivos são enviados como bytes e exclusões bem-sucedidas usam 204 sem corpo.

Erros previstos têm formato `{ "detail": "mensagem" }`. A documentação completa de entradas, saídas e status está no [contrato de integração](../docs/integracao-backend.md).

## Instalação e configuração

A instalação é feita no diretório superior, com Node.js 22.13+ e `npm install`. `backend/.env.example` descreve as configurações; o arquivo local `.env` contém as credenciais e não deve ser publicado nem sobrescrito por um exemplo. A precedência e todas as variáveis estão no [README principal](../README.md#configuração).

```powershell
npm start
```

O servidor se conecta ao banco antes de escutar a porta. O padrão é `127.0.0.1:8000`. O site é servido pela mesma instância HTTP. O inicializador Windows também pode usar a distribuição Node em `../../.tools/`, mantida no diretório superior do projeto.

## Persistência e segurança

O banco padrão é `labielos_db`. Não há criação automática de dados ou índices no startup. Os documentos mantêm os nomes de campo e tipos descritos em [database.md](../docs/database.md).

Senhas usam PBKDF2-HMAC-SHA256, salt aleatório e 200.000 iterações. O cookie HttpOnly `labielos_session` contém um token opaco; novos documentos de sessão guardam apenas seu hash SHA-256. A leitura legada mantém sessões antigas compatíveis, sem regravar seus identificadores automaticamente. Permissões dependem do usuário, do vínculo ativo, do tipo de organização e do papel administrativo.

A conclusão da produção atualiza solicitação, estoque e impressora em uma transação MongoDB. Aceite e outras transições usam filtros com estado esperado. Esse controle não substitui as verificações de organização e visibilidade.

Modelos 3D ficam em `uploads/arquivos3d/`, até 50 MiB, com metadados no banco. Fotos novas ficam como BSON binário em `fotos_perfil`, até 2 MiB; fotos antigas podem ser lidas do disco. O diretório de uploads não é publicado diretamente pelo servidor.

## Testes e alcance da validação

`npm test` usa banco simulado e HTTP local. O teste de contrato exige os exports Postman em JSON, atualmente ausentes na representação YAML do diretório de trabalho. A falha de artefato não deve ser confundida com falha de login ou banco. `npm run test:atlas` é uma opção distinta que cria bancos descartáveis e não integra a validação editorial sem escrita.

Os limites e os resultados de validação documentados estão em [revisao-tecnica.md](../docs/revisao-tecnica.md). A organização de módulos e as convenções são descritas em [padronizacao-backend.md](../docs/padronizacao-backend.md); o [guia didático](../docs/guia-backend.md) apresenta os conceitos para estudo.
