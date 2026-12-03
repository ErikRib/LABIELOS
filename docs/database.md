# Banco de dados — implementação atual do LABIELOS

Este documento descreve os campos gravados pela implementação Node.js em `backend/`. Adotamos o MongoDB Atlas e mantemos `labielos_db` como banco padrão. A estrutura apresentada corresponde aos documentos atuais; propostas de evolução são identificadas separadamente.

Usamos **MongoDB com o driver oficial para Node.js (`mongodb`)**, sem Mongoose. `backend/banco.js` usa MongoClient; `backend/utilitarios/validacao.js` aplica as regras de entrada. A aplicação não instala validadores JSON Schema no Atlas. Índices de unicidade e TTL controlam, respectivamente, duplicidade e expiração; não substituem a validação dos campos de entrada.

## Tipos e convenções reais

- `_id` e referências de usuários/organizações/recursos são normalmente BSON ObjectId. Há exceções intencionais: sessões, contadores e códigos usam identificadores string.
- Expiração de sessões/códigos, cadastro de usuários/organizações e datas dos vínculos usam BSON Date (instante UTC).
- **As datas de solicitações e eventos são strings brasileiras**, não BSON Date: `abertura` é `dd/mm/aaaa`; `ultima_atualizacao`, `concluida_em`, `historico.data`, datas de retirada/ajuste/recebimento usam `dd/mm/aaaa hh:mm` quando preenchidas. `prazo` é texto ou `A definir`.
- Materiais e impressoras usam `atualizado_em` como string ISO gerada por `new Date().toISOString()`; não é BSON Date.
- Campos em português e inglês coexistem por compatibilidade com os dados e a API, incluindo `user_id`, `org_id` e `job_title`. A nomenclatura interna em português não modifica essas chaves persistidas.

## Coleções usadas pelo Node

| Coleção | Uso |
|---|---|
| `usuarios` | Conta, hash da senha, dados de perfil e troca de e-mail pendente |
| `organizacoes` | Solicitantes e fabricantes, dados institucionais e endereços |
| `memberships` | Vínculo entre usuário/organização, papel, cargo, aprovação e status |
| `sessoes` | Autenticação por cookie opaco |
| `solicitacoes` | Pedido, produção, retirada, ajuste, arquivo referenciado e histórico |
| `materiais` | Estoque de doação pertencente ao fabricante |
| `impressoras` | Equipamentos cadastrados pelo fabricante |
| `contadores` | Sequência do protocolo público das solicitações |
| `codigos_recuperacao` | Código temporário para recuperar senha |
| `codigos_verificacao_cadastro` | Confirmação do e-mail antes do cadastro |
| `fotos_perfil` | Foto do usuário como BSON binário |
| `fornecedores` | Referência declarada em banco.js, sem rota CRUD própria no código atual |

A lista identifica as coleções referenciadas pelo código. O Atlas pode conter outras coleções, inclusive buckets de arquivos de implementações anteriores, cuja origem e utilização exigem análise própria.

## `usuarios`

| Campo | Tipo e função |
|---|---|
| `_id` | ObjectId |
| `nome`, `sobrenome`, `email`, `telefone` | Strings; login usa e-mail em minúsculas |
| `senha_hash` | `pbkdf2$salt$hash`: PBKDF2-HMAC-SHA256, salt aleatório de 16 bytes, 200.000 iterações e resultado de 32 bytes |
| `criado_em` | BSON Date |
| `foto_arquivo` | Nome/referência de compatibilidade ou null; não contém a imagem |
| `foto_atualizada_em` | BSON Date, quando há upload; usada para atualizar o cache da foto |
| `pendente_novo_email`, `pendente_codigo_email` | Strings temporárias da troca de e-mail, quando pendente |
| `pendente_codigo_expira` | BSON Date; troca de e-mail usa 15 minutos |

O campo real é `senha_hash`, não `password_hash`. O código **não usa Argon2 nem bcrypt**. A verificação de senhas é compatível com os hashes existentes nesse formato.

## `organizacoes` e `memberships`

Organização: `_id`, `nome`, `tipo` (`organizacao`/`fabricante`), `status`, `cnpj`, `email_institucional`, `telefone_institucional`, `enderecos` e `criado_em`. CNPJ é normalizado para 14 dígitos; o back-end confere comprimento e unicidade, sem calcular dígitos verificadores; esse cálculo está presente no front-end.

Endereços de fabricante têm `id` string UUID, `nome`, `cep`, `logradouro`, `numero`, `complemento`, `bairro`, `cidade`, `uf`. O primeiro cadastro é `Sede`; complementos podem ser vazios. A edição impede nomes repetidos. Solicitantes são cadastradas com `enderecos: []`.

