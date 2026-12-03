# Registro histórico: demonstração com Python e SQLite

Este documento contextualiza uma variante anterior de demonstração. A versão atual do LABIELOS utiliza Node.js puro e MongoDB Atlas; sua instalação está no [README](../README.md). O conteúdo histórico não descreve a distribuição atual.

## Características registradas

A documentação anterior descrevia FastAPI, SQLite local, distribuição Python portátil e quatro perfis de demonstração. O objetivo era apresentar os fluxos sem depender de um serviço de banco na nuvem. Os recursos externos do navegador, como fontes, acessibilidade, ViaCEP e visualizador 3D, continuavam dependendo de rede.

O registro citava sessão de oito horas, token resumido no SQLite, contas fictícias e arquivos de empacotamento Python. Esses detalhes pertencem à variante descrita, não ao login atual em MongoDB. A versão Node usa sessão de 30 dias e as configurações documentadas em [database.md](./database.md).

## Verificações descritas no registro anterior

O documento original registrou dez testes de integração e uma extração do pacote em outro diretório, com login, criação de solicitação e persistência após reiniciar. Também indicou ausência de validação visual completa e de teste em uma segunda máquina física. Esses registros são históricos; não constituem execução dos mesmos testes na aplicação Node atual.

## Preservação do histórico

Os arquivos originais e os registros de empacotamento permanecem nos backups de desenvolvimento. Os caminhos Python, o banco SQLite e as contas de demonstração não integram os requisitos de execução atuais. A relação entre as variantes é descrita em [variante-sqlite-local.md](./variante-sqlite-local.md).
