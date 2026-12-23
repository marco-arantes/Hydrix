# Manual de Integração de Tabelas e Dados Externos — Hydrix (Etapa 2)

Este manual descreve **o que pode ser integrado fora das APIs ao vivo**, quais bases oficiais utilizar, como estruturar as tabelas no **Supabase** e os comandos exatos para importar, atualizar e automatizar esses dados no projeto **Hydrix**.

---

## 1. O que pode ser feito com tabelas e recursos fora dos sites (APIs)

Nem todos os órgãos ambientais e de saneamento possuem APIs REST em tempo real. Usando tabelas relacionais no Supabase e rotinas de carga periódica, o Hydrix ganha **cinco novas capacidades estratégicas**:

| Recurso / Fonte | Limitação sem Tabela | O que o Hydrix passa a fazer com Tabelas |
| :--- | :--- | :--- |
| **1. SINISA (Ministério das Cidades)** | Não possui API REST pública; publica planilhas anuais (`.xlsx`/`.csv`). | Exibe no painel do município os indicadores oficiais de **Drenagem Urbana** (PDDU, % de vias com drenagem, áreas de risco, domicílios em risco de inundação, piscinões) e **Abastecimento de Água** (cobertura, % de perdas, intermitências). |
| **2. IBGE MUNIC (Gestão de Riscos)** | Microdados publicados em planilhas anuais por município. | Mostra a **capacidade institucional** do município: Defesa Civil ativa, Plano de Redução de Riscos (PMRR), Carta Geotécnica, Plano de Contingência e histórico declarado de alagamentos, enxurradas, deslizamentos e secas. |
| **3. Histórico de Avisos INMET** | A API do INMET exibe apenas `hoje` e `futuro`; alertas passados desaparecem. | Arquiva diariamente todos os avisos na tabela `inmet_alert_history`, permitindo relatórios sazonais (ex.: *"quantos avisos Laranja/Vermelho Ribeirão Preto teve nos últimos 12 meses"* e correlação com os eventos cadastrados pelos cidadãos). |
| **4. Áreas de Risco (SGB-CPRM / CEMADEN)** | Distribuídas em Shapefiles / GeoPackage por município. | Desenha no mapa os **polígonos oficiais de setores de risco geológico/hidrológico (`R1` a `R4`)** com estimativa de imóveis e população exposta. |
| **5. Índice Composto de Vulnerabilidade (View SQL)** | Dados ficam dispersos em fontes diferentes. | A view `vw_municipality_vulnerability_summary` cruza automaticamente **SINISA + MUNIC + Histórico INMET + Setores de Risco + Eventos Críticos do Hydrix** pelo código IBGE de 7 dígitos, permitindo gerar um **ranking e mapa de calor de vulnerabilidade municipal** da UGRHI-04. |

---

## 2. Onde baixar as bases oficiais

1. **SINISA (Drenagem de Águas Pluviais e Abastecimento de Água)**:
   - Portal oficial: `https://www.gov.br/cidades/pt-br/acesso-a-informacao/acoes-e-programas/saneamento/sinisa` (*Resultados SINISA → Planilhas de Informações e Indicadores por Município*)
   - Alternativa tratada em CSV/SQL: `https://basedosdados.org/` (buscar por `snis` / `sinisa`)
2. **IBGE — MUNIC (Pesquisa de Informações Básicas Municipais — Gestão de Riscos e Desastres)**:
   - Portal oficial: `https://www.ibge.gov.br/estatisticas/sociais/saude/10586-pesquisa-de-informacoes-basicas-municipais.html` (*Downloads → Base de Dados em `.xlsx`*)
3. **SGB-CPRM / CEMADEN (Setorização de Áreas em Alto e Muito Alto Risco)**:
   - Portal oficial: `https://rigeo.sgb.gov.br/` (buscar por `"Setorização de áreas em alto e muito alto risco"` + nome do município, ex.: *Ribeirão Preto*).

---

## 3. Passo a Passo — Comandos de Implantação

### Passo 1: Criar as tabelas, índices, políticas RLS e a View no Supabase
1. Abra o painel do seu projeto no **Supabase** → **SQL Editor** → **New query**.
2. Copie e execute todo o conteúdo do arquivo:
   - `supabase_climate_indicators.sql` (já criado na raiz do projeto `c:\ProjetoMapa`).
