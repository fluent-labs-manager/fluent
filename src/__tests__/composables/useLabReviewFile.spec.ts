import { effectScope, ref } from 'vue';
import type { EffectScope } from 'vue';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { useLabReviewFile } from '@/composables/useLabReviewFile.ts';
import { getLabAttemptFileStub } from '@/api/labs/LabsApi.ts';
import { createLabFilePreview, downloadLabFile } from '@/utils/LabFile.ts';
import type { LabFilePreview } from '@/utils/LabFile.ts';
import type { LabReview } from '@/api/labs/LabReview.dto.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';
import { labReviewFixture } from '../fixtures.ts';

vi.mock('@/api/labs/LabsApi.ts', () => ({ getLabAttemptFileStub: vi.fn() }));
vi.mock('@/utils/LabFile.ts', () => ({
  createLabFilePreview: vi.fn(),
  downloadLabFile: vi.fn(),
}));
let scope: EffectScope;
const dispose = vi.fn();
beforeEach(() => {
  scope = effectScope();
  vi.resetAllMocks();
  vi.mocked(getLabAttemptFileStub).mockResolvedValue(new Blob(['file']));
  vi.mocked(createLabFilePreview).mockResolvedValue({
    kind: 'pdf',
    url: 'blob:pdf',
    dispose,
  });
});
afterEach(() => {
  scope.stop();
});

function setup(): {
  source: ReturnType<typeof ref<LabReview | null>>;
  files: ReturnType<typeof useLabReviewFile>;
} {
  const source = ref<LabReview | null>(structuredClone(labReviewFixture));
  const files = scope.run(() => useLabReviewFile(source));
  if (files === undefined) {
    throw new Error('Inactive scope');
  }
  return { source, files };
}

describe('файл выбранной попытки', () => {
  it('закрытие просмотра освобождает URL', async () => {
    const { files } = setup();
    await files.openPreview();
    expect(getLabAttemptFileStub).toHaveBeenCalledWith(501);
    expect(files.preview.value).toMatchObject({ url: 'blob:pdf' });
    files.closePreview();
    expect(dispose).toHaveBeenCalledOnce();
    expect(files.isOpen.value).toBe(false);
  });
  it('смена попытки и размонтирование освобождают просмотр', async () => {
    const { source, files } = setup();
    await files.openPreview();
    source.value = null;
    expect(dispose).toHaveBeenCalledOnce();
    source.value = structuredClone(labReviewFixture);
    await files.openPreview();
    scope.stop();
    expect(dispose).toHaveBeenCalledTimes(2);
  });
  it('поздно созданный preview освобождается после закрытия', async () => {
    let finish: (value: LabFilePreview) => void = () => undefined;
    vi.mocked(createLabFilePreview).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { files } = setup();
    const request = files.openPreview();
    await vi.waitFor(() => {
      expect(createLabFilePreview).toHaveBeenCalled();
    });
    files.closePreview();
    finish({ kind: 'pdf', url: 'blob:old', dispose });
    await request;
    expect(dispose).toHaveBeenCalledOnce();
    expect(files.preview.value).toBeNull();
  });
  it('скачивание истории использует ID и имя той попытки', async () => {
    const { files } = setup();
    const old = structuredClone(labReviewFixture.attempt);
    old.id = 21;
    old.file = { name: 'old.pdf', size: 100 };
    await files.download(old);
    expect(getLabAttemptFileStub).toHaveBeenCalledWith(21);
    expect(downloadLabFile).toHaveBeenCalledWith(expect.any(Blob), 'old.pdf');
  });
  it('ошибка файла позволяет повторить запрос', async () => {
    vi.mocked(getLabAttemptFileStub).mockRejectedValueOnce(
      new ApiRequestError(503, 'Не удалось загрузить файл'),
    );
    const { files } = setup();
    await files.openPreview();
    expect(files.error.value).toBe('Не удалось загрузить файл');
    expect(files.busy.value).toBeNull();
    await files.openPreview();
    expect(files.error.value).toBeNull();
    expect(files.preview.value).not.toBeNull();
  });
  it('неподдерживаемый формат оставляет возможность скачивания', async () => {
    vi.mocked(createLabFilePreview).mockResolvedValue(null);
    const { files } = setup();
    await files.openPreview();
    expect(files.isOpen.value).toBe(true);
    expect(files.preview.value).toBeNull();
    await files.download();
    expect(downloadLabFile).toHaveBeenCalledOnce();
  });
});
