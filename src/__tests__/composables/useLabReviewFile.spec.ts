import { effectScope, ref } from 'vue';
import type { EffectScope } from 'vue';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { useLabReviewFile } from '@/composables/useLabReviewFile.ts';
import { getLabAttemptFileStub } from '@/api/labs/LabsApi.ts';
import { downloadLabFile } from '@/utils/LabFile.ts';
import type { LabReview } from '@/api/labs/LabReview.dto.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';
import { labReviewFixture } from '../fixtures.ts';

vi.mock('@/api/labs/LabsApi.ts', () => ({ getLabAttemptFileStub: vi.fn() }));
vi.mock('@/utils/LabFile.ts', () => ({
  downloadLabFile: vi.fn(),
}));
let scope: EffectScope;
beforeEach(() => {
  scope = effectScope();
  vi.resetAllMocks();
  vi.mocked(getLabAttemptFileStub).mockResolvedValue(new Blob(['file']));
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
  it('не запускает второе скачивание до завершения первого', async () => {
    const { files } = setup();
    const request = files.download();
    expect(files.isDownloading.value).toBe(true);
    await files.download();
    await request;
    expect(getLabAttemptFileStub).toHaveBeenCalledOnce();
    expect(downloadLabFile).toHaveBeenCalledOnce();
    expect(files.isDownloading.value).toBe(false);
  });
  it('игнорирует ответ после смены попытки', async () => {
    const { source, files } = setup();
    const request = files.download();
    source.value = null;
    await request;
    expect(downloadLabFile).not.toHaveBeenCalled();
    expect(files.isDownloading.value).toBe(false);
  });
  it('не скачивает файл после размонтирования', async () => {
    const { files } = setup();
    const request = files.download();
    scope.stop();
    await request;
    expect(downloadLabFile).not.toHaveBeenCalled();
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
    await files.download();
    expect(files.error.value).toBe('Не удалось загрузить файл');
    expect(files.isDownloading.value).toBe(false);
    await files.download();
    expect(files.error.value).toBeNull();
    expect(downloadLabFile).toHaveBeenCalledOnce();
  });
  it('не запрашивает файл у попытки только со ссылкой', async () => {
    const { files } = setup();
    await files.download({
      ...labReviewFixture.attempt,
      file: null,
      links: ['https://example.com/'],
    });
    expect(files.error.value).toBe('Файл не приложен');
    expect(getLabAttemptFileStub).not.toHaveBeenCalled();
  });
});