3. Isso criará automaticamente:
   - `public.municipality_sinisa_indicators`
   - `public.municipality_risk_governance`
   - `public.inmet_alert_history`
   - `public.municipality_risk_areas`
   - `public.vw_municipality_vulnerability_summary`
   - Todas as políticas de segurança (**RLS**): leitura liberada para usuários autenticados; escrita restrita a `ADMIN` e `GESTOR`.

---

### Passo 2: Preparar e importar planilhas do SINISA e da MUNIC

O script pronto `scripts/import_sinisa_munic.mjs` lê diretamente planilhas `.xlsx` ou `.csv` usando o pacote `xlsx` já instalado no projeto.

#### A. Formato esperado das colunas (flexível)
O script reconhece automaticamente os nomes técnicos ou em português (sem diferenciar maiúsculas/acentos):

- **Para SINISA (`--type=sinisa`)**:
  - Obrigatórias: `ibge_code` (ou `codigo_ibge` / `cod_mun`), `municipality_name` (ou `municipio`), `uf`
  - Opcionais: `has_drainage_master_plan` (`pddu`), `has_hydrological_alert_system` (`alerta_hidrologico`), `urban_streets_with_drainage_pct` (`vias_drenagem`), `flood_risk_areas_count` (`areas_risco`), `households_at_flood_risk` (`domicilios_risco`), `detention_basins_count` (`piscinoes`), `drainage_investment_brl` (`investimento_drenagem`), `water_service_coverage_pct` (`atendimento_agua`), `water_distribution_loss_pct` (`perdas_distribuicao`), `water_intermittency_events` (`intermitencias`).
- **Para MUNIC (`--type=munic`)**:
  - Obrigatórias: `ibge_code` (`codigo_ibge`), `municipality_name` (`municipio`), `uf`
  - Opcionais: `has_civil_defense` (`defesa_civil`), `has_risk_reduction_plan` (`pmrr`), `has_geotechnical_chart` (`carta_geotecnica`), `has_contingency_plan` (`plano_contingencia`), `had_floods_last_4y` (`alagamentos`), `had_flash_floods_last_4y` (`enxurradas`), `had_landslides_last_4y` (`deslizamentos`), `had_drought_last_4y` (`estiagem`).

#### B. Opção 1 — Gerar arquivo `.sql` e colar no SQL Editor do Supabase (sem precisar de chave secreta)
No PowerShell, dentro de `c:\ProjetoMapa`:

```powershell
# Importar planilha do SINISA (filtrando apenas municípios de SP)
node scripts/import_sinisa_munic.mjs --type=sinisa --file=".\dados\sinisa_2024.xlsx" --year=2024 --uf=SP --out=".\dados\sinisa_2024.sql"

# Importar planilha da MUNIC (IBGE)
node scripts/import_sinisa_munic.mjs --type=munic --file=".\dados\munic_2023.xlsx" --year=2023 --uf=SP --out=".\dados\munic_2023.sql"
```

Depois, basta abrir `.\dados\sinisa_2024.sql` (e `munic_2023.sql`) e executar no **SQL Editor** do Supabase.

#### C. Opção 2 — Upload direto para o Supabase via terminal
Obtenha sua `service_role` key em **Supabase → Project Settings → API** (nunca publique essa chave no código do frontend nem no Git!):

```powershell
$env:SUPABASE_SERVICE_ROLE_KEY="cole-aqui-sua-service-role-key"

node scripts/import_sinisa_munic.mjs --type=sinisa --file=".\dados\sinisa_2024.xlsx" --year=2024 --uf=SP --upload
node scripts/import_sinisa_munic.mjs --type=munic  --file=".\dados\munic_2023.xlsx" --year=2023 --uf=SP --upload
```

---

### Passo 3: Arquivamento automático diário dos Avisos do INMET

Para construir uma série histórica confiável de alertas do INMET no Supabase, use o script pronto `scripts/snapshot_inmet_alerts.mjs`.

#### Execução manual de teste (PowerShell):
```powershell
$env:SUPABASE_SERVICE_ROLE_KEY="cole-aqui-sua-service-role-key"
node scripts/snapshot_inmet_alerts.mjs
```

#### Automação diária no Windows (Agendador de Tarefas / Task Scheduler):
Execute no PowerShell (como Administrador) para rodar todos os dias às **08:00** e às **20:00**:

