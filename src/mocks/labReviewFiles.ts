import type { StudentLab } from '@/mocks/labReviewStore.ts';

// ArrayBuffer переносим между движками; API восстанавливает независимый Blob.
export interface StoredLabFile {
  bytes: ArrayBuffer;
  type: string;
}

// Небольшой настоящий PDF для начальных фикстур (не файл пользователя).
function fixturePdf(): string {
  const stream = 'BT /F1 12 Tf 40 100 Td (Fluent demo lab report) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 150] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${String(stream.length)} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(pdf.length);
    pdf += `${String(index + 1)} 0 obj\n${object}\nendobj\n`;
  }
  const start = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n`;
  pdf += offsets
    .slice(1)
    .map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`)
    .join('');
  return `${pdf}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${String(start)}\n%%EOF\n`;
}

export function createLabReviewFiles(
  records: StudentLab[],
): Map<number, StoredLabFile> {
  const files = new Map<number, StoredLabFile>();
  for (const record of records) {
    for (const attempt of record.attempts) {
      if (attempt.file === null) {
        continue;
      }
      const notebook = attempt.file.name.endsWith('.ipynb');
      const content = notebook
        ? '{"cells":[],"metadata":{},"nbformat":4,"nbformat_minor":5}\n'
        : fixturePdf();
      const padding = ' '.repeat(
        Math.max(0, attempt.file.size - content.length),
      );
      const file: StoredLabFile = {
        bytes: new TextEncoder().encode(content + padding).buffer,
        type: notebook ? 'application/x-ipynb+json' : 'application/pdf',
      };
      attempt.file.size = file.bytes.byteLength;
      files.set(attempt.id, file);
    }
  }
  return files;
}
