# Postman — testes da API do LABIELOS

## Finalidade e formatos

Postman é um cliente HTTP utilizado para enviar requisições ao servidor e inspecionar status, cabeçalhos, cookies e dados. A coleção contém **59 requisições**, correspondentes às **53 rotas** e a variantes de perfil ou envio de arquivo.

A representação atualmente disponível nesta pasta utiliza arquivos nativos `*.request.yaml`, um arquivo `*.environment.yaml` e metadados de workspace. Essa estrutura conserva as requisições organizadas nas pastas da coleção. Os arquivos de ambiente podem conter valores locais e devem ser tratados como configuração sensível, sem publicação de senhas, códigos ou sessões.

O gerador `npm run postman:generate` produz as exportações tradicionais `LABIELOS.postman_collection.json` e `LABIELOS.postman_environment.json`. Esses JSON não estão presentes na distribuição atual em YAML. O teste automatizado de correspondência de contrato ainda depende deles e falha com ENOENT enquanto estiverem ausentes. A geração é uma operação separada que grava artefatos locais; não é necessária para usar requisições já abertas no Postman. Os ambientes gerados devem ser configurados antes dos testes.

## Preparação

1. Inicializar o LABIELOS por `INICIAR.bat` ou por `npm start` após a instalação das dependências.
2. Abrir no Postman o workspace local que contém a coleção e selecionar o ambiente LABIELOS local.
3. Conferir `base_url` com a origem do servidor, normalmente `http://127.0.0.1:8000`; os caminhos das requisições acrescentam `/api`.
4. Configurar as contas e variáveis necessárias para o cenário.
5. Enviar primeiro Verificar servidor, seguido do login do perfil utilizado.

Em outra instalação, os JSON produzidos pelo gerador podem ser importados pelo comando Import do Postman, seguido da seleção do ambiente. O formato de importação deve corresponder ao artefato disponível; um arquivo YAML de requisição não é uma exportação JSON da coleção.

Requisições POST, PATCH e DELETE podem modificar o banco configurado. Um workspace ou ambiente Postman não isola o banco por si só. Cenários de escrita requerem dados e infraestrutura de teste previamente autorizados; não se deve executar a coleção inteira no banco normal.

## Autenticação por sessões

O login retorna o cookie `labielos_session` no cabeçalho Set-Cookie. A API não utiliza Bearer ou JWT. Scripts da coleção capturam o token em variáveis de ambiente, e requisições protegidas podem enviar `Cookie: labielos_session={{session}}`.

A pasta **Sessões por perfil** utiliza `email_organizacao`, `senha_organizacao`, `email_fabricante` e `senha_fabricante`. Os logins mantêm `session_organizacao` e `session_fabricante`; `session` representa o último login ou o perfil escolhido para rotas genéricas.

O gerenciador de cookies do Postman também pode manter a sessão. Quando há mais de um perfil, é necessário conferir qual cookie foi enviado. O uso do cookie jar e de um Cookie manual com valores diferentes pode causar resultados de permissão inesperados.

Uma resposta 401 com e-mail ou senha inválidos indica recusa das credenciais. Uma resposta 200 com mensagem de login confirma aquele cenário. Os testes de sucesso não devem ser alterados para aceitar indiscriminadamente um erro de autenticação.

## Variáveis de recursos

| Variável | Origem e uso |
|---|---|
| `org_id` | Organização administrada, identificada nos vínculos de GET /api/me. |
| `membership_id` | Vínculo próprio, utilizado para editar cargo. |
| `alvo_membership_id` | Pedido ou membro consultado nas rotas administrativas. |
| `material_id`, `impressora_id` | Identificadores retornados pelos cadastros ou consultas. |
| `endereco_id` | Endereço de fabricante retornado por /api/organizacao/enderecos. |
| `protocolo_url` | Protocolo codificado para URL; por exemplo, %230001. |
| `codigo_cadastro`, `codigo_recuperacao` | Códigos recebidos por e-mail ou disponíveis no modo de demonstração. |
| `codigo_email` | Código de troca de e-mail, recebido no endereço atual ou registrado no console em demonstração. |

O caractere `#` precisa ser codificado como `%23` em protocolos de caminho. Sem codificação, inicia um fragmento de URL e não chega ao servidor.

## Cenários de integração

### Cadastro e vínculos

A sequência é confirmação de e-mail por `/auth/email/verify/start` e `/confirm`, seguida de `/auth/register`. Organização nova exige seus dados; fabricante exige endereço. Para ingresso, os campos incluem `vinculo=existente`, `organizacao_id` e justificativa. Um administrador aprova o vínculo antes de ele conceder acesso.

### Produção

1. Autenticar os perfis solicitante e fabricante.
2. Consultar os recursos e endereços necessários.
3. Criar solicitação com JSON ou multipart, incluindo `arquivo3d` quando aplicável.
4. Consultar a fila e aceitar a solicitação. A devolução à fila exige Em análise.
5. Iniciar com material doado ou material do solicitante. Neste último caso, confirmar o recebimento para iniciar efetivamente a produção.
6. Concluir a produção com local de retirada. Na doação, informar quantidade positiva e compatível com o estoque; com material fornecido, a quantidade de baixa não é necessária.
7. Aprovar a peça ou devolver para ajuste com motivo de pelo menos dez caracteres. Após ajuste, concluir novamente e aprovar.
8. Consultar detalhes, histórico e download autorizado.

Cada ação depende do estado anterior; variantes alternativas da coleção não devem ser executadas como uma única sequência automática.

### Perfil e administração

Foto utiliza multipart com campo `photo`. Alterar senha ou confirmar troca de e-mail revoga sessões e exige novo login. Administração requer vínculo administrativo ativo e impede ações sobre o próprio vínculo nas operações correspondentes. Exclusões de conta e organização possuem condições específicas e afetam dados.

## Exemplos e asserções

Os exemplos de respostas foram registrados com dados fictícios. Não representam documentos atuais do banco. Os scripts verificam status, formato e campos conforme a requisição. A documentação detalhada dos payloads e códigos está em [integracao-backend.md](../docs/integracao-backend.md).

Para multipart, o arquivo deve ser selecionado localmente. O Postman gera o Content-Type com boundary; um cabeçalho manual incompleto pode impedir a leitura do corpo.

`npm test` executa os testes locais com banco simulado, sem exigir o aplicativo Postman. O teste de contrato possui a pendência dos JSON ausentes. A opção `test:atlas` cria e remove bancos temporários; não é uma etapa automática de uma revisão documental. Uma verificação estrutural dos artefatos ou um teste HTTP não comprova execução interativa no aplicativo nem entrega real de e-mails.
