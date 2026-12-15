# App EURONAV Produção (rascunho)

App web (PWA) com 6 módulos: RDO´s, Cronograma (agenda pessoal), Quadro de horário, Estoque/Almoxarifado, Engenharia e Controle.

## Formas de abrir
- **Site (GitHub Pages):** abre em qualquer computador e no celular. Os dados sincronizam pela nuvem (veja abaixo).
- **No computador da empresa:** dois cliques em **INICIAR APP.bat** (abre http://localhost:8090/). Só assim o PDF do RDO sai idêntico ao modelo (o Excel do computador faz a conversão) e os planos de laminação abrem direto da pasta `4 -PLANO DE LAMINAÇÃO`.

## Usar em vários computadores (nuvem)
Os dados ficam no arquivo `db.json` de um repositório **privado** do GitHub (ex.: `euronav-dados`).
1. Crie o repositório privado no GitHub.
2. Gere um *fine-grained token* só para esse repositório, com permissão **Contents: Read and write**.
3. No app, tela inicial › **Usar em vários computadores**: informe usuário, repositório e token. Faça isso uma vez em cada aparelho.

Quando você volta para a aba do app, ele busca o que foi lançado no outro computador. Evite editar nos dois ao mesmo tempo: vale a última gravação.

## Limites do rascunho
- No site, o PDF sai na versão simplificada (o idêntico precisa do Excel do computador da empresa).
- No site, os planos de laminação abrem pelo link de nuvem cadastrado em "Editar legenda" (OneDrive/Drive).
- A análise de estoque com IA ainda monta o pedido para copiar; não chama a API.
