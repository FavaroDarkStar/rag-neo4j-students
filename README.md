# rag-neo4j-students

Conteúdo de estudos da pós-graduação em **Engenharia de Software com IA Aplicada**, da **UniPDS**.

Disciplina: **APIs de IA Generativa e Prompt Engineering**. Este repositório é o projeto do **módulo 6** — GraphRAG / Q&A analítico sobre um grafo de vendas de cursos, com **Neo4j**, **LangGraph** e **OpenRouter**. O ponto de partida é o template da aula (`06-rag-neo4j-students-template`). O que está aqui acompanha a unidade até o fim do que o professor desenvolveu em aula (pipeline Text→Cypher→execução→resposta, decomposição multi-step e auto-correção). Os commits seguintes incluem ajustes próprios (controle de tentativas de correção, troca de modelo, etc.).

A API Fastify recebe uma pergunta em `/sales`. O grafo extrai a pergunta, decide se precisa decompor em subperguntas, gera Cypher a partir do schema do Neo4j, valida/executa a query, corrige se necessário e sintetiza uma resposta analítica com follow-ups.

## O que este módulo acrescenta

As unidades anteriores já cobriam OpenRouter, saída estruturada, LangGraph, memória e guardrails. O que entra agora é **consultar um banco de grafo de verdade** e deixar o LLM escrever Cypher com feedback de validação.

- **O grafo é a fonte da verdade.** Cursos, alunos, compras e progresso ficam no Neo4j (Docker). O seed gera dados sintéticos a partir de `data/courses.json`.
- **Texto → Cypher → dados → narrativa.** O fluxo não inventa métricas: a resposta analítica usa o resultado das queries (ou explica erro / ausência de dados).
- **Multi-step quando a pergunta é complexa.** O `queryPlanner` pode quebrar a pergunta em subperguntas; cada passo gera e executa Cypher; o nó analítico sintetiza os `subResults`.
- **Self-correction com limite.** Query inválida pode ir para `cypherCorrection`. As tentativas são contadas também no caminho de erro, para não entrar em loop até o `recursionLimit` do LangGraph.
- **Modelos via OpenRouter.** A lista em `src/config.ts` define qual modelo usar (e permite manter alternativas comentadas para trocar quando houver rate limit em `:free`).

```
START → extractQuestion → queryPlanner → cypherGenerator → cypherExecutor
                              ↑                                    │
                              └──────── (mais passos multi-step) ──┤
                                                                   ├─ needsCorrection → cypherCorrection ⟲
                                                                   └─ analyticalResponse → END
```

## Stack

- Node.js `>= 24.10` (TypeScript nativo)
- LangGraph + LangChain
- Neo4j 5 (Community) via Docker Compose
- Fastify (`POST /sales`)
- OpenRouter (LLM)
- Testes e2e com `node:test`

## Como rodar

1. Copie `.env.example` para `.env` e preencha `OPENROUTER_API_KEY` (e LangSmith, se for usar tracing).
2. Suba o Neo4j, rode o seed e inicie a API:

```bash
npm install
npm run docker:infra:up
npm run seed
npm run dev
```

3. Exemplo de chamada:

```bash
curl -X POST http://localhost:4000/sales ^
  -H "Content-Type: application/json" ^
  -d "{\"question\":\"List all available courses\"}"
```

### Scripts úteis

| Script | Uso |
|--------|-----|
| `npm run docker:infra:up` | Sobe Neo4j (`7474` Browser, `7687` Bolt) |
| `npm run seed` | Limpa e popula o grafo |
| `npm run dev` / `npm start` | API em `http://0.0.0.0:4000` |
| `npm test` | Suite e2e (`tests/sales.e2e.test.ts`) |
| `npm run langgraph:serve` | Studio / LangGraph CLI |
| `npm run docker:infra:down` | Para os containers |

Credenciais padrão do Compose: usuário `neo4j`, senha `password` (também em `src/config.ts`).

Modelos `:free` no OpenRouter têm cota por conta; rate limit (`429`) é comum em suítes e2e longas — nesse caso troque o modelo ativo em `src/config.ts` e rode de novo.

## Estrutura

```
src/
  config.ts                 # OpenRouter, Neo4j, limites do grafo
  server.ts                 # Fastify POST /sales
  graph/
    graph.ts                # StateGraph + arestas condicionais
    nodes/                  # extract, planner, generator, executor, correction, response
  prompts/v1/               # prompts + schemas Zod
  services/
    neo4jService.ts
    openrouterService.ts
data/
  seed.ts / seedHelpers.ts  # carga inicial
  courses.json
tests/
  sales.e2e.test.ts
docker-compose.yaml
```

## O que isto não é

Não é um Text2SQL/Text2Cypher de produção com garantia formal de segurança da query. O foco da disciplina é o **pipeline de agentes**, schema, correção e síntese analítica sobre um domínio de vendas de cursos. Validação com `EXPLAIN` e o loop de correção são pedagógicos; em produção entrariam políticas mais rígidas de allowlist, limites e auditoria.

## Licença

MIT (template original da disciplina).
