import {
  computed,
  getCurrentScope,
  onScopeDispose,
  ref,
  toValue,
  watch,
} from 'vue';
import type { ComputedRef, MaybeRefOrGetter, Ref } from 'vue';
import { getReviewHistoryStub } from '@/api/labs/LabsApi.ts';
import type { ReviewHistoryItem } from '@/api/labs/ReviewHistory.dto.ts';
import { useRefreshOnFocus } from '@/composables/useRefreshOnFocus.ts';
import { ApiRequestError } from '@/utils/ApiResolver.ts';
interface UseReviewHistoryResult {
  history: Ref<ReviewHistoryItem[]>;
  filteredHistory: ComputedRef<ReviewHistoryItem[]>;
  search: Ref<string>;
  isLoading: Ref<boolean>;
  error: Ref<string | null>;
  reload: () => Promise<void>;
}
export function useReviewHistory(
  enabled: MaybeRefOrGetter<boolean> = true,
): UseReviewHistoryResult {
  const history = ref<ReviewHistoryItem[]>([]);
  const search = ref('');
  const isLoading = ref(false);
  const error = ref<string | null>(null);
  let generation = 0;
  const filteredHistory = computed(() => {
    const query = search.value.toLocaleLowerCase('ru').replace(/ё/g, 'е');
    const labPattern = /(?:лр|лабораторная(?:\s+работа)?)\s*№?\s*(\d+)/;
    const labMatch = labPattern.exec(query);
    const labNumber = labMatch === null ? null : Number(labMatch[1]);
    const terms = query
      .replace(labPattern, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    return history.value.filter((item) => {
      const text = [
        item.studentName,
        item.studentGroup,
        item.courseTitle,
        item.labTitle,
        'ЛР',
        'Лабораторная работа',
        item.labNumber,
      ]
        .join(' ')
        .toLocaleLowerCase('ru')
        .replace(/ё/g, 'е');
      return (
        (labNumber === null || item.labNumber === labNumber) &&
        terms.every((term) => text.includes(term))
      );
    });
  });
  async function reload(): Promise<void> {
    if (!toValue(enabled)) {
      return;
    }
    const request = ++generation;
    isLoading.value = true;
    error.value = null;
    try {
      const result = await getReviewHistoryStub();
      if (request === generation) {
        history.value = result;
      }
    } catch (reason) {
      if (request === generation) {
        history.value = [];
        error.value =
          reason instanceof ApiRequestError
            ? reason.message
            : 'Не удалось загрузить историю';
      }
    } finally {
      if (request === generation) {
        isLoading.value = false;
      }
    }
  }
  watch(
    () => toValue(enabled),
    (value) => {
      if (value) {
        void reload();
      } else {
        generation += 1;
        history.value = [];
        search.value = '';
        error.value = null;
        isLoading.value = false;
      }
    },
    { immediate: true },
  );
  useRefreshOnFocus(reload, enabled);
  if (getCurrentScope() !== undefined) {
    onScopeDispose(() => {
      generation += 1;
    });
  }
  return { history, filteredHistory, search, isLoading, error, reload };
}
