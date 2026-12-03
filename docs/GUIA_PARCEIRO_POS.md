# Guia de Utilizador — Clube de Benefícios & Balcão POS Parceiro (EduLink)

Este guia explica passo a passo como funciona o **Clube Nacional de Benefícios da EduLink** e o **Balcão de Validação para Parceiros (`/parceiro`)**, cobrindo o uso por **Parceiros Comerciais (Caixa/Loja)**, **Estudantes e Docentes**, **Secretarias Escolares** e **Administradores da Plataforma**.

---

## 1. Visão Geral do Fluxo

Existem duas formas de um estudante ou docente utilizar um benefício presencialmente numa loja parceira (livraria, papelaria, operadora, cinema, farmácia ou restaurante):

1. **Com Voucher pré-emitido no Portal (`/portal`):** o estudante resgata a vantagem no telemóvel (gratuita ou paga via Multicaixa Express / KWiK) e apresenta no caixa o código `EDULINK-XXXXXXXX`. O caixa confirma o uso único em **1. Validar Voucher do Portal**.
2. **Direto com o Cartão Académico QR no Balcão:** o estudante apresenta o QR Code do seu Passaporte Académico Digital no caixa. O operador lê o QR Code pela câmara ou scanner USB e valida em **2. Resgatar via QR/Cartão JWT**.

> [!IMPORTANT]
> Em ambos os casos, a EduLink verifica em tempo real se a instituição está ativa, se o utilizador pertence aos perfis elegíveis (`STUDENT` ou `TEACHER`) e se a matrícula está **Ativa** (`ACTIVE`). Matrículas suspensas ou transferidas são bloqueadas automaticamente.

---

## 2. Guia para o Operador de Caixa / Balcão (`/parceiro`)

Não é necessário criar conta pessoal nem fazer login com palavra-passe para operar o balcão. O acesso é feito com a **Chave de API do Parceiro** entregue pela equipa EduLink.

### 2.1 Ligar o Balcão
1. No computador do caixa, tablet ou telemóvel, abra a página **`/parceiro`** (ex.: `https://edulink.ao/parceiro` ou `http://localhost:3000/parceiro` em testes locais).
2. No campo **Chave de API do Parceiro (`X-Partner-Api-Key`)**, cole a chave atribuída à sua loja (ex.: `edulink_partner_...`).
3. Clique em **Ligar Balcão**.
4. Se a chave for válida, o ecrã apresenta o nome da sua loja, o selo **Ativo**, os formulários de validação e os últimos 15 resgates efetuados.

### 2.2 Opção A — Validar Voucher do Portal (`EDULINK-XXXXXXXX`)
Use este bloco quando o cliente já traz um código gerado na app/portal EduLink:
1. No cartão **1. Validar Voucher do Portal**, escreva ou cole o **Código do Voucher** (formato `EDULINK-XXXXXXXX`).
2. Clique em **Confirmar Uso na Loja**.
3. Resultado:
   - **Sucesso:** surge a mensagem verde indicando o código, o e-mail institucional do aluno/docente e o nome da oferta. O voucher fica marcado como **Confirmado na loja** (uso único).
   - **Erro (já utilizado / suspenso):** não aplique o desconto; o sistema bloqueia automaticamente tentativas repetidas com o mesmo código.
4. Aplique o desconto correspondente no seu programa de caixa/TPA e conclua a venda.

### 2.3 Opção B — Resgatar via QR Code do Cartão Académico
Use este bloco quando o cliente apresenta apenas o QR Code do **Cartão Académico Digital**:
1. No cartão **2. Resgatar via QR/Cartão JWT**, selecione em **Benefício / Campanha** a promoção pretendida.
2. Leia o QR Code do cliente por um dos dois métodos:
   - **Câmara do dispositivo:** clique em **Ler QR com Câmara**, aponte para o QR Code no telemóvel ou cartão impresso do estudante e aguarde a deteção automática.
   - **Leitor de códigos 2D USB / colagem manual:** clique dentro do campo **URL do QR Code ou Token JWT** e passe o leitor sobre o QR Code (ou cole o link `.../verify?token=...` / token JWT).
