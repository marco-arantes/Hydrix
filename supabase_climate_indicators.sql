-- ============================================================================
-- HYDRIX — ETAPA 2: TABELAS DE INDICADORES EXTERNOS E HISTÓRICO CLIMÁTICO
-- Execute este script no SQL Editor do Supabase (Database > SQL Editor)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. SINISA — Drenagem Urbana, Águas Pluviais e Abastecimento de Água
-- Chave primária composta: (ibge_code, reference_year)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.municipality_sinisa_indicators (
  ibge_code INTEGER NOT NULL,
  municipality_name TEXT NOT NULL,
  uf CHAR(2) NOT NULL DEFAULT 'SP',
  reference_year INTEGER NOT NULL,

  -- Módulo Drenagem e Manejo de Águas Pluviais Urbanas
  has_drainage_master_plan BOOLEAN,               -- Possui Plano Diretor de Drenagem Urbana (PDDU)
  has_hydrological_alert_system BOOLEAN,          -- Possui sistema de alerta hidrológico municipal
  urban_streets_with_drainage_pct NUMERIC(5,2),   -- % de vias urbanas com redes/canais pluviais
  flood_risk_areas_count INTEGER,                 -- Qtde de áreas de risco de alagamento/inundação mapeadas
  households_at_flood_risk INTEGER,               -- Domicílios sujeitos a risco de inundação
  detention_basins_count INTEGER,                 -- Qtde de bacias de detenção / piscinões / parques lineares
  drainage_investment_brl NUMERIC(14,2),          -- Investimento anual em drenagem (R$)

  -- Módulo Abastecimento de Água (relevante para Estiagem / Falta de Água)
  water_service_coverage_pct NUMERIC(5,2),        -- Índice de atendimento urbano de água (%)
  water_distribution_loss_pct NUMERIC(5,2),       -- Índice de perdas na distribuição (%)
  water_intermittency_events INTEGER,             -- Paralisações / intermitências no ano

  source_notes TEXT DEFAULT 'SINISA / Ministério das Cidades',
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  PRIMARY KEY (ibge_code, reference_year)
);

CREATE INDEX IF NOT EXISTS idx_sinisa_ibge ON public.municipality_sinisa_indicators (ibge_code);
CREATE INDEX IF NOT EXISTS idx_sinisa_uf ON public.municipality_sinisa_indicators (uf);

-- ----------------------------------------------------------------------------
-- 2. IBGE MUNIC — Gestão de Riscos, Defesa Civil e Histórico de Desastres
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.municipality_risk_governance (
  ibge_code INTEGER NOT NULL,
  municipality_name TEXT NOT NULL,
  uf CHAR(2) NOT NULL DEFAULT 'SP',
  reference_year INTEGER NOT NULL,

  has_civil_defense BOOLEAN,                      -- Possui Coordenadoria Municipal de Defesa Civil
  has_risk_reduction_plan BOOLEAN,                -- Possui Plano Municipal de Redução de Riscos (PMRR)
  has_geotechnical_chart BOOLEAN,                 -- Possui Carta Geotécnica de Aptidão à Urbanização
  has_contingency_plan BOOLEAN,                   -- Possui Plano de Contingência para desastres
  had_floods_last_4y BOOLEAN,                     -- Registrou alagamentos/inundações nos últimos 4 anos
  had_flash_floods_last_4y BOOLEAN,               -- Registrou enxurradas nos últimos 4 anos
  had_landslides_last_4y BOOLEAN,                 -- Registrou deslizamentos nos últimos 4 anos
  had_drought_last_4y BOOLEAN,                    -- Registrou estiagem/seca nos últimos 4 anos

  source_notes TEXT DEFAULT 'IBGE / MUNIC',
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  PRIMARY KEY (ibge_code, reference_year)
);

CREATE INDEX IF NOT EXISTS idx_munic_ibge ON public.municipality_risk_governance (ibge_code);