Vínculo: `_id`, `user_id` e `org_id` ObjectId, `role` (`admin`/`member`), `status` (`pending`/`active`/`rejected`/`removed`), `justification`, `job_title`, `created_at`, e, conforme o fluxo, `joined_at`, `approved_by` e `approved_at`. Essas datas são BSON Date; `approved_by` é ObjectId ou null.

Remover um membro marca o vínculo como `removed`. **Remover uma organização é exclusão definitiva**, após impedir demandas pendentes: apaga organização, vínculos, impressoras e materiais próprios; preserva solicitações concluídas e os textos históricos. O vínculo de membro usa remoção lógica; a exclusão de organização tem comportamento distinto e definitivo.

## `sessoes`

| Campo | Tipo e função |
|---|---|
| `_id` | Novas sessões: string `sha256:<64 caracteres hexadecimais>`, derivada do token aleatório |
| `user_id` | ObjectId do usuário |
| `criado_em`, `expira_em` | BSON Date; validade mantida em 30 dias |

O cookie HttpOnly `labielos_session` recebe o token bruto de 32 bytes aleatórios em base64url. **Novos documentos guardam apenas o hash SHA-256**, não o segredo reutilizável do cookie. O hash persistido não é aceito como cookie.

Compatibilidade: sessões criadas pela implementação anterior à proteção por hash podem ter o token bruto em `_id`. Elas continuam sendo verificadas por leitura, sem migração automática, e podem ser encerradas normalmente. Portanto, a proteção nova não apaga retroativamente o segredo dos registros antigos: a eliminação desse risco depende da expiração, da revogação pelos fluxos existentes ou de uma ação administrativa específica.

Não existe JWT nem coleção `sessions` usada por este código. Logout remove a sessão atual; troca de senha/e-mail, recuperação e regras de remoção de vínculo/organização revogam sessões conforme a implementação.

## Códigos e fotos

`codigos_recuperacao` e `codigos_verificacao_cadastro` usam `_id` igual ao e-mail em minúsculas, `codigo` string de seis dígitos, `expira_em` BSON Date e `verificado` booleano. A validade é de 10 minutos. Os códigos ainda são guardados em texto; **não há code_hash, HMAC ou contador de tentativas implementado**. O modo demonstração pode devolver códigos quando o e-mail não é enviado; `DEMO_CODES=false` desativa sua exposição na resposta. A exposição demonstrativa e a ausência de limitação de tentativas restringem a adequação desse mecanismo a ambientes de produção.

`fotos_perfil` usa `_id` igual ao ObjectId do usuário, `conteudo` BSON binário e `mime`. Aceita PNG, JPEG ou WebP até `2 * 1024 * 1024` bytes (2 MiB). Há leitura alternativa para fotos antigas em `backend/uploads/fotos/`.

## `solicitacoes`

| Campo | Tipo/função real |
|---|---|
| `_id` | ObjectId |
| `protocolo` | String `#0001`, obtida de `contadores` |
| `solicitacao`, `prioridade`, `categoria`, `material`, `descricao` | Strings de entrada; prioridade limitada a Baixa/Média/Alta |
| `requerente_org_id`, `requerente_nome` | ObjectId da solicitante e nome histórico |
| `atribuido_org_id`, `atribuido_nome` | ObjectId/nome do fabricante ou null |
| `status` | Aberta, Em análise, Aguardando material, Em produção, Pronta para retirada ou Concluída |
| `abertura`, `prazo`, `ultima_atualizacao` | Strings, conforme as convenções no início deste documento |
| `concluida_em` | String brasileira com hora ou null |
| `arquivo3d` | Metadados do arquivo em disco ou null, descritos abaixo |
| `producao`, `retirada`, `ajuste` | Objetos ou null |
| `historico` | Lista embutida de eventos |

`producao.impressora` tem `id` string, `nome`, `modelo`, `tecnologia`. Na doação, `producao.material` tem `origem`, `id` string, `nome`, `tipo`, `quantidade_usada`. No material fornecido, tem `origem`, `nome`, `especificacao`, `entrega: {local, endereco}` e `recebido_em`. Os IDs dessas cópias resumidas são strings, embora as referências principais dos documentos utilizem ObjectId.

`retirada` contém `local`, `endereco`, `instrucoes`, `parceiro`, `telefone`, `data`. `ajuste` conserva `motivo`, `data` e autoria interna. Eventos usam `data`, `tipo`, `titulo`, `descricao`, `autor`, `autor_user_id`, `autor_org_id`. Nomes atuais são resolvidos pelos IDs, com texto histórico como alternativa quando o registro foi removido. O retorno público não expõe todos os campos internos.

