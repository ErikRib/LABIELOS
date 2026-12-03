# LABIELOS

O LABIELOS é um projeto integrador acadêmico voltado à manufatura aditiva na área da saúde. A plataforma conecta organizações solicitantes a fabricantes, permitindo registrar demandas, organizar a produção, acompanhar a retirada e avaliar as peças produzidas.

## Tecnologias e arquitetura

Utilizamos HTML, CSS e JavaScript no navegador, Node.js puro no servidor e MongoDB Atlas para persistência. A única dependência direta do back-end é o driver oficial `mongodb`; não utilizamos framework web nem ODM.

O servidor implementa HTTP, roteamento, leitura de JSON e multipart, validação, cookies e respostas com módulos nativos. O site e a API `/api` compartilham a mesma origem. Organizamos o código em rotas, controladores, serviços e utilitários.

## Funcionalidades

- Cadastro com confirmação de e-mail e vínculo com organização nova ou existente.
- Autenticação por sessão, perfil, foto e recuperação de senha.
- Administração de organizações, membros, pedidos de ingresso e endereços.
- Solicitações com fila global, aceite pelo fabricante e histórico.
- Produção com material doado ou fornecido pela solicitante, baixa de estoque e controle de uso das impressoras.
- Retirada, aprovação da peça e devolução para ajuste.
- Consulta de parceiros, materiais e relatórios da solicitante.
- Upload e download de modelos 3D; visualização de STL, OBJ e 3MF no navegador.

## Estrutura

```text
LABIELOS/
├── backend/
│   ├── servidor.js, configuracao.js, banco.js
│   ├── rotas/
│   ├── controladores/
│   ├── servicos/
│   ├── utilitarios/
│   ├── scripts/
│   ├── testes/
│   └── uploads/
├── html/
├── css/
├── js/
├── content/
├── docs/
├── postman/
├── index.html
├── INICIAR.bat
├── package.json
└── package-lock.json
```

Os arquivos internos `AGENTS.md`, `.tools/` e `.migration-backups/` ficam no diretório superior. `AGENTS.md` orienta a manutenção automatizada e não integra a documentação acadêmica. A distribuição oficial do Node portátil em `.tools/` é utilizada como alternativa pelo inicializador Windows; esse caminho deve permanecer disponível quando não há Node no PATH. Ferramentas de edição e backups não são parte do servidor HTTP.

## Instalação

Requisitos: Node.js 22.13 ou superior, npm e acesso autorizado ao MongoDB Atlas, incluindo as permissões de rede e de banco. O fluxo transacional requer suporte a transações; uma instância MongoDB local isolada, sem replica set, não atende a esse requisito.

No diretório que contém `package.json`:

```powershell
npm install
```

Em uma instalação sem configuração local, copie o modelo e preencha os valores:

```powershell
Copy-Item backend/.env.example backend/.env
```

Um arquivo `.env` já configurado deve ser mantido. Credenciais não devem ser incluídas em repositórios, exports compartilhados ou apresentações.

## Configuração

As variáveis do processo têm prioridade, seguidas de `.env` na raiz da aplicação e `backend/.env`.

| Variável | Finalidade |
|---|---|
| `MONGO_URI` | String privada de conexão com o MongoDB |
| `MONGO_DB` | Banco selecionado; padrão `labielos_db` |
| `HOST`, `PORT` | Interface e porta HTTP; padrões 127.0.0.1 e 8000 |
| `LABIELOS_PORT` | Alternativa de porta quando PORT não está definido |
| `CORS_ORIGINS` | Origens adicionais autorizadas, separadas por vírgula |
| `COOKIE_SECURE` | `true` para envio do cookie somente por HTTPS |
| `DEMO_CODES` | Controla a exposição dos códigos de demonstração quando o envio de e-mail falha |
| `BREVO_API_KEY` | Transporte de e-mail por HTTPS, prioritário quando configurado |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Transporte SMTP e remetente |
| `CONTATO_EMAIL` | Destinatário do formulário de contato |

## Inicialização

```powershell
npm start
```

O site fica disponível em `http://127.0.0.1:8000/html/login.html`. O terminal deve permanecer aberto. No Windows, `INICIAR.bat` localiza o Node, instala dependências quando ausentes e executa o mesmo comando. A porta é fixa e configurável; uma porta ocupada impede a nova instância de iniciar.

## Testes e utilitários

| Comando | Escopo |
|---|---|
| `npm test` | Testes HTTP locais, segurança e contrato com banco simulado |
| `npm run dev` | Execução com reinício automático do Node |
| `npm run db:check` | Ping e contagens somente de leitura no banco configurado |
| `npm run test:smoke` | Inicialização real, GETs de verificação e encerramento |
| `npm run test:atlas` | Testes opcionais com criação e remoção de bancos descartáveis separados |
| `npm run db:indexes` | Confirmação manual dos índices previstos |
| `npm run postman:generate` | Geração dos exports JSON a partir das rotas e dos exemplos |

O teste de contrato depende de `postman/LABIELOS.postman_collection.json` e `postman/LABIELOS.postman_environment.json`. O diretório atual contém a representação nativa do Postman em YAML; a ausência dos exports JSON causa falha desse teste, independentemente do funcionamento HTTP. A geração dos exports é uma operação separada de preparação dos artefatos. Os cenários HTTP locais exercitam as 53 rotas; a suíte não comprova entrega real de e-mails nem validação visual completa.

## Limitações conhecidas

Modelos 3D ficam em disco, com limite de 50 MiB; o backup deve incluir uploads e banco. Datas de solicitações/eventos são texto brasileiro, datas de expiração/cadastro/vínculos são BSON Date e atualizações de recursos são strings ISO. Sessões novas guardam hash SHA-256 do token; sessões legadas continuam compatíveis até expiração ou revogação. O modo demonstração e os códigos temporários em texto não representam uma proteção de produção completa. A análise de segurança está em [revisao-tecnica.md](docs/revisao-tecnica.md).

## Documentação

- [Arquitetura e execução do back-end](backend/README.md).
- [Contrato HTTP de integração](docs/integracao-backend.md).
- [Modelo de dados](docs/database.md).
- [Convenções do back-end](docs/padronizacao-backend.md).
- [Segurança, validação e limitações](docs/revisao-tecnica.md).
- [Guia de estudos](docs/guia-backend.md).
- [Front-end](docs/frontend.md) e [design system](docs/design-system.md).
- [Uso do Postman](postman/README.md).
- [Evolução técnica](docs/migracao-node.md).
