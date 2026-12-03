# Evolução técnica: de Python/FastAPI para Node.js

O LABIELOS passou por uma substituição da implementação do back-end, mantendo o front-end e o contrato HTTP. A evolução atende à restrição acadêmica de implementar o servidor sem frameworks de back-end.

## Implementação anterior

A versão anterior utilizava Python, FastAPI 0.110.0, Uvicorn 0.28.0, Pydantic 2.6.4, Motor 3.4.0/PyMongo, python-dotenv, pydantic-settings e python-multipart. Essa implementação se conectava ao MongoDB Atlas. A [variante SQLite](./variante-sqlite-local.md), descrita em registros de outra etapa, não deve ser confundida com o back-end MongoDB substituído.

## Implementação atual

Utilizamos JavaScript/Node.js puro e o driver oficial mongodb. O servidor HTTP, a tabela de rotas, a leitura dos corpos, os cookies, o tratamento de erros e a validação são implementados com recursos nativos. A organização posterior adotou nomes em português para os módulos internos, sem traduzir as interfaces do Node, do MongoDB ou da API.

| Aspecto | Evolução |
|---|---|
| Servidor | FastAPI/Uvicorn substituídos por node:http e roteamento próprio |
| Validação | Schemas Pydantic substituídos por regras JavaScript em utilitarios/validacao.js |
| Persistência | Motor/PyMongo substituídos pelo driver oficial mongodb |
| Configuração | Leitura nativa dos arquivos .env com parseEnv |
| Upload | Leitura multipart binária própria, preservando a referência dos arquivos locais |
| Sessões | Cookie e coleção preservados; etapa posterior passou a gravar hash SHA-256 nos novos registros |
| Execução | package.json, npm start e inicializador Windows com Node |
| Testes | node:test com banco simulado e opção separada de Atlas descartável |

## Compatibilidade

Preservamos as 53 combinações de método e caminho, os nomes dos campos e das coleções e os formatos públicos utilizados pelo front-end. Os tipos BSON de IDs, datas de expiração e fotos foram mantidos. A implementação continua utilizando PBKDF2-HMAC-SHA256 para senhas, compatível com os hashes anteriores.

O ciclo de solicitações mantém fila global, aceite exclusivo, produção com as duas origens de material, retirada, aprovação e ajuste. A conclusão agrupa estoque, solicitação e impressora em transação MongoDB. Os modelos continuam em disco; a migração de linguagem não incorporou GridFS.

A porta passou a ser fixa e configurável; o servidor não procura outra porta silenciosamente. O serviço de troca de e-mail utiliza o transporte configurado e mantém a alternativa de demonstração no console. O acesso estático é restrito aos arquivos públicos previstos, em vez de disponibilizar a árvore inteira do projeto.

## Registros de validação

O registro da migração contém 8 testes locais e 4 testes HTTP/contrato em bancos Atlas separados. Uma etapa posterior, dedicada à proteção de sessões, documenta 10 testes locais e 6 testes Atlas. Esses números se referem às execuções registradas, não substituem a execução atual da suíte nem a conferência dos artefatos do Postman.

Foram registradas verificações de conexão, inicialização, contratos HTTP e conservação dos arquivos públicos. Os testes de e-mail usaram simulação; a navegação visual e a importação pelo aplicativo Postman não são demonstradas por essas verificações. O estado e as limitações atuais estão em [revisao-tecnica.md](./revisao-tecnica.md).

## Histórico e rastreabilidade

Os fontes anteriores foram arquivados antes da remoção, com caminhos relativos e verificação SHA-256. Os registros dessa etapa não incluem uma recuperação confirmada por Git. Os backups e manifestos permanecem no diretório interno `.migration-backups/`, separados da documentação arquitetural.

`rotas-python-referencia.json` conserva os métodos e caminhos extraídos da implementação anterior para comparação. `nomes-backend.json` registra o mapeamento posterior de caminhos. Os inventários e resultados JSON de migração são registros históricos; nomes antigos nesses arquivos não indicam imports ativos.

O uso documentado de ferramentas de apoio na integração inicial está registrado em [design-system.md](./design-system.md#histórico-de-integração-e-colaboração). Esses registros não estabelecem contribuição individual além das informações efetivamente documentadas.
