import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadLabFile } from '@/utils/LabFile.ts';

describe('файлы лабораторных', () => {
  const create = vi.fn(() => 'blob:download');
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
    expect(revoke).toHaveBeenCalledWith('blob:download');
  });
});
