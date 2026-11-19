import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLabFilePreview, downloadLabFile } from '@/utils/LabFile.ts';

describe('файлы лабораторных', () => {
  const create = vi.fn(() => 'blob:preview');
  const revoke = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    create.mockClear();
    revoke.mockClear();
    vi.stubGlobal('URL', { createObjectURL: create, revokeObjectURL: revoke });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('PDF получает object URL и освобождает его при закрытии просмотра', async () => {
    const preview = await createLabFilePreview(
      new Blob(['%PDF'], { type: 'application/pdf' }),
      'report.pdf',
    );
    expect(preview).toMatchObject({ kind: 'pdf', url: 'blob:preview' });
    preview?.dispose();
    expect(revoke).toHaveBeenCalledWith('blob:preview');
  });

  it('код возвращается текстом, даже если содержит HTML', async () => {
    const text = '<script>alert(1)</script>';
    const file = Object.assign(new Blob(), {
      text: (): Promise<string> => Promise.resolve(text),
    });
    const preview = await createLabFilePreview(file, 'solution.py');
    expect(preview).toMatchObject({ kind: 'text', text });
    expect(create).not.toHaveBeenCalled();
  });

  it('ZIP и HTML не открываются как активное содержимое', async () => {
    expect(await createLabFilePreview(new Blob(), 'archive.zip')).toBeNull();
    expect(await createLabFilePreview(new Blob(), 'page.html')).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it('скачивание использует исходный Blob и имя и освобождает URL', () => {
    const file = new Blob(['unchanged bytes']);
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement): void {
        expect(this.download).toBe('solution.zip');
      });
    downloadLabFile(file, 'solution.zip');
    expect(create).toHaveBeenCalledWith(file);
    expect(click).toHaveBeenCalledOnce();
    expect(document.querySelector('a[download]')).toBeNull();
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith('blob:preview');
  });
});
