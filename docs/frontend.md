# Front-end do LABIELOS

## Objetivo e arquitetura

O front-end permite que organizações solicitantes e fabricantes acompanhem a produção de peças por manufatura aditiva. Utilizamos HTML para estruturar as páginas, CSS para os estilos e JavaScript para interações, consultas à API e atualização dos elementos da interface.

A aplicação segue a arquitetura cliente-servidor. O navegador apresenta os dados; o servidor Node.js valida as requisições, aplica as permissões e acessa o MongoDB Atlas. Os arquivos do site e a API são servidos na mesma origem. As áreas autenticadas dependem do servidor e de uma sessão válida; abrir os arquivos HTML diretamente não reproduz essa integração.

## Organização

| Diretório | Responsabilidade |
|---|---|
| `html/` | Cadastro, login, perfil, contato, recuperação de senha, administração e páginas institucionais. |
| `html/client/` | Visão geral, solicitações, detalhes, parceiros, materiais e relatórios da organização solicitante. |
| `html/fabricator/` | Visão geral, fila global, demandas, detalhes, impressoras e materiais do fabricante. |
| `css/style.css` | Tokens visuais e estilos globais. |
| `css/components/` | Botões, cartões, formulários, tabelas, modais, navegação, etapas e acessibilidade. |
| `css/pages/` | Estilos específicos de cada página. |
| `js/` | Módulos de integração HTTP, renderização e interação. |
| `content/img/` | Logotipos, favicon e recursos gráficos; `old/` conserva versões anteriores. |

A página pública inicial é `index.html`. Os padrões visuais estão detalhados em [design-system.md](./design-system.md).

## Páginas e funcionalidades

### Área pública e conta

A página inicial apresenta a plataforma, os perfis de acesso e os atalhos de cadastro e login. O cadastro inclui dados pessoais, confirmação de e-mail, escolha entre organização nova e ingresso em uma existente, dados institucionais e revisão. Fabricantes precisam informar endereço. Uma organização nova inicia com vínculo administrativo; o ingresso depende da aprovação de um administrador.

Login, recuperação de senha, edição do perfil, foto e troca de credenciais utilizam a API. A confirmação da troca de e-mail, a alteração de senha e a recuperação invalidam sessões conforme as regras do servidor. A interface apresenta mensagens de erro devolvidas no campo `detail`.

### Organização solicitante

A área solicitante consulta solicitações, parceiros e materiais disponíveis. A criação de solicitação utiliza um assistente de quatro etapas, gerado por `nova-solicitacao.js`, com validação por etapa e envio final em JSON ou multipart quando há modelo 3D.

Solicitações novas entram na fila global, sem seleção prévia de fabricante. A organização acompanha produção, entrega de material próprio, retirada e histórico. Na etapa de retirada, pode aprovar a peça ou devolvê-la para ajuste, com motivo de pelo menos dez caracteres.

A visão geral e a lista de solicitações destacam os pedidos em andamento. Relatórios reúne os registros consultados na API, indicadores, filtros, gráficos e exportação CSV com separador ponto e vírgula e BOM. O cálculo e a filtragem dos relatórios ocorrem no navegador; não existe uma rota agregada específica de relatórios. `html/client/historico.html` redireciona para a página de relatórios.

Os cartões de parceiros apresentam tecnologias, impressoras, materiais, contatos e locais de retirada. Essas informações vêm da API; catálogos fixos de sugestões e textos da interface não representam registros do banco.

### Fabricante e produção

O fabricante consulta a fila global e aceita uma solicitação disponível. As demandas atribuídas são obtidas do servidor, que aplica os filtros de acesso. Cada transição usa sua própria rota POST: aceitar, devolver à fila, iniciar produção, confirmar recebimento e concluir. A edição PATCH não altera o status.

O início de produção associa uma impressora e a origem do material. Material doado é selecionado do estoque; material fornecido pelo solicitante leva ao estado Aguardando material até a confirmação do recebimento. A conclusão informa a retirada e, quando aplicável, a quantidade de material doado consumida. A API controla a baixa de estoque e a atualização da impressora.

O cadastro de impressoras registra informações e disponibilidade. A plataforma não envia comandos de impressão a equipamentos físicos.

### Administração

A página compartilhada de administração permite consultar pedidos de ingresso, aprovar ou recusar vínculos, administrar membros, editar dados institucionais e manter endereços de fabricantes. A interface oculta ações incompatíveis com o perfil, mas a permissão efetiva é conferida no servidor.

A exclusão de organização exige confirmação visual pelo nome e pode ser recusada pela API quando há demandas pendentes. A validação de CNPJ na interface inclui dígitos verificadores; o back-end normaliza e confere comprimento e unicidade, sem o mesmo cálculo.

