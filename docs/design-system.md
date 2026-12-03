# Sistema de design do LABIELOS

## Escopo e referências

Organizamos os estilos do LABIELOS em fundamentos visuais, componentes reutilizáveis e regras específicas de página. A interface utiliza HTML, CSS e JavaScript e consome a API em Node.js puro, integrada ao MongoDB Atlas.

O registro de desenvolvimento identifica como referência o arquivo Figma **Design System LABIELOS**, relacionado à disciplina TTI2003, organizado em sete quadros: Capa, Fundamentos Visuais, Inventário de Signos, Componentes, Telas do Protótipo, Microinterações e Referências. Esse registro descreve a referência utilizada; os valores efetivamente aplicados estão no CSS do projeto.

A descrição da arquitetura atual encontra-se em [frontend.md](./frontend.md) e [backend.md](./backend.md). O histórico de integração está separado ao final deste documento.

## Fundamentos visuais

### Cores

| Papel | Valor | Aplicação |
|---|---|---|
| Primária | `#0B2740` | Cabeçalhos, navegação e ações principais. |
| Secundária | `#174C68` | Apoio visual e ações operacionais. |
| Acento | `#3B82A0` | Detalhes, foco e representação do modelo 3D. |
| Fundo secundário | `#EDF6F8` | Cartões e áreas de suporte. |
| Sucesso | `#2E9A7B` | Confirmações e estados concluídos. |
| Erro | `#C94B4B` | Falhas e ações que exigem correção. |
| Alerta | `#C5BA27` | Atenção e estados intermediários. |

Os tokens são definidos em `css/style.css`, incluindo variantes de fundo e texto para estados semânticos. A cor de acento não deve ser tomada isoladamente como garantia de contraste de texto pequeno. A verificação de contraste precisa considerar cor de texto, fundo e estado efetivamente renderizado.

### Tipografia, espaçamento e estados

A família utilizada é Inter, com alternativas sans-serif. Títulos e corpo compartilham a família, diferenciados por tamanho e peso. O token `--borda-radius` define 12 px. Conforme os registros da referência visual, não havia uma escala completa de espaçamentos nem valores hexadecimais para cada estado interativo; a implementação contém os valores concretos utilizados.

Os estados de botões usam os tokens do projeto e combinações por `color-mix()`. Componentes distinguem repouso, hover, foco, ativação e indisponibilidade. A presença desses estilos não substitui testes de contraste e interação em cada página.

## Organização dos estilos

| Arquivo ou diretório | Responsabilidade |
|---|---|
| `css/style.css` | Tokens, tipografia e regras globais. |
| `css/components/buttons.css` | Botões e suas variantes de tamanho e finalidade. |
| `css/components/badges.css` | Indicadores de prioridade, solicitação, material e impressora. |
| `css/components/forms.css` | Campos, selects, validação visual e estados ocultos de formulários. |
| `css/components/table.css` | Tabelas, filtros, ações e escolha de colunas. |
| `css/components/cards.css` | Blocos, cabeçalhos, listas de detalhes e links compartilhados. |
| `css/components/modal.css` | Modais e áreas de ação. |
| `css/components/stepper.css` | Assistente de criação de solicitação. |
| `css/components/navbar.css` | Navegação e menu de perfil. |
| `css/components/accessibility.css` | Foco, contraste e recursos de acessibilidade. |
| `css/pages/` | Disposição e componentes específicos de cada página. |

## Componentes e interação

### Botões e tabelas

As ações principais e secundárias utilizam variantes próprias. `.btn-sm` possui espaçamento interno de 7 × 14 px e fonte de 0,85 rem para atalhos compactos. `.btn-ferramenta` identifica utilidades como atualização e seleção de colunas; estados de abertura utilizam `aria-expanded`. A animação de carregamento considera a preferência de movimento reduzido.

Nas tabelas, `td.celula-acoes` mantém o comportamento de célula. Os botões são agrupados em `div.acoes-tabela`, com flex, espaçamento de 6 px e sem quebra de linha. `.btn-acao-tabela` possui altura de 32 px. Em áreas estreitas, `.tabela-wrap` permite rolagem horizontal. As ações superiores dos detalhes usam `.detalhe-acoes`, e botões de cabeçalho preservam seu texto em uma linha.

Os filtros por coluna oferecem operações de texto e data. Nas demandas, as preferências de colunas são armazenadas localmente com a chave `labielosFabricanteColunas`; protocolo, demanda e status são colunas fixas. Essas preferências não alteram o contrato da API nem os documentos do banco.

### Formulários, sugestões e modais

Os campos com sugestões, implementados em `js/sugestoes.js`, permitem selecionar uma opção ou escrever outro valor. O datalist mantém as sugestões, e o componente apresenta uma lista personalizada com interação por teclado. Elementos gerados dinamicamente são ativados por `window.ativarSugestoes(raiz)`.

