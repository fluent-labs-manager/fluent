import { effectScope, nextTick, ref } from 'vue';
import type { EffectScope } from 'vue';
import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRefreshOnFocus } from '@/composables/useRefreshOnFocus.ts';
import { useSemesters } from '@/composables/useSemesters.ts';
import { useLabSubmission } from '@/composables/useLabSubmission.ts';
import { getSemestersStub } from '@/api/semesters/SemestersApi.ts';
import { getLabSubmissionStub } from '@/api/labs/LabsApi.ts';
import type { LabSubmission } from '@/api/labs/LabSubmission.dto.ts';
import { labSubmissionFixture, semestersFixture } from '../fixtures.ts';

vi.mock('@/api/semesters/SemestersApi.ts', () => ({
  getSemestersStub: vi.fn(),
}));
vi.mock('@/api/labs/LabsApi.ts', () => ({ getLabSubmissionStub: vi.fn() }));
let scope: EffectScope;
beforeEach(() => {
  scope = effectScope();
  vi.resetAllMocks();
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
});
afterEach(() => {
  scope.stop();
  vi.restoreAllMocks();
});

describe('обновление прогресса при возвращении', () => {
  it('объединяет focus и visibilitychange и снимает обработчики при размонтировании', async () => {
    const reload = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    scope.run(() => {
      useRefreshOnFocus(reload);
    });
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    await flushPromises();
    expect(reload).toHaveBeenCalledOnce();
    scope.stop();
    window.dispatchEvent(new Event('focus'));
    await flushPromises();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('не обновляет скрытую вкладку и отключённый источник', async () => {
    const reload = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const enabled = ref(false);
    scope.run(() => {
      useRefreshOnFocus(reload, enabled);
    });
    window.dispatchEvent(new Event('focus'));
    await flushPromises();
    expect(reload).not.toHaveBeenCalled();
    enabled.value = true;
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    window.dispatchEvent(new Event('focus'));
    await flushPromises();
    expect(reload).not.toHaveBeenCalled();
  });

  it('потеря роли игнорирует позднюю сводку семестров', async () => {
    let finish: (value: typeof semestersFixture) => void = () => undefined;
    vi.mocked(getSemestersStub).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const enabled = ref(true);
    const result = scope.run(() => useSemesters(enabled));
    if (result === undefined) {
      throw new Error('Inactive scope');
    }
    enabled.value = false;
    await nextTick();
    finish(structuredClone(semestersFixture));
    await flushPromises();
    expect(result.semesters.value).toEqual([]);
    expect(result.isLoading.value).toBe(false);
  });

  it('фоновое обновление не прячет форму и не перезаписывает результат отправки', async () => {
    vi.mocked(getLabSubmissionStub).mockResolvedValueOnce(
      structuredClone(labSubmissionFixture),
    );
    let finish: (value: LabSubmission) => void = () => undefined;
    const result = scope.run(() => useLabSubmission(11, 2));
    if (result === undefined) {
      throw new Error('Inactive scope');
    }
    await flushPromises();
    vi.mocked(getLabSubmissionStub).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    window.dispatchEvent(new Event('focus'));
    await flushPromises();
    expect(result.isLoading.value).toBe(false);
    const sent = structuredClone(labSubmissionFixture);
    sent.lab = {
      ...sent.lab,
      variant: 42,
      status: 'pending-review',
      submittedAt: sent.lab.deadline,
    };
    result.applySubmission(sent);
    finish(structuredClone(labSubmissionFixture));
    await flushPromises();
    expect(result.submission.value?.lab.status).toBe('pending-review');
  });

  it('во время загрузки файла не запускает фоновое перечитывание работы', async () => {
    vi.mocked(getLabSubmissionStub).mockResolvedValue(
      structuredClone(labSubmissionFixture),
    );
    const enabled = ref(false);
    scope.run(() => useLabSubmission(11, 2, enabled));
    await flushPromises();
    expect(getLabSubmissionStub).toHaveBeenCalledOnce();
    window.dispatchEvent(new Event('focus'));
    await flushPromises();
    expect(getLabSubmissionStub).toHaveBeenCalledOnce();
  });
});
