# App EURONAV Produção

App web (PWA) com 6 módulos: RDO´s, Cronograma (agenda pessoal), Quadro de horário, Estoque/Almoxarifado, Engenharia e Controle.

## Formas de abrir
- **Site (GitHub Pages):** abre em qualquer computador e no celular.
- **No computador da empresa:** dois cliques em **INICIAR APP.bat** (abre http://localhost:8090/). Só assim o PDF do RDO sai idêntico ao modelo (o Excel do computador faz a conversão) e os planos de laminação abrem direto da pasta `4 -PLANO DE LAMINAÇÃO`.

## Acesso
- **Acesso completo:** no computador da empresa (servidor local) ou no aparelho em que a chave da nuvem foi informada (tela de acesso › "Sou o responsável pelo app").
- **Quem recebe o link** `.../#mapa` vê apenas o mapeamento de macro-processos publicado, somente leitura. Todo o resto aparece como "Acesso restrito".
- Para atualizar o link: aba Controle › Mapeamento › **Compartilhar link** › Publicar / atualizar. Grava só a tabela do mapeamento (`mapeamento.json`) no repositório do site; nenhum outro dado sai do repositório privado.

## Dados entre computadores (nuvem)
Os dados ficam no arquivo `db.json` de um repositório **privado** do GitHub (ex.: `euronav-dados`).
1. Gere um *fine-grained token* com permissão **Contents: Read and write** no repositório de dados (e no repositório do site, para publicar o link do mapeamento).
2. No app, informe usuário, repositório e token. Faça isso uma vez em cada aparelho. O token fica só nesse aparelho.

Quando você volta para a aba do app, ele busca o que foi lançado no outro computador. Evite editar nos dois ao mesmo tempo: vale a última gravação.

## Limites
- No site, o PDF sai na versão simplificada (o idêntico precisa do Excel do computador da empresa).
- Os planos de laminação abrem no site depois de enviados para a nuvem (Engenharia › Enviar PDFs para a nuvem).
- A análise de estoque com IA ainda monta o pedido para copiar; não chama a API.