```powershell
# 1. Defina a variável de ambiente do usuário (uma única vez)
[Environment]::SetEnvironmentVariable("SUPABASE_SERVICE_ROLE_KEY", "cole-aqui-sua-service-role-key", "User")

# 2. Crie a tarefa agendada diária
$action = New-ScheduledTaskAction -Execute "node.exe" -Argument "c:\ProjetoMapa\scripts\snapshot_inmet_alerts.mjs" -WorkingDirectory "c:\ProjetoMapa"
$triggerMorning = New-ScheduledTaskTrigger -Daily -At 08:00
$triggerEvening = New-ScheduledTaskTrigger -Daily -At 20:00
Register-ScheduledTask -TaskName "Hydrix-Snapshot-INMET" -Action $action -Trigger @($triggerMorning, $triggerEvening) -Description "Arquiva avisos meteorológicos do INMET no Supabase do Hydrix"
```

#### Alternativa em nuvem (100% gratuita via GitHub Actions):
Se o projeto estiver no GitHub, adicione os secrets `VITE_SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` em **Settings → Secrets and variables → Actions** e crie `.github/workflows/snapshot-inmet.yml`:

```yaml
name: Snapshot Avisos INMET
on:
  schedule:
    - cron: '0 11,23 * * *' # 08:00 e 20:00 (Horário de Brasília)
  workflow_dispatch:

jobs:
  snapshot:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - env:
          VITE_SUPABASE_URL: ${{ secrets.VITE_SUPABASE_URL }}
          SUPABASE_SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}
        run: node scripts/snapshot_inmet_alerts.mjs
```

---

### Passo 4: Exemplo de carga de Áreas de Risco (SGB-CPRM / CEMADEN)

Após baixar o Shapefile (`.shp`) de setores de risco do município no portal do SGB-CPRM e convertê-lo para GeoJSON (via QGIS: *Exportar → Salvar Feições Como → GeoJSON em EPSG:4326*), você pode inserir os setores diretamente no Supabase:

```sql
INSERT INTO public.municipality_risk_areas (
  ibge_code,
  municipality_name,
  sector_code,
  risk_type,
  risk_degree,
  estimated_buildings,
  estimated_population,
  description,
  source_agency,
  geojson
) VALUES (
  3543402,
  'Ribeirão Preto',
  'SP_RIB_SR_01',
  'Inundação',
  'R3 - Alto',
  120,
  450,
  'Trecho sujeito a transbordamento na calha urbana do Ribeirão Preto',
  'SGB-CPRM',
  '{"type":"Polygon","coordinates":[[[-47.82,-21.17],[-47.81,-21.17],[-47.81,-21.18],[-47.82,-21.18],[-47.82,-21.17]]]}'::jsonb
);
```

---

### Passo 5: Consultas SQL úteis para relatórios e pesquisa (Doutorado / Gestão)

#### 1. Consultar o resumo completo de vulnerabilidade de um município (ex.: Ribeirão Preto — `3543402`)
```sql
SELECT *
FROM public.vw_municipality_vulnerability_summary
WHERE ibge_code = 3543402;
```

#### 2. Histórico de alertas INMET por município e severidade nos últimos 12 meses
```sql
SELECT
  severidade,
  descricao,
  COUNT(*) AS total_avisos,
  MAX(inicio) AS ultimo_aviso
FROM public.inmet_alert_history
WHERE 3543402 = ANY(geocodes)
  AND inicio >= NOW() - INTERVAL '12 months'
GROUP BY severidade, descricao
ORDER BY total_avisos DESC;
```

#### 3. Cruzar Eventos Críticos registrados no Hydrix com dias em que houve Aviso Oficial do INMET
```sql
SELECT
  e.date,
  e.municipality,
  et.name AS tipo_evento,
  e.severity AS gravidade_evento,
  h.severidade AS alerta_inmet,
  h.descricao AS fenomeno_inmet
FROM public.events e
JOIN public.event_types et ON et.id = e.event_type_id
LEFT JOIN public.inmet_alert_history h
  ON e.date::timestamp BETWEEN h.inicio::date AND h.fim::date
ORDER BY e.date DESC;
```

---

## 4. Próximo passo (Integração na tela do Hydrix)
Assim que você executar o script `supabase_climate_indicators.sql` no Supabase e carregar a primeira planilha (ou rodar o primeiro snapshot do INMET), posso conectar a view `vw_municipality_vulnerability_summary` e `municipality_risk_areas` diretamente no modal **Avisos Climáticos** e no mapa (camada de Setores de Risco R1–R4 + aba **SINISA / MUNIC / Histórico INMET**).
