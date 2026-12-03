# Histórico das variantes de persistência

Os registros de desenvolvimento descrevem duas variantes Python: uma integrada ao MongoDB Atlas e outra com SQLite local para demonstração. A documentação anterior associa a variante SQLite à branch denominada feature/backend-gustavo; esse registro não implica que seus arquivos estejam presentes na distribuição atual.

A implementação Python/MongoDB foi a referência funcional para a migração a JavaScript/Node.js puro. A versão atual mantém o banco MongoDB Atlas e os caminhos HTTP utilizados pelo front-end. SQLite não é uma alternativa selecionável pela configuração do servidor atual.

O [registro de apresentação](./apresentacao.md) descreve o propósito histórico da distribuição local. A [evolução técnica](./migracao-node.md) apresenta a substituição do back-end e a preservação do contrato. Para instalar a versão vigente, a referência é o [README principal](../README.md).
