import type { ChangeType } from '../../shared/types';

export interface DetectedChange {
  source_system: string;
  field_or_column: string;
  change_summary: string;
  classification: ChangeType;
  classification_reasoning: string;
}

export function detectChange(input: {
  title?: string;
  source_system: string;
  field_or_column?: string;
  change_diff: string;
  change_type_hint?: ChangeType;
}): DetectedChange {
  const diff = input.change_diff.trim();
  const lower = diff.toLowerCase();

  // Extract field/column if omitted
  let field = input.field_or_column?.trim() || '';
  if (!field) {
    const backtickMatch = diff.match(/`([a-zA-Z0-9_]+)`/);
    const sqlColMatch = diff.match(/(?:alter\s+column|rename\s+column|drop\s+column|add\s+column|column)\s+([a-zA-Z0-9_]+)/i);
    const jsonKeyMatch = diff.match(/"([a-zA-Z0-9_]+)"\s*:/);
    const fieldPhraseMatch = diff.match(/field\s+([a-zA-Z0-9_]+)/i);
    field =
      backtickMatch?.[1] ||
      sqlColMatch?.[1] ||
      fieldPhraseMatch?.[1] ||
      jsonKeyMatch?.[1] ||
      'unknown';
  }

  // Classify change type
  let classification: ChangeType = input.change_type_hint ?? 'api_field_change';
  let reasoning = '';

  if (input.change_type_hint) {
    reasoning = `Classification set to ${input.change_type_hint} from change metadata.`;
  } else if (
    lower.includes('avro') ||
    lower.includes('parquet') ||
    lower.includes('protobuf') ||
    lower.includes('kafka') ||
    lower.includes('schedule') ||
    lower.includes('cron') ||
    lower.includes('serialization')
  ) {
    classification = 'pipeline_schedule_or_format_change';
    reasoning = 'Detected streaming/batch serialization format or pipeline schedule change keywords.';
  } else if (
    lower.includes('not null') ||
    lower.includes('nullable') ||
    lower.includes('drop not null') ||
    lower.includes('set not null') ||
    lower.includes('optional')
  ) {
    classification = 'nullability_change';
    reasoning = 'Detected nullability constraint modification (NULLABLE / NOT NULL / optional).';
  } else if (
    lower.includes('enum') ||
    lower.includes('status') ||
    lower.includes('refund_pending') ||
    lower.includes('allowed values')
  ) {
    classification = 'enum_change';
    reasoning = 'Detected enumeration value addition, removal, or state transition modification.';
  } else if (
    lower.includes('rename column') ||
    lower.includes('drop column') ||
    lower.includes('renamed') ||
    lower.includes('removed field') ||
    lower.includes('deprecated')
  ) {
    classification = 'column_rename_or_drop';
    reasoning = 'Detected column/field rename or removal that breaks name-bound readers.';
  } else if (
    input.source_system.endsWith('-api') ||
    lower.includes('response field') ||
    lower.includes('api') ||
    lower.includes('json') ||
    lower.includes('payload')
  ) {
    classification = 'api_field_change';
    reasoning = 'Detected REST/JSON API contract payload or field shape modification.';
  } else if (
    lower.includes('type') ||
    lower.includes('int') ||
    lower.includes('string') ||
    lower.includes('varchar') ||
    lower.includes('bigint') ||
    lower.includes('numeric') ||
    lower.includes('decimal') ||
    lower.includes('timestamp') ||
    lower.includes('timezone') ||
    lower.includes('utc')
  ) {
    classification = 'column_type_change';
    reasoning = 'Detected database column data type, precision, or temporal semantics change.';
  } else {
    classification = input.source_system.endsWith('_db') ? 'column_type_change' : 'api_field_change';
    reasoning = `Inferred ${classification} from source system (${input.source_system}) and diff structure.`;
  }

  const summary =
    input.title?.trim() ||
    `${input.source_system} (${field}): ${diff.split('\n')[0].slice(0, 120)}`;

  return {
    source_system: input.source_system.trim(),
    field_or_column: field,
    change_summary: summary,
    classification,
    classification_reasoning: reasoning,
  };
}