Anexos de histórico são gravados em `backend/uploads/arquivos3d/` com nome aleatório. Na versão atual, o evento recebe `anexo: {nome, formato, tamanho, arquivo_disco, content_type}`, e o download ocorre por `GET /api/solicitacoes/:protocolo/historico/:indice/anexo`. Anexos gravados antes dessa versão não têm referência no evento e continuam apenas mencionados na descrição.

## Materiais, impressoras e contador

- `materiais`: `_id`, `org_id` ObjectId, `org_nome`, `org_cidade`, `material`, `tipo`, `cor`, `quantidade`, `unidade`, `estoque_minimo`, `observacoes`, `situacao`, `atualizado_em`. A situação é calculada **e persistida**, não apenas derivada na resposta. A conclusão de produção pode atualizar quantidade/situação sem renovar `atualizado_em`; portanto, esse campo não constitui auditoria completa das baixas de estoque.
- `impressoras`: `_id`, `org_id` ObjectId, `nome`, `modelo`, `tecnologia`, dimensões `largura_mm`/`profundidade_mm`/`altura_mm`, `materiais`, `status`, `observacoes`, `atualizado_em`. Esse cadastro não implementa os campos automáticos `updated_by`/`created_at`.
- `contadores`: `_id: "solicitacoes"`, `seq` numérico. `findOneAndUpdate` com `$inc` obtém o próximo protocolo.

## Armazenamento local dos modelos 3D

O limite é **`50 * 1024 * 1024` bytes (50 MiB)**, apresentado na interface como 50 MB, equivalente a 52.428.800 bytes. Extensões: STL, OBJ, 3MF, STEP/STP, IGES/IGS.

O arquivo vai para `backend/uploads/arquivos3d/`, com nome aleatório. No documento:

```json
{
  "nome": "peca-exemplo.stl",
  "formato": "STL",
  "tamanho": "1.2 MB",
  "arquivo_disco": "identificador-aleatorio.stl",
  "content_type": "application/octet-stream"
}
```

`arquivo_disco` é uma referência local, não `file_id` de GridFS. A API verifica autenticação/visibilidade e lê os bytes do disco no download. O limite BSON de 16 MiB não é o limite desse arquivo: **os bytes do modelo não são inseridos no documento da solicitação**. O documento e seu histórico continuam sujeitos ao limite BSON.

Se o servidor for transferido, é necessário copiar/montar também a pasta de uploads e manter backup consistente com o banco. Copiar o projeto completo com os uploads pode transferi-los; o que não existe é sincronização automática desses bytes pelo Atlas. GridFS ou armazenamento de objetos são alternativas futuras, não funcionalidades atuais.

O driver suporta GridFS, mas o Node deste projeto não instancia GridFSBucket nem acessa `arquivos.files`/`arquivos.chunks`. A eventual existência dessas coleções no Atlas não comprova que o sistema atual as usa nem que seja seguro apagá-las. A origem e os consumidores precisam ser verificados antes de qualquer limpeza.

Referência: a [documentação oficial do GridFS](https://www.mongodb.com/docs/manual/core/gridfs/) explica o limite BSON de 16 MiB e a separação entre metadados e chunks.

## Índices realmente previstos pelo script

`backend/scripts/criar-indices.js` define os seguintes índices:

- `usuarios.email`: único.
- `organizacoes.cnpj`: único, parcial para `status: "active"`.
- `memberships.user_id` e `memberships.org_id`: separados; **o script não declara índice composto único**.
- `solicitacoes.protocolo`: único; índices separados em `requerente_org_id` e `atribuido_org_id`.
- `materiais.org_id` e `impressoras.org_id`.
- `sessoes.expira_em`, `codigos_recuperacao.expira_em`, `codigos_verificacao_cadastro.expira_em`: TTL com `expireAfterSeconds: 0`.

A inicialização não altera índices. A execução do script é uma operação administrativa que pode modificar o banco configurado e exige avaliação prévia dos índices e dados existentes.

## Limitações e evolução do modelo

Ordenar `dd/mm/aaaa` como texto não produz ordem cronológica. O MongoDB permite converter datas em uma agregação, mas isso não equivale a armazenar BSON Date e consultar intervalos/índices cronológicos diretamente. A listagem/fila atual ordena por `_id` decrescente: aproxima a criação, não a última atualização. Datas devem ser padronizadas em uma migração planejada, com preservação do formato público e verificação de dados antigos.

A nomenclatura em dois idiomas constitui uma limitação de manutenção. O protocolo e o histórico dependem dos campos existentes; uma eventual padronização requer migração planejada, preservando referências e o contrato público.