3. Clique em **Validar Cartão**.
4. Se a matrícula estiver ativa e elegível, o sistema regista o resgate na hora e exibe o código gerado (`EDULINK-XXXXXXXX`) juntamente com o e-mail e escola do beneficiário.
5. Caso queira registar na fatura/talão do caixa, utilize o código `EDULINK-XXXXXXXX` exibido como referência da campanha.

### 2.4 Consulta Rápida do Histórico em Loja
Na parte inferior da página `/parceiro`, o bloco **Últimos Resgates em [Nome do Parceiro]** lista os 15 resgates mais recentes, permitindo confirmar:
- Código `EDULINK-XXXXXXXX`;
- Oferta e e-mail institucional do titular;
- Instituição escolar e indicação **Confirmado na loja** quando o voucher já foi queimado no balcão.

---

## 3. Guia para Estudantes e Docentes (`/portal`)

### 3.1 Como usar um benefício gratuito
1. Inicie sessão no **Portal EduLink (`/portal`)** com a sua conta institucional.
2. Aceda ao separador **Clube de Benefícios** (mostra apenas campanhas elegíveis para o seu perfil de Estudante ou Docente).
3. Nas vantagens gratuitas, clique em **Resgatar**.
4. O sistema valida a sua matrícula ativa e emite o voucher `EDULINK-XXXXXXXX` em **Carteira de Vouchers & Pagamentos** com o estado **Pronto a usar**.
5. Apresente esse código no balcão do parceiro. Assim que o caixa validar, o estado muda para **Utilizado em loja** com data e hora.

### 3.2 Como comprar uma oferta ou pacote pago em Kwanzas
> [!NOTE]
> O checkout online em Kwanzas fica disponível quando a sua instituição tem os pagamentos online ativos (`enable_online_payments`). Caso contrário, a oferta apresenta o selo **Disponível no balcão QR**.

1. Clique no botão com o preço em Kwanzas (ex.: `2.500,00 Kz`).
2. Escolha o **Canal de Pagamento**: **Multicaixa Express** ou **KWiK Instantâneo**.
3. Introduza o seu número de **Telemóvel MCX / KWiK** (ex.: `+244 923 000 000`) e clique em **Gerar Referência de Pagamento**.
4. Conclua o pagamento com a referência gerada (o pagamento aparece em **Carteira de Vouchers & Pagamentos** como `PENDING`).
5. Assim que o gateway confirmar o pagamento, o estado passa para `CONFIRMED`, é emitida a Fatura AGT e o voucher `EDULINK-XXXXXXXX` fica automaticamente disponível em **Os Meus Vouchers** para levantar/usar na loja.

### 3.3 Como usar apenas o Cartão Académico QR
Mesmo sem gerar voucher prévio, pode abrir o separador do seu **Cartão Académico Digital** no `/portal` e mostrar o QR Code diretamente ao operador no balcão `/parceiro`.

---

## 4. Guia para o Administrador da Plataforma (`PLATFORM_ADMIN`)

A gestão global de parceiros, ofertas e chaves POS é restrita ao papel `PLATFORM_ADMIN` na consola administrativa (`/admin`):

