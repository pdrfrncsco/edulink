import {
  normalizeHeaderKey,
  type CsvAnalysisResult,
  type CsvImportStats,
  type CsvParsedRow,
  type CsvRowIssue,
  type NormalizedRole,
} from './csvParser';

export interface ExcelDryRunStats extends CsvImportStats {
  headers?: string[];
  role_counts?: { student: number; teacher: number; staff: number };
  preview_rows?: {
    line_number: number;
    full_name: string;
    bi_or_id: string;
    role: NormalizedRole;
    role_raw: string;
    grade_class: string;
    academic_year: string;
    phone: string;
    personal_email: string;
  }[];
}

const NAME_HEADER_KEYS = new Set(['nome_completo', 'nome', 'estudante', 'aluno', 'professor']);

/** Converts backend `.xlsx` dry-run stats into the shared `CsvAnalysisResult` UI model. */
export function buildExcelAnalysisResult(file: File, stats: ExcelDryRunStats): CsvAnalysisResult {
  const headers = stats.headers || [];
  const normalizedHeaders = headers.map(normalizeHeaderKey);
  const hasNameColumn = normalizedHeaders.some((h) => NAME_HEADER_KEYS.has(h));
  const issues: CsvRowIssue[] = [];
  const skippedErrorRows: CsvParsedRow[] = [];

  (stats.errors || []).forEach((errMsg, idx) => {
    const lineMatch = /^Linha\s+(\d+):/i.exec(errMsg);
    const lineNumber = lineMatch ? Number(lineMatch[1]) : idx + 2;
    const issue: CsvRowIssue = {
      id: `xlsx-err-${lineNumber}-${idx}`,
      lineNumber,
      severity: 'error',
      fieldLabel: 'Nome completo',
      displayName: `Linha ${lineNumber}`,
      biOrId: '',
      message: errMsg,
    };
    issues.push(issue);
    skippedErrorRows.push({
      lineNumber,
      fullName: '',
      biOrId: '',
      roleRaw: '',
      role: 'STUDENT',
      gradeClass: 'Geral',
      academicYear: '',
      phone: '',
      personalEmail: '',
      issues: [issue],
      willSkip: true,
    });
  });

  const validRows: CsvParsedRow[] = (stats.preview_rows || []).map((r) => {
    const rowIssues: CsvRowIssue[] = [];
    if (!r.bi_or_id) {
      const warn: CsvRowIssue = {
        id: `xlsx-warn-${r.line_number}-bi`,
        lineNumber: r.line_number,
        severity: 'warning',
        fieldLabel: 'BI / Processo',
        displayName: r.full_name,
        biOrId: '',
        message: 'Sem BI/Processo; será atribuído um código provisório automático.',
      };
      rowIssues.push(warn);
      issues.push(warn);
    }
    return {
      lineNumber: r.line_number,
      fullName: r.full_name,
      biOrId: r.bi_or_id,
      roleRaw: r.role_raw,
      role: r.role,
      gradeClass: r.grade_class,
      academicYear: r.academic_year,
      phone: r.phone,
      personalEmail: r.personal_email,
      issues: rowIssues,
      willSkip: false,
    };
  });

  let structureError: string | null = null;
  if (stats.total_rows === 0) {
    structureError =
      'A folha Excel selecionada não contém linhas de dados. Utilize o modelo .xlsx acima.';
  } else if (!hasNameColumn) {
    structureError =
      'Falta a coluna obrigatória com o nome (nome_completo, nome, estudante, aluno ou professor).';
  }

  return {
    fileName: file.name,
    fileSizeBytes: file.size,
    encoding: 'UTF-8',
    delimiter: ';',
    headers,
    hasNameColumn,
    structureError,
    structureHints: [],
    totalDataRows: stats.total_rows,
    validRows,
    skippedErrorRows,
    warningRowsCount: validRows.filter((r) => r.issues.length > 0).length,
    duplicateBiCount: 0,
    roleCounts: stats.role_counts || { student: 0, teacher: 0, staff: 0 },
    issues,
  };
}
