# Contrato HTTP de integração — LABIELOS

A integração entre navegador e servidor utiliza a API existente em Node.js puro. O site é entregue pela mesma instância HTTP; js/api.js envia as requisições com credenciais da mesma origem. Este documento descreve os métodos, os dados e as regras implementadas, sem propor novos endpoints.

## Transporte e autenticação

- Prefixo das rotas: `/api`. A URL-base padrão é `http://127.0.0.1:8000`.
- Corpos de dados usam `application/json`. Uploads usam `multipart/form-data` com boundary gerado pelo navegador ou Postman.
- O cookie `labielos_session` contém o token opaco. A autorização usa a sessão e os vínculos; não há Bearer/JWT.
- O token das novas sessões é persistido como hash; o cliente continua enviando o token bruto do cookie. A leitura legada mantém compatibilidade.
- Em parâmetros de caminho, o protocolo `#0001` deve ser codificado como `%230001`. O roteador decodifica os segmentos.
- Campos não declarados pelos validadores não são copiados livremente para o banco. PATCH preserva campos omitidos; nulidade depende da regra do campo.
- Respostas normais são JSON. Downloads são binários e 204 não tem corpo.

## Status e erros comuns

| Status | Significado na implementação |
|---|---|
| 200 / 201 / 204 | Sucesso conforme a tabela de cada rota |
| 400 | JSON/URL/multipart inválido ou código de confirmação incorreto/expirado, conforme a operação |
| 401 | Sessão ausente/inválida, credenciais ou senha atual incorreta |
| 403 | Origem não autorizada ou perfil/vínculo/papel sem acesso |
| 404 | Rota/recurso ausente ou solicitação não visível |
| 405 | Caminho conhecido com método não cadastrado; Allow indica métodos existentes |
| 409 | Conflito de estado, unicidade, estoque concorrente ou impedimento administrativo |
| 413 / 415 | Corpo acima do limite de leitura ou tipo de corpo não aceito |
| 422 | Entrada que não atende à validação ou à regra de negócio |
| 500 | Falha inesperada, com mensagem pública genérica |
| 502 / 503 | Falha de transporte ou configuração do contato |

Erros são objetos `{"detail":"mensagem"}`. As condições específicas abaixo complementam esses erros de transporte e infraestrutura. Uma rota pública também está sujeita à política CORS.

## Perfis de acesso

| Identificação | Regra |
|---|---|
| Público | Não exige sessão; a regra específica ainda valida os dados |
| Sessão | Usuário autenticado; o controlador pode exigir organização ativa adicional |
| Admin | Administrador com vínculo ativo na organização ativa do org_id; ID inválido de organização produz 403 |
| Fabricante | Vínculo e organização fabricante ativos |
| Solicitante | Vínculo e organização do tipo organizacao ativos |

A indicação da tabela de rotas não executa a autorização. A verificação ocorre nos controladores/serviços, utilizando a primeira organização ativa compatível com o tipo exigido.

## Inventário de rotas

| Método | Caminho | Finalidade | Sucesso | Acesso previsto |
|---|---|---|---|---|
| GET | `/api/health` | Verificar o processo HTTP | 200 | Público |
| POST | `/api/auth/login` | Autenticar a conta | 200 | Público |
| POST | `/api/auth/register` | Cadastrar conta e vínculo | 201 | Público |
| POST | `/api/auth/logout` | Encerrar sessão | 200 | Público |
| GET | `/api/me` | Consultar perfil e vínculos | 200 | Sessão |
| PATCH | `/api/me` | Atualizar perfil | 200 | Sessão |
| DELETE | `/api/me` | Excluir a própria conta | 204 | Sessão |
| PATCH | `/api/me/memberships/:membership_id/cargo` | Alterar cargo do próprio vínculo | 200 | Sessão |
| POST | `/api/me/photo` | Enviar foto | 200 | Sessão |
| GET | `/api/me/photo` | Obter foto | 200 | Sessão |
| POST | `/api/me/email/start` | Iniciar troca de e-mail | 200 | Sessão |
| POST | `/api/me/email/confirm` | Confirmar troca de e-mail | 200 | Sessão |
| POST | `/api/me/password` | Trocar senha | 200 | Sessão |
| POST | `/api/auth/email/verify/start` | Emitir código de cadastro | 200 | Público |
| POST | `/api/auth/email/verify/confirm` | Confirmar código de cadastro | 200 | Público |
| POST | `/api/auth/password/forgot` | Solicitar recuperação | 200 | Público |
| POST | `/api/auth/password/verify` | Conferir recuperação | 200 | Público |
| POST | `/api/auth/password/reset` | Redefinir senha | 200 | Público |
| GET | `/api/organizations` | Buscar organizações | 200 | Público |
| GET | `/api/organizations/:org_id` | Consultar organização administrada | 200 | Admin |
| PATCH | `/api/organizations/:org_id` | Editar organização | 200 | Admin |
| DELETE | `/api/organizations/:org_id` | Remover organização | 204 | Admin |
| GET | `/api/organizations/:org_id/requests` | Listar pedidos pendentes | 200 | Admin |
| POST | `/api/organizations/:org_id/requests/:membership_id` | Decidir ingresso | 200 | Admin |
| GET | `/api/organizations/:org_id/members` | Listar membros | 200 | Admin |
| PATCH | `/api/organizations/:org_id/members/:membership_id` | Alterar papel | 200 | Admin |
| DELETE | `/api/organizations/:org_id/members/:membership_id` | Remover vínculo | 204 | Admin |
| GET | `/api/organizacao/enderecos` | Consultar endereços próprios | 200 | Sessão |
| GET | `/api/materiais` | Listar materiais | 200 | Sessão |
| POST | `/api/materiais` | Cadastrar material | 201 | Fabricante |
| PATCH | `/api/materiais/:id` | Editar material | 200 | Fabricante |
| DELETE | `/api/materiais/:id` | Remover material | 204 | Fabricante |
| GET | `/api/impressoras` | Listar impressoras | 200 | Fabricante |
| POST | `/api/impressoras` | Cadastrar impressora | 201 | Fabricante |
| PATCH | `/api/impressoras/:id` | Editar impressora | 200 | Fabricante |
| DELETE | `/api/impressoras/:id` | Remover impressora | 204 | Fabricante |
| GET | `/api/parceiros` | Consultar capacidade dos parceiros | 200 | Sessão |
| POST | `/api/contato` | Enviar contato | 200 | Público |
| POST | `/api/solicitacoes` | Criar solicitação | 201 | Solicitante |
| GET | `/api/solicitacoes` | Listar solicitações do contexto | 200 | Sessão |
| GET | `/api/fila` | Consultar fila global | 200 | Fabricante |
| GET | `/api/solicitacoes/:protocolo` | Consultar solicitação | 200 | Sessão |
| PATCH | `/api/solicitacoes/:protocolo` | Editar solicitação própria | 200 | Solicitante |
| POST | `/api/solicitacoes/:protocolo/aceitar` | Assumir solicitação | 200 | Fabricante |
| POST | `/api/solicitacoes/:protocolo/devolver` | Devolver à fila | 200 | Fabricante |
| POST | `/api/solicitacoes/:protocolo/iniciar-producao` | Definir produção | 200 | Fabricante |
| POST | `/api/solicitacoes/:protocolo/material-recebido` | Confirmar material entregue | 200 | Fabricante |
| POST | `/api/solicitacoes/:protocolo/concluir-producao` | Concluir e informar retirada | 200 | Fabricante |
| POST | `/api/solicitacoes/:protocolo/aprovar` | Aprovar peça | 200 | Solicitante |
| POST | `/api/solicitacoes/:protocolo/reprovar` | Solicitar ajuste | 200 | Solicitante |
| GET | `/api/solicitacoes/:protocolo/historico` | Consultar histórico | 200 | Sessão |
| POST | `/api/solicitacoes/:protocolo/historico` | Acrescentar comentário/anexo | 200 | Sessão |
| GET | `/api/solicitacoes/:protocolo/arquivo3d` | Baixar modelo 3D | 200 | Sessão |
| GET | `/api/solicitacoes/:protocolo/historico/:indice/anexo` | Abrir/baixar anexo do histórico | 200 | Sessão |