1. **Registar Parceiro:** crie o parceiro comercial (`PARTNER`), indique categoria (`BOOKSTORE`, `TELECOM`, `CINEMA`, etc.), vantagem exibida (`discount_label`) e perfis elegíveis (`STUDENT`, `TEACHER`).
2. **Carregar Logótipo:** utilize o estúdio de logótipo na tabela de parceiros (`Logótipo` / `Carregar Logótipo`) para publicar a marca no Portal, Landing e Sites Escolares.
3. **Publicar Ofertas:** associe uma oferta ao parceiro definindo título, `promo_code` opcional, `price_aoa` (`0.00` para *QR Grátis* ou preço em Kz para checkout MCX/KWiK) e exigência de matrícula ativa.
4. **Gerar ou Rodar Chave POS:** clique em **Gerar API Key POS** (ou **Rodar API Key POS**) na tabela do parceiro.
   - Copie a chave imediatamente no modal apresentado e envie-a por canal seguro ao responsável da loja.
   - A EduLink armazena apenas o hash SHA-256 (`partner_api_key_hash`); após fechar o modal, não é possível voltar a visualizar a chave antiga (apenas gerar uma nova, o que invalida a anterior).

> [!TIP]
> A secretaria da instituição (`SCHOOL_SECRETARY`) **não** cria parceiros nem gera chaves POS; o seu papel no fluxo é manter os registos e matrículas dos alunos e docentes atualizados (`ACTIVE` / `SUSPENDED`) no Diretório Académico.

---

## 5. Integração Direta para Software de Caixa / ERP (Opcional)

Lojas ou redes que pretendam ligar o seu próprio POS/ERP diretamente à EduLink sem abrir o browser `/parceiro` devem enviar pedidos **HTTPS + JSON** autenticados pelo cabeçalho:

```http
X-Partner-Api-Key: <CHAVE_POS_DO_PARCEIRO>
Content-Type: application/json
```

*Limite de pedidos padrão (`partner_pos`): 60 requisições por minuto.*

### 5.1 Consultar campanhas ativas e últimos resgates
```bash
curl -X GET "https://api.edulink.ao/api/v1/benefits/pos/partner/" \
  -H "X-Partner-Api-Key: edulink_partner_..."
```

### 5.2 Validar e queimar voucher do Portal
```bash
curl -X POST "https://api.edulink.ao/api/v1/benefits/pos/validate-voucher/" \
  -H "Content-Type: application/json" \
  -H "X-Partner-Api-Key: edulink_partner_..." \
  -d '{"voucher_code": "EDULINK-A1B2C3D4"}'
```

### 5.3 Resgatar diretamente com o QR lido pelo scanner do caixa
Aceita tanto o URL completo (`https://.../verify?token=...`) como o token JWT direto:
```bash
curl -X POST "https://api.edulink.ao/api/v1/benefits/redeem/" \
  -H "Content-Type: application/json" \
  -H "X-Partner-Api-Key: edulink_partner_..." \
  -d '{
    "offer_id": "<UUID_DA_OFERTA>",
    "passport_token": "https://edulink.ao/verify?token=eyJ..."
  }'
```

---

## 6. Códigos de Erro e Resolução de Problemas

| Estado HTTP | Causa Provável | Como Resolver |
| :--- | :--- | :--- |
| **`401 Unauthorized`** | Chave `X-Partner-Api-Key` ausente, incorreta ou foi rodada. | Confirmar a chave atual ou pedir nova chave ao Admin EduLink. |
| **`402 Payment Required`** | Tentativa de resgate direto no portal de uma oferta paga (`price_aoa > 0`). | Iniciar o pagamento em Kwanzas (MCX / KWiK) e aguardar confirmação. |
| **`403 Forbidden`** | Matrícula suspensa/inativa, escola desativada ou perfil (`STUDENT`/`TEACHER`) fora dos elegíveis da oferta. | O estudante deve regularizar a situação junto da secretaria da escola. |
| **`404 Not Found`** | Código de voucher inexistente ou pertencente a outro parceiro comercial. | Conferir os caracteres do código `EDULINK-...`. |
| **`409 Conflict`** | Voucher já utilizado anteriormente numa loja (`redeemed_in_store_at` já preenchido). | Não voltar a conceder o desconto; o voucher é de uso único. |
| **`429 Too Many Requests`** | Excesso de chamadas consecutivas no mesmo minuto (`partner_pos`). | Aguardar alguns segundos antes de tentar novamente. |
