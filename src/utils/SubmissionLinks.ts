export function normalizeSubmissionLinks(values: readonly string[]): string[] {
  return [
    ...new Set(
      values
        .map((value) => value.trim())
        .filter((value) => value !== '')
        .map((value) => {
          let url: URL;
          try {
            url = new URL(value);
          } catch {
            throw new Error(
              'Укажите полные ссылки, начинающиеся с https:// или http://',
            );
          }
          if (url.protocol !== 'https:' && url.protocol !== 'http:') {
            throw new Error('Допустимы только ссылки https:// или http://');
          }
          return url.href;
        }),
    ),
  ];
}
