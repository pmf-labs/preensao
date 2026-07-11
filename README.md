# Preensão — a força que cabe na mão

Um site cuja **navegação inteira é pressionar-e-segurar** (press-and-hold). Você não
clica: você **aperta**. A barra de força enche enquanto você segura e, quando chega ao
topo, o bloco é agarrado. **Solte cedo demais e o bloco escapa.** A duração e a
constância do seu aperto são a própria métrica — a mesma que um médico lê num
dinamômetro.

O tema é a **força de preensão** (grip strength) como biomarcador-herói de vitalidade
e longevidade. A interface **encarna** o biomarcador que explica: o ato de usar o site
é uma demonstração corpórea da preensão.

Site #10 da **Vitrine Fable** — território longevidade / healthspan.

## O gancho

- **Novidade formal.** O gesto de pressionar-e-segurar vira a *única* mecânica de
  navegação. Cada bloco tem uma trava que só cede sob força sustentada; cada aperto
  desenha, ao vivo, uma **curva de força × tempo** — exatamente o traçado de uma
  dinamometria. A forma é o conteúdo.
- **Desejo clínico.** À beira do leito, o profissional ajusta **idade e sexo** do
  paciente e a **faixa de referência** ilustrativa se move no traçado, com o limiar de
  sarcopenia marcado. "Sua pegada conta uma história" deixa de ser metáfora: o paciente
  vê a própria rampa de força contra a faixa esperada.

## Como funciona

- **Segurar** (ponteiro, toque ou **Espaço/Enter**) enche a barra de força no
  instrumento central.
- Sustentar a força no topo por um instante **agarra** o próximo bloco e avança um
  "rep".
- Soltar antes do topo faz a barra cair — o bloco **escapa** (slip) e a constância
  do registro cai.
- O **registro de preensão** (repetições, tempo sob tensão, maior aperto, constância)
  acumula a sua sessão — a métrica que a interface encarna.

## Acessibilidade

- Operável por **teclado** (Tab até o instrumento, segure **Espaço/Enter**).
- Botão **"Modo leitura"** abre todos os blocos de uma vez (sem exigir o gesto).
- Respeita **`prefers-reduced-motion`** (sem tremor, sem pulsos, transições curtas).
- Contraste mirando **AA**; responsivo a 390 / 414 / desktop.
- Som **desligado por padrão**, com alternância explícita.

## Stack

HTML/CSS/JS estático, **sem build e sem framework**. Canvas 2D para o instrumento de
preensão, o traçado de força e a marca. WebAudio opcional (feedback sutil). Tipografia
via Google Fonts (Fraunces, Inter, Space Mono). Todos os assets visuais são
**procedurais / originais** — nenhuma imagem de terceiros.

## Rodar localmente

```bash
python -m http.server 8825
# abra http://127.0.0.1:8825/
```

Parâmetro `?nosync=1` pré-renderiza um estado representativo (blocos abertos, traçado
preenchido) **sem** rolagem programática — usado para capturas headless.

## Estrutura

```
index.html      estrutura + tipografia
styles.css      design system dark, grid do "instrumento", responsivo
app.js          motor: força/rep/slip, canvas do núcleo e do traçado, consulta, áudio
guide/          o "como e porquê" — decisões criativas, técnicas e de deploy
```

## Aviso

**Dados ilustrativos / fictícios. Sem valor clínico.** Os números de kgf, as faixas de
referência por idade e sexo e o limiar de sarcopenia são estilizados para fins
educativos e de demonstração — não representam medição real nem substituem avaliação
profissional.

---

Feito por [pmf-labs](https://github.com/pmf-labs) · MIT © 2026 Paulo Melo Franco
