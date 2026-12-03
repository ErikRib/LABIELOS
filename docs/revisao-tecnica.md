# Segurança, consistência e limitações técnicas

Este documento reúne os mecanismos de proteção implementados no LABIELOS, as decisões de persistência e o alcance das verificações registradas. A arquitetura atual utiliza Node.js puro e o driver oficial MongoDB; o contrato HTTP está em [integracao-backend.md](./integracao-backend.md).

## Autenticação e autorização

Implementamos autenticação com um token opaco no cookie `labielos_session`. O navegador recebe o token bruto, gerado com 32 bytes aleatórios. Novos documentos de sessão armazenam seu hash SHA-256 no identificador, associado ao usuário e às datas de criação e expiração. O identificador persistido não é aceito como cookie.

Sessões antigas podem conservar o token bruto no banco. A consulta tenta o hash e admite o formato legado para manter o acesso até expiração ou revogação. Essa compatibilidade não elimina retroativamente o segredo dos documentos antigos. Não há migração automática nem revogação em massa no startup. A validade de 30 dias e o comportamento de lembrar a sessão são mantidos.

HttpOnly impede a leitura do cookie pelo JavaScript da página. SameSite=Lax limita o envio entre sites e Secure depende de HTTPS quando habilitado. Essas opções não substituem a autorização por vínculo, organização ativa, tipo solicitante/fabricante e papel admin/member. Alterações de senha e confirmação de troca de e-mail revogam as sessões do usuário.

## Proteção de senhas e códigos

Senhas são persistidas em `senha_hash`, no formato PBKDF2-HMAC-SHA256 com salt aleatório de 16 bytes e 200.000 iterações. O cálculo assíncrono e a comparação de tempo constante estão em `servicos/autenticacao.js`. SHA-256 é usado para tokens aleatórios de alta entropia; não substitui PBKDF2 nas senhas humanas.

Os códigos de cadastro e recuperação têm seis dígitos, validade de 10 minutos e registro de confirmação. A troca de e-mail usa 15 minutos. Os códigos ainda são guardados em texto. Não há contador de tentativas ou HMAC de código implementado. O modo de demonstração pode devolver códigos de cadastro/recuperação se o envio falhar; `DEMO_CODES=false` desativa essa exposição. Esses mecanismos não constituem uma proteção completa contra abuso.

## Validação e acesso aos documentos

As regras de entrada são implementadas em JavaScript, sem Mongoose e sem instalação automática de validadores JSON Schema no Atlas. O validador seleciona os campos previstos e recusa tipos incompatíveis. A conversão de ID exige formato hexadecimal de 24 caracteres antes de criar ObjectId.

O acesso aos recursos é restringido pelos filtros de organização e pelos serviços de autorização. Um usuário autenticado não recebe permissão administrativa apenas por conhecer um ID. Solicitações não visíveis são apresentadas como não encontradas. O controle de acesso também é aplicado ao download dos modelos.

O cadastro verifica comprimento e unicidade do CNPJ no back-end; os dígitos verificadores são conferidos pelo front-end. Portanto, essa verificação do navegador não deve ser apresentada como uma validação equivalente da API. Erros esperados retornam JSON com detail; falhas inesperadas não expõem o conteúdo das credenciais ou a mensagem completa do driver.

## Consistência de produção

O aceite utiliza atualização atômica com o estado esperado no filtro, evitando que dois fabricantes assumam a mesma solicitação. As demais transições conferem dono, perfil e estado antes de atualizar a demanda.

A conclusão reúne baixa de estoque, mudança da solicitação e liberação da impressora em uma transação MongoDB. A quantidade consumida precisa ser positiva e compatível com a disponibilidade. O consumo após ajuste é acumulado. A impressora só é liberada quando não há outra demanda em produção que a utiliza.

## Arquivos e infraestrutura

Adotamos armazenamento local para modelos 3D: até 50 MiB em `uploads/arquivos3d/`, com metadados e referência no documento. Os bytes não ficam embutidos na solicitação e não precisam caber em seu limite BSON de 16 MiB; o documento e seu histórico continuam sujeitos a esse limite.

O Atlas não replica automaticamente os arquivos do disco. A operação e o backup precisam manter banco e uploads coerentes. GridFS ou armazenamento de objetos são alternativas de evolução, não recursos em uso pelo Node atual. A existência de `arquivos.files` e `arquivos.chunks` não comprova origem ou consumidor e não autoriza limpeza automática.

Fotos novas são BSON binário em `fotos_perfil`, até 2 MiB, com leitura compatível de arquivos antigos. O histórico aceita anexos locais, mas não oferece uma rota específica para baixá-los. O servidor não publica diretamente backend, configurações ou uploads.

## Datas, nomenclatura e auditoria

Datas de solicitações/eventos são strings brasileiras; expirações e datas de cadastro/vínculos são BSON Date; `atualizado_em` dos recursos é string ISO. Ordenar `dd/mm/aaaa` como texto não é uma ordenação cronológica. A fila usa _id decrescente como aproximação de criação, não de última alteração. A padronização exige migração controlada com manutenção do formato público.

Há campos em dois idiomas por compatibilidade. A mistura é uma limitação de nomenclatura, não justificativa para renomear referências sem migração. Campos de atualização e autoria não formam uma trilha de auditoria completa de todas as mudanças; por exemplo, a baixa de estoque não renova necessariamente o atualizado_em do cadastro de material.

## Validação registrada e alcance

Os registros de desenvolvimento documentam uma execução anterior com 10 testes locais e 6 testes no Atlas em bancos descartáveis, incluindo o tratamento dos tokens novos e legados. Também registram inicialização em porta temporária e bloqueio de acesso ao .env. Esses resultados correspondem à versão e aos artefatos presentes na execução registrada.

Na estrutura atual, os cenários HTTP e de segurança locais são aprovados, mas o teste de contrato encontra a ausência dos exports JSON do Postman: há 9 aprovações e 1 falha por ENOENT. A representação disponível está em YAML. A verificação de contrato exige os JSON produzidos por `postman:generate`; sua ausência é uma pendência de preparação dos artefatos, não evidência de erro na autenticação.

As 53 rotas são exercitadas no cenário HTTP principal. Testes com banco simulado verificam as regras e os formatos cobertos; não demonstram todos os recursos do MongoDB. A execução opcional em Atlas utiliza bancos temporários e permissões distintas. Entrega real de e-mails, uso visual completo do navegador e execução pelo aplicativo Postman não são comprovados pelos transportes simulados.

Uma leitura anterior de metadados registrou 3 entradas de arquivo, 37 chunks e 8.971.245 bytes declarados no bucket antigo. Na mesma leitura, as seis solicitações tinham abertura/ultima_atualizacao textuais, e as 13 coleções listadas não apresentavam validator. São observações de uma amostra em determinado momento, não invariantes do banco nem prova de origem dos arquivos.

## Evoluções possíveis

Podem ser avaliadas a padronização de datas BSON, o armazenamento compartilhado de arquivos, o endurecimento dos códigos e das tentativas de autenticação, uma trilha de auditoria mais abrangente e a compatibilização dos artefatos de teste Postman. A descrição dessas propostas não implica implementação ou alteração automática dos dados existentes.

Referências: [Node.js — criptografia](https://nodejs.org/api/crypto.html), [MongoDB — GridFS e limite BSON](https://www.mongodb.com/docs/manual/core/gridfs/).
