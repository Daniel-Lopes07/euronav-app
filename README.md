# App EURONAV Produção

App web (PWA) com 6 módulos: RDO´s, Cronograma (agenda pessoal), Quadro de horário, Estoque/Almoxarifado, Engenharia e Controle.

## Formas de abrir
- **Site (GitHub Pages):** abre em qualquer computador e no celular.
- **No computador da empresa:** dois cliques em **INICIAR APP.bat** (abre http://localhost:8090/). Só assim o PDF do RDO sai idêntico ao modelo (o Excel do computador faz a conversão) e os planos de laminação abrem direto da pasta `4 -PLANO DE LAMINAÇÃO`.

## Acesso
- Acesso completo: no computador da empresa (servidor local) ou no aparelho em que foi colada uma chave que pode editar.
- Somente visualização: no aparelho em que foi colada uma chave só de leitura. Todas as abas abrem, e nada é salvo.
- Na tela Acesso restrito › "Tenho a chave de acesso", a pessoa só cola a chave: o usuário e o repositório de dados já vêm do endereço do site, e o perfil sai da própria chave. Não precisa de conta no GitHub.
- Sem chave, o site mostra apenas "Acesso restrito".

## Dados entre computadores (nuvem)
Os dados ficam no arquivo `db.json` de um repositório **privado** do GitHub (ex.: `euronav-dados`).
1. O responsável gera um *fine-grained token* (a chave) somente no repositório de dados: **Contents: Read and write** para quem edita, **Contents: Read-only** para quem só vê. Uma chave por pessoa; para tirar o acesso, apague a chave dela.
2. No app, cole a chave uma vez em cada aparelho. Ela fica só nesse aparelho.

Quando você volta para a aba do app, ele busca o que foi lançado no outro computador. Evite editar nos dois ao mesmo tempo: vale a última gravação.

Proteção: uma cópia sem dados (aparelho novo, site recém-aberto) nunca substitui uma com RDOs, colaboradores ou quadro de horário. Um aparelho sem dados, ao informar a chave, sempre recebe os dados da nuvem.

## Limites
- No site, o PDF sai na versão simplificada (o idêntico precisa do Excel do computador da empresa).
- Os planos de laminação abrem no site depois de enviados para a nuvem (Engenharia › Enviar PDFs para a nuvem).
- A análise de estoque com IA ainda monta o pedido para copiar; não chama a API.