O componente de select estilizado possui outra finalidade: apresenta opções fechadas e conserva o select nativo para valor e validação. A diferença entre seleção e texto livre deve permanecer perceptível.

Os modais utilizam dialog, cabeçalho, área de conteúdo, ações e mensagens de erro. `abrirModalAcao` é compartilhado pelos fluxos de produção e retirada. Endereços aparecem como cartões com controles de rádio e destaque de seleção. Regras explícitas de `[hidden]` impedem que layouts grid/flex exibam formulários marcados como ocultos.

### Cartões e navegação

Os blocos compartilhados utilizam `.painel-bloco`, `.bloco-cabecalho`, `.eyebrow`, `.detalhes-lista` e `.voltar-link`. As páginas de perfil e administração reutilizam a navegação dos painéis por `js/navbar-painel.js`.

A visão geral do fabricante possui cinco cartões de resumo, tabela de demandas recentes em largura total e cartões de capacidade produtiva e estoque. As abas administrativas permitem rolagem horizontal em telas menores.

## Representação do fluxo de produção

Os estados atuais são Aberta, Em análise, Aguardando material, Em produção, Pronta para retirada e Concluída. A etapa Aguardando material aparece quando o solicitante fornece o material. A linha de progresso acompanha a etapa atual por variáveis CSS; a faixa Próxima etapa contextualiza a ação disponível para cada perfil.

A devolução à fila ocorre a partir de Em análise. A conclusão da produção leva a Pronta para retirada; a aprovação do solicitante leva a Concluída. Um pedido de ajuste retorna a Em produção. As transições utilizam rotas POST específicas, e não uma alteração genérica do campo status via PATCH.

Badges distinguem os estados; Pronta para retirada usa contorno de sucesso, e Concluída usa preenchimento. Material esgotado, estoque baixo, impressora em manutenção e origem do material possuem indicadores próprios. Cor e texto devem ser considerados conjuntamente na interpretação.

O cartão de retirada apresenta endereço, contato e instruções. Ajustes têm aviso próprio com motivo. Os dados exibidos são fornecidos pela API; a interface não controla impressoras físicas.

## Solicitações, relatórios e visualização 3D

A nova solicitação utiliza um assistente de quatro etapas, com indicador de progresso e validações de cada etapa. A escolha de fabricante não integra o fluxo atual de criação: a solicitação entra na fila global.

A página de relatórios calcula indicadores no navegador a partir das solicitações retornadas pela API. Gráficos de barras usam a cor secundária, valores legíveis e interação que filtra a tabela. A exportação CSV também ocorre no navegador. O antigo endereço de histórico redireciona para relatórios.

O cartão de arquivo oferece visualização e download. O visualizador utiliza three.js, carregado sob demanda, e suporta STL, OBJ e 3MF. Apresenta órbita, centralização, malha, grade e informações geométricas. A cor do modelo vem dos tokens CSS; botões do visualizador utilizam `aria-pressed`. O aceite de outros formatos pela API não implica capacidade de renderizá-los.

## Acessibilidade e limites de validação

A implementação inclui HTML semântico, nomes acessíveis, foco visível, atributos ARIA, status de formulário e controles de teclado em componentes específicos. Há alto contraste e regras de movimento reduzido. Esses recursos são verificáveis no código, mas não comprovam conformidade integral com WCAG ou validação de todas as combinações de navegador e tecnologia assistiva.

## Histórico de integração e colaboração

Os registros anteriores documentam a evolução do protótipo visual, a conexão inicial de login, cadastro e perfil e, posteriormente, dos painéis de solicitante e fabricante. A integração inicial foi elaborada com auxílio do ChatGPT e um back-end de referência em FastAPI e MongoDB Atlas. O registro dessa etapa informa que a implementação de referência produzida com esse auxílio foi descartada, enquanto o front-end foi aproveitado. Essa informação se refere à referência daquela etapa, sem atribuir autoria individual ou caracterizar toda a implementação posterior.

Em seguida, o projeto utilizou um back-end Python/FastAPI e foi migrado para JavaScript com Node.js puro. A arquitetura atual está descrita na documentação principal; o FastAPI pertence ao histórico. A evolução do back-end é tratada em [migracao-node.md](./migracao-node.md).

Os registros também descrevem a substituição de dados demonstrativos por consultas reais, a evolução da fila, administração, materiais, impressoras, retirada e relatórios. Estados antigos como Aguardando aceite e Recusada e o envio de status por PATCH não representam o contrato atual. Os registros originais de desenvolvimento são mantidos nos backups locais; testes históricos com API simulada não equivalem à validação visual completa da versão atual.
