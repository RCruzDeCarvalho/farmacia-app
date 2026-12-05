# Farmácia de Casa

Medicamentos da família, validades, para quem é cada um e lista de compras partilhada.

- **Dados**: folha "Farmácia de Casa" no Google Drive do Ricardo. Nada de dados pessoais neste repositório.
- **App**: Google Apps Script (pasta `gas/`), publicada pelo workflow "Publicar Farmácia de Casa" a cada push.
- **Página instalável**: GitHub Pages (`index.html`), que mostra a app em ecrã inteiro.
- **Android**: `android/`, uma janela WebView que abre a página. APK em Releases, com o nome e a versão (`FarmaciaDeCasa-vX.Y.apk`).

Na primeira publicação o workflow cria o projecto no Apps Script e grava `gas/.clasp.json`, `gas/deployment-id.txt` e `config.js`.
Depois é preciso correr uma vez a função `configurar` no editor do Apps Script, para dar as autorizações.
