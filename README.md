# App EURONAV Produção

App web (PWA) com 6 módulos: RDO´s, Cronograma (agenda pessoal), Quadro de horário, Estoque/Almoxarifado, Engenharia e Controle.

## Formas de abrir
- **Site (GitHub Pages):** abre em qualquer computador e no celular.
- **No computador da empresa:** dois cliques em **INICIAR APP.bat** (abre http://localhost:8090/). Só assim o PDF do RDO sai idêntico ao modelo (o Excel do computador faz a conversão) e os planos de laminação abrem direto da pasta `4 -PLANO DE LAMINAÇÃO`.

## Acesso
- O app é só do responsável. Acesso completo: no computador da empresa (servidor local) ou no aparelho em que a chave da nuvem foi informada (tela Acesso restrito › "Sou o responsável pelo app").
- Qualquer outra pessoa que abrir o site vê apenas "Acesso restrito".

## Dados entre computadores (nuvem)
Os dados ficam no arquivo `db.json` de um repositório **privado** do GitHub (ex.: `euronav-dados`).
1. Gere um *fine-grained token* com permissão **Contents: Read and write** somente no repositório de dados.
2. No app, informe usuário, repositório e token. Faça isso uma vez em cada aparelho. O token fica só nesse aparelho.

Quando você volta para a aba do app, ele busca o que foi lançado no outro computador. Evite editar nos dois ao mesmo tempo: vale a última gravação.

Proteção: uma cópia sem dados (aparelho novo, site recém-aberto) nunca substitui uma com RDOs, colaboradores ou quadro de horário. Um aparelho sem dados, ao informar a chave, sempre recebe os dados da nuvem.

## Limites
- No site, o PDF sai na versão simplificada (o idêntico precisa do Excel do computador da empresa).
- Os planos de laminação abrem no site depois de enviados para a nuvem (Engenharia › Enviar PDFs para a nuvem).
- A análise de estoque com IA ainda monta o pedido para copiar; não chama a API.