## Operações e condições específicas

### GET `/api/health`

Verificar o processo HTTP. Público; a conexão inicial é conferida ao iniciar o servidor.

**Corpo:** não é necessário.

**Resposta 200:** Objeto {status: "ok"}; não executa um novo ping de banco.

### POST `/api/auth/login`

Autenticar a conta. Busca e-mail em minúsculas, verifica senha_hash e cria sessão. lembrar controla a persistência do cookie.

**Corpo:** campos do esquema [ login ](#campos-login). Obrigatoriedade conforme o esquema e as condições da operação.

**Resposta 200:** Objeto message e cabeçalho Set-Cookie.

**Impedimentos específicos:** 401: credenciais inválidas. 403: somente vínculo pendente, sem vínculo ativo.

### POST `/api/auth/register`

Cadastrar conta e vínculo. vinculo=nova cria organização ativa e admin; fabricante exige endereço. vinculo=existente exige organizacao_id de organização ativa do tipo informado e cria pedido pending. Conta existente pode ser reaproveitada quando a senha confere.

**Corpo:** campos do esquema [ register ](#campos-register). Obrigatoriedade conforme o esquema e as condições da operação.

**Resposta 201:** Objeto message e acesso_liberado. Organização nova recebe Set-Cookie; ingresso pendente não recebe sessão.

**Impedimentos específicos:** 409: e-mail com senha incompatível ou CNPJ já usado. 422: termos, código confirmado, organização ou endereço inválidos.

### POST `/api/auth/logout`

Encerrar sessão. Aceita ausência de cookie. Revoga a sessão nova pelo hash e admite o formato legado.

**Corpo:** não é necessário.

**Resposta 200:** Objeto message e cookie removido.

### GET `/api/me`

Consultar perfil e vínculos. Inclui foto como URL protegida quando cadastrada; apresenta papéis e status dos vínculos.

**Corpo:** não é necessário.

**Resposta 200:** Objeto {user, memberships}; user não inclui senha_hash.

### PATCH `/api/me`

Atualizar perfil. Aceita somente campos de perfil declarados; não altera e-mail, senha ou papel.

**Corpo:** campos do esquema [ profile ](#campos-profile). Aplicação parcial: campos omitidos permanecem inalterados.

**Resposta 200:** Objeto message.

**Impedimentos específicos:** 422: nome ou sobrenome vazio/nulo.

### DELETE `/api/me`

Excluir a própria conta. Encerra vínculos, remove foto/conta e revoga sessões. Não pode deixar uma organização sem responsável.

**Corpo:** não é necessário.

**Resposta 204:** Sem corpo.

**Impedimentos específicos:** 409: único administrador ativo de organização ainda ativa.

### PATCH `/api/me/memberships/:membership_id/cargo`

Alterar cargo do próprio vínculo. Filtra vínculo pelo usuário autenticado. O cargo é armazenado por vínculo, não diretamente no usuário.

**Caminho:** `membership_id`. Identificadores de documentos em representação hexadecimal de 24 caracteres.

**Corpo:** campos do esquema [ cargo ](#campos-cargo). O campo indicado é obrigatório, inclusive nesta rota PATCH.

**Resposta 200:** Objeto message.

**Impedimentos específicos:** 404: ID inválido, vínculo inexistente, não ativo ou de outra pessoa.

### POST `/api/me/photo`

Enviar foto. Multipart com campo de arquivo photo; MIME image/png, image/jpeg ou image/webp. Grava BSON binário em fotos_perfil.

**Corpo:** multipart com o arquivo photo.

**Resposta 200:** Objeto message.

**Impedimentos específicos:** 422: arquivo ausente, MIME não aceito ou conteúdo acima de 2 MiB.

### GET `/api/me/photo`

Obter foto. Consulta fotos_perfil e mantém leitura alternativa do arquivo antigo em uploads/fotos.

**Corpo:** não é necessário.

**Resposta 200:** Bytes da imagem e seu Content-Type; Cache-Control privado.

**Impedimentos específicos:** 404: sem foto ou arquivo legado ausente.

### POST `/api/me/email/start`

Iniciar troca de e-mail. Grava pendência de 15 minutos, envia ao e-mail atual quando o transporte confirma e mantém alternativa no console em demonstração.

**Corpo:** campos do esquema [ emailStart ](#campos-emailstart). Obrigatoriedade conforme o esquema e as condições da operação.

**Resposta 200:** Objeto message.

**Impedimentos específicos:** 401: senha atual incorreta. 409: e-mail ocupado. 422: e-mail igual ao atual.

### POST `/api/me/email/confirm`

Confirmar troca de e-mail. Atualiza e-mail, remove campos pendentes e revoga sessões. Conflito de índice único também pode produzir 409.

**Corpo:** campos do esquema [ emailConfirm ](#campos-emailconfirm). Obrigatoriedade conforme o esquema e as condições da operação.

**Resposta 200:** Objeto message; exige novo login.

**Impedimentos específicos:** 422: pendência ausente, código incorreto ou expirado.

### POST `/api/me/password`

Trocar senha. Persiste novo PBKDF2 e revoga as sessões do usuário.

**Corpo:** campos do esquema [ password ](#campos-password). Obrigatoriedade conforme o esquema e as condições da operação.

**Resposta 200:** Objeto message; exige novo login.

**Impedimentos específicos:** 401: senha atual incorreta.

### POST `/api/auth/email/verify/start`

Emitir código de cadastro. Código de seis dígitos, válido por 10 minutos; enviado é o resultado do transporte. codigo só é exposto quando não enviado e DEMO_CODES permite.

**Corpo:** campos do esquema [ email ](#campos-email). Obrigatoriedade conforme o esquema e as condições da operação.

**Resposta 200:** Objeto {enviado, codigo}.

### POST `/api/auth/email/verify/confirm`

Confirmar código de cadastro. Marca o código como verificado; o cadastro exige essa confirmação.

**Corpo:** campos do esquema [ code ](#campos-code). Obrigatoriedade conforme o esquema e as condições da operação.

**Resposta 200:** Objeto message.

**Impedimentos específicos:** 400: código incorreto ou expirado.

### POST `/api/auth/password/forgot`

Solicitar recuperação. A ausência de conta não gera erro específico nem grava código de recuperação. O formato e a exposição de código obedecem ao modo demonstração.

**Corpo:** campos do esquema [ email ](#campos-email). Obrigatoriedade conforme o esquema e as condições da operação.

**Resposta 200:** Objeto {enviado, codigo}.

### POST `/api/auth/password/verify`

Conferir recuperação. Marca o registro como verificado antes da redefinição.

**Corpo:** campos do esquema [ code ](#campos-code). Obrigatoriedade conforme o esquema e as condições da operação.

**Resposta 200:** Objeto message.

**Impedimentos específicos:** 400: código incorreto ou expirado.

### POST `/api/auth/password/reset`

Redefinir senha. Gera novo hash, remove código de recuperação e revoga sessões.

**Corpo:** campos do esquema [ reset ](#campos-reset). Obrigatoriedade conforme o esquema e as condições da operação.

**Resposta 200:** Objeto message.

**Impedimentos específicos:** 400: código ausente, não confirmado, incorreto, expirado ou sem conta correspondente.

### GET `/api/organizations`

Buscar organizações. Query q: texto literal de busca por nome, sem regex livre; tipo: filtro de igualdade. Retorna até 20 organizações active.

**Corpo:** não é necessário.

**Resposta 200:** Objeto {items: [{id, nome}]}.

### GET `/api/organizations/:org_id`

Consultar organização administrada. Exige administrador ativo daquela organização ativa. ID inválido de organização produz 403.

**Caminho:** `org_id`. Identificadores de documentos em representação hexadecimal de 24 caracteres.

**Corpo:** não é necessário.

**Resposta 200:** Objeto público de organização.

### PATCH `/api/organizations/:org_id`

Editar organização. Para fabricante, enderecos substitui a lista; itens sem id recebem UUID. Para solicitante, enderecos não é aplicado. O tipo não é editável.

**Caminho:** `org_id`. Identificadores de documentos em representação hexadecimal de 24 caracteres.

**Corpo:** campos do esquema [ organization ](#campos-organization). Aplicação parcial: campos omitidos permanecem inalterados.

**Resposta 200:** Objeto público atualizado.

**Impedimentos específicos:** 409: CNPJ já usado. 422: CNPJ sem 14 dígitos, endereço sem itens ou nomes de endereço repetidos.

### DELETE `/api/organizations/:org_id`

Remover organização. Exclusão definitiva de organização, vínculos, materiais e impressoras próprios. Solicitações concluídas permanecem. Revoga sessões quando não restam vínculos ativos.

**Caminho:** `org_id`. Identificadores de documentos em representação hexadecimal de 24 caracteres.

**Corpo:** não é necessário.

**Resposta 204:** Sem corpo.

**Impedimentos específicos:** 409: solicitações pendentes para a solicitante, ou demandas atribuídas em andamento para o fabricante.

### GET `/api/organizations/:org_id/requests`

Listar pedidos pendentes. Lista vínculos pending e ignora usuários que já não existem.

**Caminho:** `org_id`. Identificadores de documentos em representação hexadecimal de 24 caracteres.

**Corpo:** não é necessário.

**Resposta 200:** Lista de pedidos com membership_id, user_id, nome, sobrenome, email, job_title, role, justification e created_at.

### POST `/api/organizations/:org_id/requests/:membership_id`

Decidir ingresso. approve=true ativa o vínculo e registra aprovação; false marca rejected.

**Caminho:** `org_id`, `membership_id`. Identificadores de documentos em representação hexadecimal de 24 caracteres.

**Corpo:** campos do esquema [ decision ](#campos-decision). Obrigatoriedade conforme o esquema e as condições da operação.

**Resposta 200:** Objeto message.

**Impedimentos específicos:** 404: ID inválido ou pedido não pendente daquela organização.

### GET `/api/organizations/:org_id/members`

Listar membros. Lista vínculos active; datas públicas usam a representação ISO produzida pelo auxiliar.

**Caminho:** `org_id`. Identificadores de documentos em representação hexadecimal de 24 caracteres.

**Corpo:** não é necessário.

**Resposta 200:** Lista com membership_id, user_id, nome, sobrenome, email, job_title, role, membership_status e joined_at.

### PATCH `/api/organizations/:org_id/members/:membership_id`

Alterar papel. Aceita admin ou member. O alvo precisa pertencer à organização e estar ativo.

**Caminho:** `org_id`, `membership_id`. Identificadores de documentos em representação hexadecimal de 24 caracteres.

**Corpo:** campos do esquema [ role ](#campos-role). O campo indicado é obrigatório, inclusive nesta rota PATCH.

**Resposta 200:** Objeto público do membro atualizado.

**Impedimentos específicos:** 400: tentativa de alterar o próprio vínculo. 404: alvo inválido/ausente. 409: retirada do último administrador.

### DELETE `/api/organizations/:org_id/members/:membership_id`

Remover vínculo. Marca o vínculo removed e revoga sessões se não restarem vínculos ativos.

**Caminho:** `org_id`, `membership_id`. Identificadores de documentos em representação hexadecimal de 24 caracteres.

**Corpo:** não é necessário.

**Resposta 204:** Sem corpo.

**Impedimentos específicos:** 400: tentativa de remover o próprio vínculo. 404: alvo inválido/ausente. 409: último administrador.

### GET `/api/organizacao/enderecos`

Consultar endereços próprios. Não exige papel administrativo; o contexto pertence ao usuário autenticado.

**Corpo:** não é necessário.

**Resposta 200:** Lista de endereços da primeira organização ativa.

**Impedimentos específicos:** 403: nenhuma organização ativa.

### GET `/api/materiais`

Listar materiais. Fabricante vê seus itens; solicitante vê itens de fabricantes active.

**Corpo:** não é necessário.

**Resposta 200:** Lista de materiais públicos, ordenada por material.

**Impedimentos específicos:** 403: nenhuma organização ativa compatível.

### POST `/api/materiais`

Cadastrar material. Associa org_id, nome/cidade do fabricante, calcula situacao e registra atualizado_em como string ISO.

**Corpo:** campos do esquema [ material ](#campos-material). Obrigatoriedade conforme o esquema e as condições da operação.

**Resposta 201:** Objeto público do material.

### PATCH `/api/materiais/:id`

Editar material. Validação parcial: campos omitidos permanecem. Recalcula situacao a partir da quantidade e do estoque mínimo.

**Caminho:** `id`. Identificadores de documentos em representação hexadecimal de 24 caracteres.

**Corpo:** campos do esquema [ material ](#campos-material). Aplicação parcial: campos omitidos permanecem inalterados.

**Resposta 200:** Objeto público atualizado.

**Impedimentos específicos:** 404: ID inválido ou item fora da organização.

### DELETE `/api/materiais/:id`

Remover material. A rota não contém bloqueio por referência em produção; esse comportamento deve ser considerado no controle operacional.

**Caminho:** `id`. Identificadores de documentos em representação hexadecimal de 24 caracteres.

**Corpo:** não é necessário.

**Resposta 204:** Sem corpo.

**Impedimentos específicos:** 404: ID inválido ou item fora da organização.

### GET `/api/impressoras`

Listar impressoras. Somente equipamentos da organização fabricante autenticada.

**Corpo:** não é necessário.

**Resposta 200:** Lista de impressoras públicas, ordenada por nome.

### POST `/api/impressoras`

Cadastrar impressora. Associa org_id e registra atualizado_em como string ISO.

**Corpo:** campos do esquema [ printer ](#campos-printer). Obrigatoriedade conforme o esquema e as condições da operação.

**Resposta 201:** Objeto público da impressora.

### PATCH `/api/impressoras/:id`

Editar impressora. Validação parcial; dimensões aceitam inteiro entre 1 e 5000 quando informadas, ou null nos campos opcionais.

**Caminho:** `id`. Identificadores de documentos em representação hexadecimal de 24 caracteres.

**Corpo:** campos do esquema [ printer ](#campos-printer). Aplicação parcial: campos omitidos permanecem inalterados.

**Resposta 200:** Objeto público atualizado.

**Impedimentos específicos:** 404: ID inválido ou item fora da organização.

### DELETE `/api/impressoras/:id`

Remover impressora. A rota não contém bloqueio por uso em demanda; não é uma integração de comando da impressora física.

**Caminho:** `id`. Identificadores de documentos em representação hexadecimal de 24 caracteres.

**Corpo:** não é necessário.

**Resposta 204:** Sem corpo.

**Impedimentos específicos:** 404: ID inválido ou item fora da organização.

### GET `/api/parceiros`

Consultar capacidade dos parceiros. Calcula disponibilidade por impressoras; conta demandas ativas e concluídas. Para solicitante, inclui concluidas_com_voce.

**Corpo:** não é necessário.

**Resposta 200:** Lista de parceiros, indicadores, equipamentos, materiais de doação, endereços e contato.

### POST `/api/contato`

Enviar contato. Destinatário: CONTATO_EMAIL ou remetente configurado. O e-mail do visitante é Reply-To.

**Corpo:** campos do esquema [ contact ](#campos-contact). Obrigatoriedade conforme o esquema e as condições da operação.

**Resposta 200:** Objeto message.

**Impedimentos específicos:** 503: destinatário não configurado. 502: transporte não confirmou envio.

### POST `/api/solicitacoes`

Criar solicitação. JSON ou multipart com arquivo3d opcional. Cria protocolo sequencial, status Aberta e evento de criação. O prazo não pode ser uma data passada ou inexistente.

**Corpo:** campos do esquema [ request ](#campos-request). Obrigatoriedade conforme o esquema e as condições da operação.

**Resposta 201:** Objeto público de solicitação.

**Impedimentos específicos:** 422: prazo ou arquivo inválido.

### GET `/api/solicitacoes`

Listar solicitações do contexto. Solicitante vê as próprias; fabricante vê as atribuídas. Ordenação por _id decrescente, não por data textual.

**Corpo:** não é necessário.

**Resposta 200:** Lista de solicitações públicas.

**Impedimentos específicos:** 403: nenhuma organização ativa compatível.

### GET `/api/fila`

Consultar fila global. Disponível a fabricantes ativos; ordena por _id decrescente.

**Corpo:** não é necessário.

**Resposta 200:** Lista de solicitações públicas abertas e sem atribuição.

### GET `/api/solicitacoes/:protocolo`

Consultar solicitação. Permite dono, fabricante atribuído ou fabricante consultando item aberto da fila.

**Caminho:** `protocolo`. Protocolo público codificado na URL.

**Corpo:** não é necessário.

**Resposta 200:** Objeto público de solicitação.

**Impedimentos específicos:** 404: solicitação ausente ou sem visibilidade.

### PATCH `/api/solicitacoes/:protocolo`

Editar solicitação própria. JSON ou multipart com arquivo3d opcional. Ignora status/dono não declarados; não contém bloqueio de edição por estado. Registra evento de edição.

**Caminho:** `protocolo`. Protocolo público codificado na URL.

**Corpo:** campos do esquema [ request ](#campos-request). Aplicação parcial: campos omitidos permanecem inalterados.

**Resposta 200:** Objeto público atualizado.

**Impedimentos específicos:** 404: não pertence à solicitante. 422: prazo ou arquivo inválido.

### POST `/api/solicitacoes/:protocolo/aceitar`

Assumir solicitação. Filtro atômico exige Aberta e atribuido_org_id=null; registra fabricante e histórico.

**Caminho:** `protocolo`. Protocolo público codificado na URL.

**Corpo:** não é necessário.

**Resposta 200:** Solicitação pública em Em análise.

**Impedimentos específicos:** 404: solicitação inexistente. 409: estado/atribuição não permite aceite.

### POST `/api/solicitacoes/:protocolo/devolver`

Devolver à fila. Limpa atribuição e registra histórico.

**Caminho:** `protocolo`. Protocolo público codificado na URL.

**Corpo:** não é necessário.

**Resposta 200:** Solicitação pública em Aberta.

**Impedimentos específicos:** 409: não é demanda própria em análise.

### POST `/api/solicitacoes/:protocolo/iniciar-producao`

Definir produção. Impressora deve pertencer ao fabricante e não pode estar Inativa/Em manutenção; Em uso não é recusado por esta regra. Doação exige material próprio com estoque; fornecimento exige especificação de ao menos 3 caracteres e endereço de entrega.

**Caminho:** `protocolo`. Protocolo público codificado na URL.

**Corpo:** campos do esquema [ start ](#campos-start). Obrigatoriedade conforme o esquema e as condições da operação.

**Resposta 200:** Solicitação pública em Em produção ou Aguardando material.

**Impedimentos específicos:** 404: demanda não atribuída ao fabricante. 409: não está em análise. 422: impressora, material, especificação ou endereço inválido.

### POST `/api/solicitacoes/:protocolo/material-recebido`

Confirmar material entregue. Registra recebido_em e marca a impressora Em uso.

**Caminho:** `protocolo`. Protocolo público codificado na URL.

**Corpo:** não é necessário.

**Resposta 200:** Solicitação pública em Em produção.

**Impedimentos específicos:** 404: não é demanda própria. 409: não está aguardando material.

### POST `/api/solicitacoes/:protocolo/concluir-producao`

Concluir e informar retirada. Transação atualiza demanda, material e impressora. Para doação, quantidade_usada é obrigatória e positiva. Se o item foi removido, registra o consumo histórico sem baixar documento ausente. Seleciona o único endereço ou exige endereco_id válido.

**Caminho:** `protocolo`. Protocolo público codificado na URL.

**Corpo:** campos do esquema [ finish ](#campos-finish). Obrigatoriedade conforme o esquema e as condições da operação.

**Resposta 200:** Solicitação pública em Pronta para retirada.

**Impedimentos específicos:** 404: não é demanda própria. 409: estado alterado/inválido ou concorrência de estoque. 422: endereço, quantidade ou estoque inválido.

### POST `/api/solicitacoes/:protocolo/aprovar`

Aprovar peça. Exige solicitante ativa e filtro conjunto de protocolo, requerente e Pronta para retirada. Não usa buscarSolicitacaoVisivel nessa transição.

**Caminho:** `protocolo`. Protocolo público codificado na URL.

**Corpo:** não é necessário.

**Resposta 200:** Solicitação pública em Concluída, com concluida_em.

**Impedimentos específicos:** 409: dono ou estado incompatível.

### POST `/api/solicitacoes/:protocolo/reprovar`

Solicitar ajuste. Registra motivo e autoria; marca impressora Em uso.

**Caminho:** `protocolo`. Protocolo público codificado na URL.

**Corpo:** campos do esquema [ reject ](#campos-reject). Obrigatoriedade conforme o esquema e as condições da operação.

**Resposta 200:** Solicitação pública em Em produção, com ajuste e retirada=null.

**Impedimentos específicos:** 409: dono ou estado incompatível.

### GET `/api/solicitacoes/:protocolo/historico`

Consultar histórico. A interface pode inverter a apresentação. Autores são resolvidos pelos IDs atuais, com texto histórico como alternativa.

**Caminho:** `protocolo`. Protocolo público codificado na URL.

**Corpo:** não é necessário.

**Resposta 200:** Lista de eventos públicos em ordem de registro. Eventos com anexo gravado pela versão atual trazem `anexo: {nome, formato, tamanho, tipo, url}`; anexos antigos aparecem apenas na descrição.

**Impedimentos específicos:** 404: solicitação ausente ou sem visibilidade.

### POST `/api/solicitacoes/:protocolo/historico`

Acrescentar comentário/anexo. JSON ou multipart com campo arquivo opcional. Com arquivo, o tipo efetivo é Anexo; sem arquivo, é Comentário. O anexo aceita modelos 3D (STL, OBJ, 3MF, STEP/STP, IGES/IGS), imagens (PNG, JPG/JPEG, WEBP, GIF) e PDF, até 50 MiB; fica em disco e sua referência é gravada no evento.

**Caminho:** `protocolo`. Protocolo público codificado na URL.

**Corpo:** campos do esquema [ history ](#campos-history). Obrigatoriedade conforme o esquema e as condições da operação.

**Resposta 200:** Objeto público do evento criado.

**Impedimentos específicos:** 404: solicitação ausente ou sem visibilidade. 422: mensagem vazia sem arquivo, formato de anexo não suportado ou anexo maior que 50 MiB.

### GET `/api/solicitacoes/:protocolo/arquivo3d`

Baixar modelo 3D. Lê uploads/arquivos3d após conferir o nome e o acesso. O conteúdo não vem como JSON.

**Caminho:** `protocolo`. Protocolo público codificado na URL.

**Corpo:** não é necessário.

**Resposta 200:** Bytes com Content-Type do arquivo e Content-Disposition attachment.

**Impedimentos específicos:** 404: sem visibilidade, sem referência ou arquivo local ausente.

### GET `/api/solicitacoes/:protocolo/historico/:indice/anexo`

Abrir ou baixar o anexo de um evento do histórico. Rota acrescentada na versão Node, sem equivalente na referência Python. O conteúdo não vem como JSON.

**Caminho:** `protocolo`. Protocolo público codificado na URL. `indice`. Posição do evento no histórico (a partir de 0), como na `url` devolvida pelo histórico.

**Corpo:** não é necessário.

**Resposta 200:** Bytes com o Content-Type definido pela extensão e `X-Content-Type-Options: nosniff`. Imagens e PDF usam Content-Disposition inline; os demais formatos, attachment.

**Impedimentos específicos:** 404: sem visibilidade, evento sem anexo referenciado ou arquivo local ausente.

## Campos de entrada

Os esquemas abaixo correspondem às regras de `backend/utilitarios/validacao.js`. Obrigatório refere-se à validação completa. Perfil, solicitação e recursos admitem validação parcial nos respectivos PATCH; cargo e papel exigem seus campos mesmo por PATCH. A edição de organização usa campos opcionais e valida integralmente cada endereço informado. Campos optional aceitam null na camada de validação, mas o controlador pode aplicar condições adicionais. Endereços são validados recursivamente.

<a id="campos-login"></a>

### Campos login

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `email` | string | Sim | tamanho mínimo 3; tamanho máximo 200; formato `/^[^@\s]+@[^@\s]+\.[^@\s]+$/` |
| `senha` | string | Sim | tamanho mínimo 0 |
| `lembrar` | booleano | Não | padrão `false` |

<a id="campos-register"></a>

### Campos register

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `nome` | string | Sim | tamanho mínimo 1 |
| `sobrenome` | string | Sim | tamanho mínimo 1 |
| `email` | string | Sim | tamanho mínimo 3; tamanho máximo 200; formato `/^[^@\s]+@[^@\s]+\.[^@\s]+$/` |
| `senha` | string | Sim | tamanho mínimo 6 |
| `tipo` | string | Sim | opções: `organizacao`, `fabricante` |
| `vinculo` | string | Sim | opções: `existente`, `nova` |
| `termos` | booleano | Sim | tipo indicado |
| `verificacao_codigo` | string ou null | Não | tamanho mínimo 0 |
| `organizacao_id` | string ou null | Não | tamanho mínimo 0 |
| `justificativa` | string ou null | Não | tamanho mínimo 0 |
| `nome_organizacao` | string ou null | Não | tamanho mínimo 0 |
| `cnpj` | string ou null | Não | tamanho mínimo 0 |
| `email_institucional` | string ou null | Não | tamanho mínimo 3; tamanho máximo 200; formato `/^[^@\s]+@[^@\s]+\.[^@\s]+$/` |
| `telefone_institucional` | string ou null | Não | tamanho mínimo 0 |
| `cargo` | string ou null | Não | tamanho mínimo 0 |
| `endereco` | objeto ou null | Não | objeto validado campo a campo |
| `endereco.cep` | string | Sim | tamanho mínimo 1 |
| `endereco.logradouro` | string | Sim | tamanho mínimo 1 |
| `endereco.numero` | string | Sim | tamanho mínimo 1 |
| `endereco.complemento` | string | Não | tamanho mínimo 0; padrão `""` |
| `endereco.bairro` | string | Sim | tamanho mínimo 1 |
| `endereco.cidade` | string | Sim | tamanho mínimo 1 |
| `endereco.uf` | string | Sim | tamanho mínimo 2; tamanho máximo 2 |

<a id="campos-profile"></a>

### Campos profile

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `nome` | string ou null | Não | tamanho mínimo 1 |
| `sobrenome` | string ou null | Não | tamanho mínimo 1 |
| `telefone` | string ou null | Não | tamanho mínimo 0 |

<a id="campos-cargo"></a>

### Campos cargo

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `cargo` | string | Sim | tamanho mínimo 1; tamanho máximo 80 |

<a id="campos-emailstart"></a>

### Campos emailStart

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `novo_email` | string | Sim | tamanho mínimo 3; tamanho máximo 200; formato `/^[^@\s]+@[^@\s]+\.[^@\s]+$/` |
| `senha_atual` | string | Sim | tamanho mínimo 0 |

<a id="campos-emailconfirm"></a>

### Campos emailConfirm

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `codigo` | string | Sim | tamanho mínimo 0 |

<a id="campos-password"></a>

### Campos password

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `senha_atual` | string | Sim | tamanho mínimo 0 |
| `nova_senha` | string | Sim | tamanho mínimo 6 |

<a id="campos-email"></a>

### Campos email

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `email` | string | Sim | tamanho mínimo 3; tamanho máximo 200; formato `/^[^@\s]+@[^@\s]+\.[^@\s]+$/` |

<a id="campos-code"></a>

### Campos code

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `email` | string | Sim | tamanho mínimo 3; tamanho máximo 200; formato `/^[^@\s]+@[^@\s]+\.[^@\s]+$/` |
| `codigo` | string | Sim | tamanho mínimo 6; tamanho máximo 6; formato `/^\d{6}$/` |

<a id="campos-reset"></a>

### Campos reset

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `email` | string | Sim | tamanho mínimo 3; tamanho máximo 200; formato `/^[^@\s]+@[^@\s]+\.[^@\s]+$/` |
| `codigo` | string | Sim | tamanho mínimo 6; tamanho máximo 6; formato `/^\d{6}$/` |
| `nova_senha` | string | Sim | tamanho mínimo 8 |

<a id="campos-organization"></a>

### Campos organization

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `nome` | string ou null | Não | tamanho mínimo 1 |
| `cnpj` | string ou null | Não | tamanho mínimo 0 |
| `email_institucional` | string ou null | Não | tamanho mínimo 3; tamanho máximo 200; formato `/^[^@\s]+@[^@\s]+\.[^@\s]+$/` |
| `telefone_institucional` | string ou null | Não | tamanho mínimo 1 |
| `enderecos` | lista ou null | Não | cada item é objeto |
| `enderecos[].cep` | string | Sim | tamanho mínimo 1 |
| `enderecos[].logradouro` | string | Sim | tamanho mínimo 1 |
| `enderecos[].numero` | string | Sim | tamanho mínimo 1 |
| `enderecos[].complemento` | string | Não | tamanho mínimo 0; padrão `""` |
| `enderecos[].bairro` | string | Sim | tamanho mínimo 1 |
| `enderecos[].cidade` | string | Sim | tamanho mínimo 1 |
| `enderecos[].uf` | string | Sim | tamanho mínimo 2; tamanho máximo 2 |
| `enderecos[].id` | string ou null | Não | tamanho mínimo 0 |
| `enderecos[].nome` | string | Não | tamanho mínimo 1; padrão `"Sede"` |

<a id="campos-decision"></a>

### Campos decision

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `approve` | booleano | Sim | tipo indicado |

<a id="campos-role"></a>

### Campos role

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `role` | string | Sim | opções: `admin`, `member` |

<a id="campos-request"></a>

### Campos request

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `solicitacao` | string | Sim | tamanho mínimo 1; tamanho máximo 120 |
| `prioridade` | string | Sim | opções: `Baixa`, `Média`, `Alta` |
| `categoria` | string | Sim | tamanho mínimo 1 |
| `prazo` | string | Não | tamanho mínimo 0; padrão `"A definir"` |
| `material` | string | Não | tamanho mínimo 0; padrão `"A definir"` |
| `descricao` | string | Sim | tamanho mínimo 1; tamanho máximo 4000 |

<a id="campos-start"></a>

### Campos start

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `impressora_id` | string | Sim | tamanho mínimo 0 |
| `origem_material` | string | Sim | opções: `doacao`, `solicitante` |
| `material_id` | string ou null | Não | tamanho mínimo 0 |
| `especificacao` | string ou null | Não | tamanho mínimo 0 |
| `endereco_id` | string ou null | Não | tamanho mínimo 0 |

<a id="campos-finish"></a>

### Campos finish

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `endereco_id` | string ou null | Não | tamanho mínimo 0 |
| `instrucoes` | string | Não | tamanho mínimo 0; tamanho máximo 300; padrão `""` |
| `quantidade_usada` | número ou null | Não | > 0 |

<a id="campos-reject"></a>

### Campos reject

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `motivo` | string | Sim | tamanho mínimo 10; tamanho máximo 1000 |

<a id="campos-history"></a>

### Campos history

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `tipo` | string | Não | opções: `Comentário`, `Anexo`; padrão `"Comentário"` |
| `mensagem` | string | Não | tamanho mínimo 0; padrão `""` |

<a id="campos-material"></a>

### Campos material

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `material` | string | Sim | tamanho mínimo 1; tamanho máximo 60 |
| `tipo` | string | Sim | opções: `Filamento`, `Resina`, `Pó`, `Outro` |
| `cor` | string | Não | tamanho mínimo 0; tamanho máximo 40; padrão `""` |
| `quantidade` | número | Sim | mínimo 0 |
| `unidade` | string | Sim | opções: `kg`, `g`, `L`, `mL`, `un` |
| `estoque_minimo` | número ou null | Não | mínimo 0 |
| `observacoes` | string | Não | tamanho mínimo 0; tamanho máximo 500; padrão `""` |

<a id="campos-printer"></a>

### Campos printer

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `nome` | string | Sim | tamanho mínimo 1; tamanho máximo 80 |
| `modelo` | string | Não | tamanho mínimo 0; tamanho máximo 80; padrão `""` |
| `tecnologia` | string | Sim | opções: `FDM`, `SLA`, `DLP`, `SLS`, `Outra` |
| `largura_mm` | número ou null | Não | mínimo 1; máximo 5000; inteiro |
| `profundidade_mm` | número ou null | Não | mínimo 1; máximo 5000; inteiro |
| `altura_mm` | número ou null | Não | mínimo 1; máximo 5000; inteiro |
| `materiais` | string | Não | tamanho mínimo 0; tamanho máximo 200; padrão `""` |
| `status` | string | Não | opções: `Disponível`, `Em uso`, `Em manutenção`, `Inativa`; padrão `"Disponível"` |
| `observacoes` | string | Não | tamanho mínimo 0; tamanho máximo 500; padrão `""` |

<a id="campos-contact"></a>

### Campos contact

| Campo | Tipo | Obrigatório na entrada completa | Restrições |
|---|---|---|---|
| `primeiroNome` | string | Sim | tamanho mínimo 1; tamanho máximo 80 |
| `segundoNome` | string | Sim | tamanho mínimo 1; tamanho máximo 80 |
| `email` | string | Sim | tamanho mínimo 3; tamanho máximo 200; formato `/^[^@\s]+@[^@\s]+\.[^@\s]+$/` |
| `assunto` | string | Sim | tamanho mínimo 1; tamanho máximo 150 |
| `mensagem` | string | Sim | tamanho mínimo 1; tamanho máximo 5000 |

## Objetos públicos e exemplos

IDs públicos são strings, mesmo quando o documento de origem usa ObjectId. Datas de solicitação continuam texto brasileiro; o modelo de dados identifica os campos BSON Date e as strings ISO.

| Resposta | Campos principais |
|---|---|
| Perfil | user: id, nome, sobrenome, email, telefone, organizacao e foto opcional; memberships com IDs, nomes, papéis e status |
| Organização | id, nome, tipo, status, cnpj, email_institucional, telefone_institucional, enderecos |
| Material | id, material, tipo, cor, quantidade, unidade, estoque_minimo, observacoes, situacao, parceiro, cidade, atualizado_em |
| Impressora | id, nome, modelo, tecnologia, dimensões, materiais, status, observacoes, atualizado_em |
| Solicitação | protocolo, solicitacao, requerente, atribuido, prioridade, status, categoria, abertura, prazo, material, descricao, arquivo3d, ultima_atualizacao, producao, concluida_em, retirada, ajuste |
| Arquivo 3D público | nome, tamanho, formato e url protegida; arquivo_disco não é apresentado nesse objeto |
| Evento | data, tipo, titulo, descricao, autor |
| Parceiro | id, nome, cidade, status, impressoras, impressoras_livres, tecnologias, materiais, emProducao, concluidas, concluidas_com_voce, lista_impressoras, materiais_doacao, enderecos, contato |

Exemplo de login, com dados exclusivamente ilustrativos:

`POST /api/auth/login` com Content-Type application/json:

```json
{
  "email": "conta@example.test",
  "senha": "SenhaDeExemplo123",
  "lembrar": true
}
```

O sucesso devolve `{"message":"Login realizado com sucesso."}` e Set-Cookie. O token não integra o JSON.

Exemplo de criação, autenticado como solicitante:

```json
{
  "solicitacao": "Peça de demonstração",
  "prioridade": "Média",
  "categoria": "Prótese",
  "prazo": "A definir",
  "material": "PLA",
  "descricao": "Demanda fictícia para apresentar o contrato HTTP."
}
```

Os exemplos completos de resposta, obtidos nos cenários com dados fictícios, estão em [exemplos-api.json](./exemplos-api.json). As chaves desse arquivo identificam o método e o caminho parametrizado. São exemplos estáticos, não prova de execução com uma conta real.

## Fluxo de produção e arquivos

`Aberta → Em análise → Em produção → Pronta para retirada → Concluída`. O material fornecido acrescenta Aguardando material antes da produção. Devolução à fila é permitida em análise; reprovação volta à produção para ajuste. Cada transição tem sua própria rota.

Modelos locais admitem STL, OBJ, 3MF, STEP/STP, IGES/IGS até 50 MiB. O visualizador abre STL, OBJ e 3MF; os demais continuam disponíveis para download. O total de leitura HTTP é limitado separadamente a 52 MiB. Arquivos do histórico usam o campo arquivo e não têm uma rota de download própria.

## Relação com as telas

| Área | Scripts principais e operações |
|---|---|
| Cadastro/login | cadastro.js, login.js e api.js: códigos, organizações, cadastro e sessão |
| Perfil/admin | perfil.js, admin.js e navbar-painel.js: conta, vínculos, foto, organização e membros |
| Solicitante | prototipo.js, nova-solicitacao.js e relatorios.js: solicitações, detalhes, avaliação e relatórios locais |
| Fabricante | fabricator.js, materiais.js e impressoras.js: fila, produção e recursos próprios |
| Contato | contato.js: formulário público e resposta de envio |

Filtros e gráficos de relatórios operam sobre os dados retornados pela API. Não há uma rota agregada própria de relatórios nem integração de controle direto das impressoras físicas. O mapa, as fontes, a acessibilidade externa e a consulta ViaCEP pertencem à camada do navegador.

## Limites do contrato

Não há rota PUT, Swagger automático ou GridFS na implementação atual. Indicadores de acesso não substituem a autorização real. A geração de documentos de teste depende dos exemplos estáticos; artefatos ausentes são uma pendência distinta do funcionamento dos endpoints. Os mecanismos e as limitações de segurança estão em [revisao-tecnica.md](./revisao-tecnica.md).
