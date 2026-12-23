/**
 * Script de Importação de Planilhas Externas (SINISA e IBGE MUNIC) para o Hydrix / Supabase
 *
 * Uso:
 *   node scripts/import_sinisa_munic.mjs --type=sinisa --file=./dados/sinisa_drenagem.xlsx --year=2024 --uf=SP --out=./dados/sinisa_import.sql
 *   node scripts/import_sinisa_munic.mjs --type=munic  --file=./dados/munic_riscos.xlsx   --year=2023 --uf=SP --out=./dados/munic_import.sql
 *
 * Para enviar diretamente ao Supabase (além de gerar o .sql), adicione --upload
 * e defina SUPABASE_SERVICE_ROLE_KEY no ambiente (ou .env):
 *   $env:SUPABASE_SERVICE_ROLE_KEY="sua-service-role-key"; node scripts/import_sinisa_munic.mjs --type=sinisa --file=./dados/sinisa.xlsx --year=2024 --uf=SP --upload
 */

import fs from 'fs';
import path from 'path';
import XLSX from 'xlsx';
import { createClient } from '@supabase/supabase-js';

function parseArgs(argv) {
  const args = {};
  for (const arg of argv.slice(2)) {
    if (arg.startsWith('--')) {
      const [k, v] = arg.slice(2).split('=');
      args[k] = v === undefined ? true : v;
    }
  }
  return args;
}

function loadEnvFile() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
}

function normalizeHeader(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function pickField(row, candidates) {
  const keys = Object.keys(row);
  for (const candidate of candidates) {
    const normCand = normalizeHeader(candidate);
    const matchKey = keys.find(k => normalizeHeader(k) === normCand || normalizeHeader(k).includes(normCand));
    if (matchKey !== undefined && row[matchKey] !== undefined && row[matchKey] !== '') {
      return row[matchKey];
    }
  }
  return null;
}

function toBool(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'boolean') return val;
  const s = String(val).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (['sim', 's', 'true', '1', 'possui', 'existe'].includes(s)) return true;
  if (['nao', 'n', 'false', '0', 'nao possui', 'inexistente'].includes(s)) return false;
  return null;
}

function toNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const cleaned = String(val).trim().replace(/\./g, '').replace(',', '.').replace(/[^0-9.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function toInt(val) {
  const n = toNumber(val);
  return n !== null ? Math.round(n) : null;
}

function sqlVal(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (typeof v === 'number') return String(v);
  return `'${String(v).replace(/'/g, "''")}'`;
}

async function main() {
  loadEnvFile();
  const args = parseArgs(process.argv);

  const type = String(args.type || '').toLowerCase();
  const filePath = args.file;
  const year = parseInt(args.year || String(new Date().getFullYear() - 1), 10);
  const filterUf = args.uf ? String(args.uf).toUpperCase() : null;
  const outSql = args.out || `./${type}_import_${year}.sql`;
  const shouldUpload = Boolean(args.upload);

  if (!['sinisa', 'munic'].includes(type) || !filePath) {
    console.error('Uso obrigatório: node scripts/import_sinisa_munic.mjs --type=sinisa|munic --file=caminho.xlsx [--year=2024] [--uf=SP] [--out=saida.sql] [--upload]');
    process.exit(1);
  }

  if (!fs.existsSync(filePath)) {
    console.error(`Arquivo não encontrado: ${filePath}`);
    process.exit(1);
  }

  console.log(`Lendo planilha: ${filePath}...`);
  const workbook = XLSX.readFile(filePath);
  const sheetName = args.sheet || workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    console.error(`Aba "${sheetName}" não encontrada. Abas disponíveis: ${workbook.SheetNames.join(', ')}`);
    process.exit(1);
  }

  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  console.log(`Total de linhas lidas na aba "${sheetName}": ${rows.length}`);

  const records = [];

  for (const row of rows) {
    const rawIbge = pickField(row, ['ibge_code', 'cod_ibge', 'codigo_ibge', 'codigo_municipio', 'cod_mun', 'codmun', 'ibge']);
    const ibgeCode = toInt(rawIbge);
    if (!ibgeCode || String(ibgeCode).length < 6) continue;

    // Normaliza UF
    const uf = String(pickField(row, ['uf', 'estado', 'sigla_uf']) || (filterUf || 'SP')).trim().toUpperCase().slice(0, 2);
    if (filterUf && uf !== filterUf) continue;

    const municipalityName = String(pickField(row, ['municipality_name', 'municipio', 'nome_municipio', 'nome_mun']) || '').trim();
    if (!municipalityName) continue;

    if (type === 'sinisa') {
      records.push({
        ibge_code: ibgeCode,
        municipality_name: municipalityName,
        uf,
        reference_year: year,
        has_drainage_master_plan: toBool(pickField(row, ['has_drainage_master_plan', 'pddu', 'plano_diretor_drenagem', 'gdr001'])),
        has_hydrological_alert_system: toBool(pickField(row, ['has_hydrological_alert_system', 'sistema_alerta', 'alerta_hidrologico', 'idr020'])),
        urban_streets_with_drainage_pct: toNumber(pickField(row, ['urban_streets_with_drainage_pct', 'vias_drenagem', 'in020', 'idr001'])),
        flood_risk_areas_count: toInt(pickField(row, ['flood_risk_areas_count', 'areas_risco', 'inundacao_areas', 'gdr010'])),
        households_at_flood_risk: toInt(pickField(row, ['households_at_flood_risk', 'domicilios_risco', 'in040', 'idr012'])),
        detention_basins_count: toInt(pickField(row, ['detention_basins_count', 'piscinoes', 'bacias_detencao'])),
        drainage_investment_brl: toNumber(pickField(row, ['drainage_investment_brl', 'investimento_drenagem'])),
        water_service_coverage_pct: toNumber(pickField(row, ['water_service_coverage_pct', 'atendimento_agua', 'in055', 'iag001'])),
        water_distribution_loss_pct: toNumber(pickField(row, ['water_distribution_loss_pct', 'perdas_distribuicao', 'in049', 'iag013'])),
        water_intermittency_events: toInt(pickField(row, ['water_intermittency_events', 'intermitencias', 'paralisacoes']))
      });
    } else {
      records.push({
        ibge_code: ibgeCode,
        municipality_name: municipalityName,
        uf,
        reference_year: year,
        has_civil_defense: toBool(pickField(row, ['has_civil_defense', 'defesa_civil', 'coordenadoria_defesa_civil'])),
        has_risk_reduction_plan: toBool(pickField(row, ['has_risk_reduction_plan', 'pmrr', 'plano_reducao_riscos'])),
        has_geotechnical_chart: toBool(pickField(row, ['has_geotechnical_chart', 'carta_geotecnica'])),
        has_contingency_plan: toBool(pickField(row, ['has_contingency_plan', 'plano_contingencia'])),
        had_floods_last_4y: toBool(pickField(row, ['had_floods_last_4y', 'alagamentos', 'inundacoes'])),
        had_flash_floods_last_4y: toBool(pickField(row, ['had_flash_floods_last_4y', 'enxurradas'])),
        had_landslides_last_4y: toBool(pickField(row, ['had_landslides_last_4y', 'deslizamentos'])),
        had_drought_last_4y: toBool(pickField(row, ['had_drought_last_4y', 'estiagem', 'seca']))
      });
    }
  }

  console.log(`Registros válidos preparados (${type.toUpperCase()}): ${records.length}`);
  if (records.length === 0) {
    console.warn('Nenhum registro válido encontrado. Verifique os nomes das colunas na planilha.');
    process.exit(0);
  }

  const tableName = type === 'sinisa' ? 'municipality_sinisa_indicators' : 'municipality_risk_governance';
  const columns = Object.keys(records[0]);
  const updateCols = columns.filter(c => !['ibge_code', 'reference_year'].includes(c));

  const sqlLines = [
    `-- Gerado automaticamente em ${new Date().toISOString()} a partir de ${path.basename(filePath)}`,
    `INSERT INTO public.${tableName} (${columns.join(', ')}) VALUES`
  ];

  records.forEach((rec, idx) => {
    const vals = columns.map(c => sqlVal(rec[c])).join(', ');
    const sep = idx === records.length - 1 ? '' : ',';
    sqlLines.push(`  (${vals})${sep}`);
  });

  sqlLines.push(`ON CONFLICT (ibge_code, reference_year) DO UPDATE SET`);
  sqlLines.push(
    updateCols.map(c => `  ${c} = EXCLUDED.${c}`).join(',\n') + ',\n  updated_at = NOW();'
  );

  fs.writeFileSync(outSql, sqlLines.join('\n'), 'utf8');
  console.log(`Script SQL gerado com sucesso em: ${path.resolve(outSql)}`);

  if (shouldUpload) {
    const supabaseUrl = process.env.VITE_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) {
      console.error('Para usar --upload, defina VITE_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no ambiente.');
      process.exit(1);
    }

    const supabase = createClient(supabaseUrl, serviceKey);
    const batchSize = 200;
    for (let i = 0; i < records.length; i += batchSize) {
      const batch = records.slice(i, i + batchSize);
      const { error } = await supabase
        .from(tableName)
        .upsert(batch, { onConflict: 'ibge_code,reference_year' });
      if (error) {
        console.error(`Erro no lote ${i}-${i + batch.length}:`, error.message);
        process.exit(1);
      }
      console.log(`Lote enviado: ${i + batch.length}/${records.length}`);
    }
    console.log('Upload concluído com sucesso no Supabase!');
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
