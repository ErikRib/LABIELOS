# Back-end do LABIELOS

Utilizamos JavaScript e Node.js para implementar uma API HTTP sem frameworks. O servidor recebe requisições do navegador, valida dados e permissões, acessa o MongoDB Atlas e produz respostas JSON. Também disponibiliza os arquivos estáticos do front-end na mesma origem.

## Arquitetura

Organizamos o código em rotas, controladores, serviços e utilitários. A tabela de rotas associa método e caminho ao controlador; os serviços reúnem operações reutilizáveis; os utilitários implementam leitura de requisições, validação e respostas. A autorização é realizada pelos controladores e serviços, além da indicação de perfil nos metadados das rotas.

A única dependência direta é o driver oficial `mongodb`, que fornece `MongoClient`. A versão anterior em Python/FastAPI está descrita em [migracao-node.md](./migracao-node.md).

## Configuração e execução

Dentro de `LABIELOS/`, com Node.js 22.13 ou superior:

```powershell
npm install
npm start
```

O [README principal](../README.md) descreve também a inicialização portátil por `INICIAR.bat`. As opções estão em `backend/.env.example`: conexão MongoDB, endereço e porta HTTP, cookies, CORS, demonstração e envio de e-mail. O banco padrão é `labielos_db`. Credenciais pertencem ao ambiente local e não à documentação.

## Funcionalidades e persistência

- Cadastro com confirmação de e-mail, criação de organização ou solicitação de ingresso e administração de vínculos.
- Login por sessões e cookie HttpOnly `labielos_session`. Novas sessões armazenam o hash SHA-256 do token; sessões legadas continuam legíveis até expiração ou revogação.
- Senhas derivadas com PBKDF2-HMAC-SHA256, salt aleatório e 200.000 iterações, no campo `senha_hash`.
- Solicitações com fila, aceite, produção, consumo de materiais, retirada, aprovação, ajuste e histórico.
- Cadastro de materiais, impressoras e endereços, com permissões por organização.
- Modelos 3D em `backend/uploads/arquivos3d/`, até 50 MiB, com referência no MongoDB. Fotos atuais em BSON binário na coleção `fotos_perfil`, até 2 MiB, com leitura de fotos legadas em disco.
- Remoção definitiva de organizações sem demandas pendentes, preservando solicitações concluídas e textos históricos.

Datas de solicitações e eventos são textos brasileiros; cadastro, vínculos e expiração utilizam BSON Date; materiais e impressoras registram `atualizado_em` como texto ISO. O [modelo de dados](./database.md) detalha esses formatos.

## Contrato HTTP e validação

As 54 rotas estão em [integracao-backend.md](./integracao-backend.md), incluindo métodos, parâmetros, formatos e respostas. Os [exemplos da API](./exemplos-api.json) utilizam dados fictícios. A integração com Postman possui 60 requisições, descritas em [postman/README.md](../postman/README.md).

`npm test` executa testes locais com um banco simulado. O teste de correspondência do contrato depende das exportações JSON do Postman, atualmente ausentes na distribuição em YAML; essa pendência é distinta dos testes HTTP. `npm run db:check` realiza ping e contagens; `npm run test:smoke` verifica inicialização e consultas. `npm run test:atlas` cria e remove bancos temporários e exige planejamento de acesso ao Atlas.

O servidor não cria índices na inicialização. `npm run db:indexes` é uma ferramenta administrativa manual que altera o banco configurado. As limitações estão em [revisao-tecnica.md](./revisao-tecnica.md); o [guia didático](./guia-backend.md) apresenta os conceitos para estudo.