-- ----------------------------------------------------------------------------
-- 3. HISTÓRICO DE AVISOS METEOROLÓGICOS DO INMET
-- Permite análises temporais (já que a API do INMET exibe apenas hoje/futuro)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inmet_alert_history (
  id BIGINT PRIMARY KEY,                          -- ID único do aviso no INMET
  id_aviso BIGINT NOT NULL,
  codigo TEXT,
  descricao TEXT NOT NULL,                        -- Ex: Chuvas Intensas, Onda de Calor, Tempestade
  severidade TEXT NOT NULL,                       -- Perigo Potencial | Perigo | Grande Perigo
  aviso_cor TEXT,                                 -- #FFFE00 | #FFA500 | #FF0000
  inicio TIMESTAMPTZ,
  fim TIMESTAMPTZ,
  estados TEXT,
  municipios TEXT,
  geocodes INTEGER[],                             -- Array de códigos IBGE de 7 dígitos atingidos
  riscos TEXT[],
  instrucoes TEXT[],
  poligono JSONB,                                 -- GeoJSON Polygon oficial do aviso
  captured_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_inmet_history_geocodes ON public.inmet_alert_history USING GIN (geocodes);
CREATE INDEX IF NOT EXISTS idx_inmet_history_inicio ON public.inmet_alert_history (inicio DESC);
CREATE INDEX IF NOT EXISTS idx_inmet_history_severidade ON public.inmet_alert_history (severidade);

-- ----------------------------------------------------------------------------
-- 4. ÁREAS DE RISCO MAPEADAS (CEMADEN / SGB-CPRM / DEFESA CIVIL MUNICIPAL)
-- Armazena polígonos GeoJSON de setores de risco alto e muito alto por município
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.municipality_risk_areas (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  ibge_code INTEGER NOT NULL,
  municipality_name TEXT NOT NULL,
  sector_code TEXT,                               -- Ex: Código do setor SGB-CPRM
  risk_type TEXT NOT NULL,                        -- Ex: Inundação, Enxurrada, Deslizamento, Alagamento
  risk_degree TEXT NOT NULL CHECK (risk_degree IN ('R1 - Baixo', 'R2 - Médio', 'R3 - Alto', 'R4 - Muito Alto')),
  estimated_buildings INTEGER,                    -- Imóveis estimados no setor de risco
  estimated_population INTEGER,                   -- População estimada exposta
  description TEXT,
  source_agency TEXT DEFAULT 'SGB-CPRM / CEMADEN',
  geojson JSONB NOT NULL,                         -- Feature ou Geometry GeoJSON (WGS84 / EPSG:4326)
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_risk_areas_ibge ON public.municipality_risk_areas (ibge_code);

-- ----------------------------------------------------------------------------
-- 5. SEGURANÇA (RLS — Row Level Security)
-- Leitura para todos os usuários autenticados; escrita apenas ADMIN e GESTOR
-- ----------------------------------------------------------------------------
ALTER TABLE public.municipality_sinisa_indicators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.municipality_risk_governance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inmet_alert_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.municipality_risk_areas ENABLE ROW LEVEL SECURITY;

-- Políticas de SELECT (leitura autenticada)
DROP POLICY IF EXISTS "Auth read sinisa" ON public.municipality_sinisa_indicators;
CREATE POLICY "Auth read sinisa" ON public.municipality_sinisa_indicators
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Auth read munic" ON public.municipality_risk_governance;
CREATE POLICY "Auth read munic" ON public.municipality_risk_governance
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Auth read inmet history" ON public.inmet_alert_history;
CREATE POLICY "Auth read inmet history" ON public.inmet_alert_history
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Auth read risk areas" ON public.municipality_risk_areas;
CREATE POLICY "Auth read risk areas" ON public.municipality_risk_areas
  FOR SELECT TO authenticated USING (true);

-- Políticas de escrita (ADMIN e GESTOR)
DROP POLICY IF EXISTS "Admin manager write sinisa" ON public.municipality_sinisa_indicators;
CREATE POLICY "Admin manager write sinisa" ON public.municipality_sinisa_indicators
  FOR ALL TO authenticated USING (
    EXISTS (SELECT 1 FROM public.user_roles WHERE id = auth.uid() AND role IN ('ADMIN', 'GESTOR'))
  );

DROP POLICY IF EXISTS "Admin manager write munic" ON public.municipality_risk_governance;
CREATE POLICY "Admin manager write munic" ON public.municipality_risk_governance
  FOR ALL TO authenticated USING (
    EXISTS (SELECT 1 FROM public.user_roles WHERE id = auth.uid() AND role IN ('ADMIN', 'GESTOR'))
  );

DROP POLICY IF EXISTS "Admin manager write inmet history" ON public.inmet_alert_history;
CREATE POLICY "Admin manager write inmet history" ON public.inmet_alert_history
  FOR ALL TO authenticated USING (
    EXISTS (SELECT 1 FROM public.user_roles WHERE id = auth.uid() AND role IN ('ADMIN', 'GESTOR'))
  );

DROP POLICY IF EXISTS "Admin manager write risk areas" ON public.municipality_risk_areas;
CREATE POLICY "Admin manager write risk areas" ON public.municipality_risk_areas
  FOR ALL TO authenticated USING (
    EXISTS (SELECT 1 FROM public.user_roles WHERE id = auth.uid() AND role IN ('ADMIN', 'GESTOR'))
  );

-- ----------------------------------------------------------------------------
-- 6. VIEW ANALÍTICA: RESUMO INTEGRADO DE VULNERABILIDADE POR MUNICÍPIO
-- Une último ano do SINISA + último ano da MUNIC + contagem de alertas INMET
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.vw_municipality_vulnerability_summary AS
WITH latest_sinisa AS (
  SELECT DISTINCT ON (ibge_code) *
  FROM public.municipality_sinisa_indicators
  ORDER BY ibge_code, reference_year DESC
),
latest_munic AS (
  SELECT DISTINCT ON (ibge_code) *
  FROM public.municipality_risk_governance
  ORDER BY ibge_code, reference_year DESC
)
SELECT
  COALESCE(s.ibge_code, m.ibge_code) AS ibge_code,
  COALESCE(s.municipality_name, m.municipality_name) AS municipality_name,
  COALESCE(s.uf, m.uf) AS uf,
  s.reference_year AS sinisa_year,
  s.has_drainage_master_plan,
  s.has_hydrological_alert_system,
  s.urban_streets_with_drainage_pct,
  s.flood_risk_areas_count,
  s.households_at_flood_risk,
  s.water_service_coverage_pct,
  s.water_distribution_loss_pct,
  m.reference_year AS munic_year,
  m.has_civil_defense,
  m.has_risk_reduction_plan,
  m.has_geotechnical_chart,
  m.has_contingency_plan,
  m.had_floods_last_4y,
  m.had_flash_floods_last_4y,
  m.had_landslides_last_4y,
  m.had_drought_last_4y,
  (
    SELECT COUNT(*)
    FROM public.inmet_alert_history h
    WHERE COALESCE(s.ibge_code, m.ibge_code) = ANY(h.geocodes)
      AND h.inicio >= NOW() - INTERVAL '365 days'
  ) AS inmet_alerts_last_12m,
  (
    SELECT COUNT(*)
    FROM public.municipality_risk_areas ra
    WHERE ra.ibge_code = COALESCE(s.ibge_code, m.ibge_code)
  ) AS mapped_risk_sectors_count
FROM latest_sinisa s
FULL OUTER JOIN latest_munic m ON s.ibge_code = m.ibge_code;