## Módulos JavaScript

| Arquivo em `js/` | Responsabilidade |
|---|---|
| `api.js` | Centraliza chamadas da API com fetch, credenciais da mesma origem, JSON/FormData e tratamento de erros. |
| `login.js` | Envia credenciais, interpreta o resultado e direciona o acesso autenticado. |
| `cadastro.js` | Coordena etapas, confirmação de e-mail, organização, endereço e cadastro. |
| `recuperar-senha.js` | Coordena solicitação de código, verificação e redefinição da senha. |
| `perfil.js` | Consulta e edita perfil, foto, cargo e credenciais; oferece os fluxos de exclusão da conta. |
| `admin.js` | Administra organizações, vínculos e endereços. |
| `prototipo.js` | Renderiza solicitações e parceiros; compartilha detalhes, histórico, etapas e ações do solicitante. O nome é histórico; os dados são obtidos da API. |
| `fabricator.js` | Renderiza fila e demandas, aplica filtros e preferências de colunas e coordena ações do fabricante. |
| `nova-solicitacao.js` | Monta o assistente de criação e envia os dados com arquivo opcional. |
| `materiais.js` | Consulta materiais para solicitantes e gerencia estoque para fabricantes. |
| `impressoras.js` | Consulta, cadastra, edita e remove impressoras do fabricante. |
| `relatorios.js` | Calcula indicadores, aplica filtros, desenha gráficos e exporta CSV no navegador. |
| `filtros.js` | Reutiliza filtros de texto e data nas tabelas. |
| `navbar-painel.js` | Monta a navegação de páginas compartilhadas, considerando a origem e os vínculos ativos. |
| `visualizador-3d.js` | Usa three.js para apresentar STL, OBJ e 3MF, com órbita, enquadramento, malha e dimensões. |
| `sugestoes.js` | Apresenta sugestões de datalist em uma lista personalizada que mantém entrada livre. |
| `select-estilizado.js` | Apresenta opções de seleção com estilo próprio, preservando o select nativo. |
| `mostrar-senha.js` | Alterna a visibilidade dos campos de senha. |
| `contato.js` | Envia o formulário de contato à API e apresenta o resultado. |
| `acessibilidade.js` | Controla tamanho de fonte e alto contraste, com persistência da preferência de contraste. |
| `interface.js` | Controla o retorno ao topo da página. |
| `legal.js` | Arquivo vazio, sem comportamento JavaScript implementado. |

## Integrações e dependências externas

`js/api.js` usa fetch para a API Node.js. As sessões são transmitidas por cookie; não há token Bearer nem JWT. Requisições JSON usam serialização e interpretação de objetos; uploads usam FormData, com boundary definido pelo navegador.

O preenchimento de CEP em cadastro e administração consulta ViaCEP; falhas permitem preenchimento manual. Google Fonts fornece Inter. Páginas públicas incluem referências aos widgets VLibras e UserWay. As páginas de detalhes possuem mapa de importação para three.js e seus complementos, com versão fixa no jsDelivr; o visualizador é carregado sob demanda. Links de localização abrem Google Maps.

A visualização suporta STL, OBJ e 3MF. A API também aceita STEP/STP e IGES/IGS para armazenamento e download, sem visualização desses formatos no componente atual. O upload de modelos admite 50 MiB; esse valor aparece como 50 MB na interface.

Essas integrações externas dependem de rede e disponibilidade dos respectivos serviços. Sua presença no código não comprova funcionamento sem conexão ou conformidade integral de acessibilidade.

## Componentes e acessibilidade

Utilizamos elementos semânticos, labels, mensagens de status, atributos ARIA, foco visível e controles de teclado em componentes específicos. Os modais usam dialog; as sugestões implementam interação por setas, Enter e Esc. Existem estilos de alto contraste e tratamento de movimento reduzido em componentes animados.

Os recursos implementados não equivalem a uma auditoria completa de WCAG. Validação visual, navegação por teclado, tecnologias assistivas e responsividade exigem testes próprios no navegador.

## Limitações e evolução

Os relatórios são da área solicitante. Notificações por e-mail de todas as transições e mapa incorporado são possibilidades futuras. Os arquivos 3D permanecem no disco do servidor, o que exige backup conjunto com os dados. As demais limitações de datas, segurança e consistência estão em [revisao-tecnica.md](./revisao-tecnica.md).

O contrato atual está em [integracao-backend.md](./integracao-backend.md). Resultados históricos de testes com APIs simuladas pertencem ao desenvolvimento do protótipo e não comprovam a validação visual completa da implementação atual.
