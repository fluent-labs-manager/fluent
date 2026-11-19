export type LabFilePreview =
  | { kind: 'pdf'; url: string; dispose: () => void }
  | { kind: 'text'; text: string; dispose: () => void };

// Текст возвращается данными: отображать интерполяцией Vue, без v-html.
// Неподдерживаемые форматы (включая ZIP и HTML) доступны для скачивания.
export async function createLabFilePreview(
  file: Blob,
  name: string,
): Promise<LabFilePreview | null> {
  const extension = name.split('.').pop()?.toLowerCase();
  if (extension === 'pdf' && file.type === 'application/pdf') {
    const url = URL.createObjectURL(file);
    return {
      kind: 'pdf',
      url,
      dispose: (): void => {
        URL.revokeObjectURL(url);
      },
    };
  }
  if (
    extension !== undefined &&
    ['py', 'java', 'ipynb', 'txt', 'json', 'md', 'csv'].includes(extension)
  ) {
    return { kind: 'text', text: await file.text(), dispose: () => undefined };
  }
  return null;
}

export function downloadLabFile(file: Blob, name: string): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    // Даём браузеру начать скачивание, затем освобождаем Blob URL.
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }
}
