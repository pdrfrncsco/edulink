# Validação em Campo (3G/4G e Android Real) — EduLink Angola

Checklist objetiva para validar o Portal PWA (`/portal` + `sw.js`) e o leitor QR (`/verify` + `QrCameraScannerModal.tsx`) antes da entrega aos alunos dos colégios piloto em Luanda.

## 1. Preparar Túnel HTTPS para Telemóvel Físico

1. Confirmar que a stack local está a correr (`docker compose ps`).
2. Abrir túnel Cloudflare HTTPS apontado ao Caddy:
   ```powershell
   docker compose --profile tunnel up -d tunnel
   docker compose logs tunnel | Select-String "trycloudflare.com"
   ```
3. Usar a URL `https://<subdominio>.trycloudflare.com` no Chrome (Android) e/ou Safari (iOS).

## 2. Teste do Service Worker (`sw.js`) em 3G/4G e Offline

1. Abrir `https://<tunel>/portal` num Android real (ou Chrome DevTools -> `Network` -> **Slow 3G**).
2. Autenticar com um aluno de teste e confirmar que o QR Code do Passaporte Digital aparece.
3. Verificar em DevTools (`Application` -> `Service Workers` / `Cache Storage`):
   - `sw.js` ativo e caches `edulink-pages-v4` / `edulink-static-v4` preenchidas.
4. Ativar **Modo Avião** no Android (ou `Offline` no DevTools), fechar o separador e abrir novamente `https://<tunel>/portal`:
   - Deve carregar o cartão guardado com o banner **"Modo offline ativo"**.
5. Simular **3G bloqueado ("lie-fi")** (`Slow 3G` ou proxy a reter resposta > 5s):
   - O `sw.js` e `usePortalSession.ts` devem fazer fallback para o cartão em cache após **3,5s–5s**, sem bloquear indefinidamente no skeleton.

## 3. Teste do `QrCameraScannerModal.tsx` em Android Real

1. Abrir `https://<tunel>/verify` (ou `/parceiro`) no Chrome Android.
2. Tocar em **Ler QR Code com Câmara**:
   - Confirmar pedido de permissão HTTPS e arranque do vídeo com câmara traseira (`environment`).
   - Testar botão **Lanterna** em ambiente com pouca luz (quando o hardware suportar `torch`).
   - Testar botão **Trocar Câmara** (traseira/frontal).
   - Ler o QR Code exibido no ecrã de outro dispositivo (modo claro e modo escuro).
3. Testar fallback **Foto / Galeria**:
   - Selecionar uma fotografia ou captura de ecrã da galeria do Android e confirmar descodificação automática.
4. Testar falha de rede durante a verificação (`/verify?token=...` em Modo Avião):
   - Deve exibir o ecrã de erro de rede com o botão **Tentar novamente** em até 8 segundos.
