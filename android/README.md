# App Android do EURONAV

App Android (APK) que abre o EURONAV Produção publicado no GitHub Pages, em tela cheia,
como um aplicativo. O conteúdo vem do site: toda atualização do site já aparece no app,
sem instalar de novo.

## Instalar no celular
1. No Android, abra o link `releases/latest/download/EURONAV.apk` deste repositório.
2. Toque no arquivo baixado e permita "instalar apps desconhecidos" para o navegador.
3. Abra o app EURONAV e, na tela Acesso restrito, informe a chave da nuvem (usuário,
   repositório de dados e token), como nos outros aparelhos.

## O que o app faz além de abrir o site
- PDF/XLSX gerados vão para **Downloads › EURONAV**, com opção de abrir ou compartilhar.
- Planos de laminação (PDF) abrem no leitor de PDF do aparelho.
- "+ Foto / arquivo" do RDO oferece a câmera e a galeria.
- Botão voltar: fecha a janela aberta, volta ao início do app e, no início, sai.
- Links externos abrem no navegador do aparelho.

## Como é gerado
- `.github/workflows/android-compilar.yml` compila (endereço do site vem do próprio
  repositório) e testa num emulador Android 14. O APK sem assinatura e o resultado do
  teste ficam na versão interna `android-compilacao`.
- O APK é assinado fora do GitHub (a chave não fica no repositório) e salvo em
  `android/dist/`; o `android-publicar.yml` publica como versão Latest.
- Para atualizar sem desinstalar, a nova versão precisa da mesma chave de assinatura.
