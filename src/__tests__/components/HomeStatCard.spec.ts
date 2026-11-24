import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import HomeStatCard from '@/components/HomeStatCard.vue';

describe('HomeStatCard', () => {
  it('показывает переданную запись', () => {
    const wrapper = mount(HomeStatCard, {
      props: {
        label: 'Успеваемость',
        value: '4,85/5,0',
        note: 'Средний балл за семестр',
      },
    });
    expect(wrapper.get('h3').text()).toBe('Успеваемость');
  });
  it('показывает переданное значение', () => {
    const wrapper = mount(HomeStatCard, {
      props: {
        label: 'Успеваемость',
        value: '4,85/5,0',
        note: 'Средний балл за семестр',
      },
    });
    expect(wrapper.get('strong').text()).toBe('4,85/5,0');
  });
  it('показывает пояснения', () => {
    const wrapper = mount(HomeStatCard, {
      props: {
        label: 'Успеваемость',
        value: '4,85/5,0',
        note: 'Средний балл за семестр',
      },
    });
    expect(wrapper.get('p').text()).toBe('Средний балл за семестр');
  });
  it('показывает нулевое значение', () => {
    const wrapper = mount(HomeStatCard, {
      props: {
        label: 'Успеваемость',
        value: 0,
        note: 'Средний балл за семестр',
      },
    });
    expect(wrapper.get('strong').text()).toBe('0');
  });
  it('добавляет класс urgent', () => {
    const wrapper = mount(HomeStatCard, {
      props: {
        label: 'Успеваемость',
        value: '4,85/5,0',
        note: 'Средний балл за семестр',
        tone: 'urgent',
      },
    });
    expect(wrapper.get('strong').classes()).toContain(
      'home-stat-card__value--urgent',
    );
  });
  it('добавляет класс success', () => {
    const wrapper = mount(HomeStatCard, {
      props: {
        label: 'Успеваемость',
        value: '4,85/5,0',
        note: 'Средний балл за семестр',
        tone: 'success',
      },
    });
    expect(wrapper.get('strong').classes()).toContain(
      'home-stat-card__value--success',
    );
  });
  it('не добавляет классы без указания тона', () => {
    const wrapper = mount(HomeStatCard, {
      props: {
        label: 'Успеваемость',
        value: '4,85/5,0',
        note: 'Средний балл за семестр',
      },
    });
    expect(wrapper.get('strong').classes()).not.toContain(
      'home-stat-card__value--success',
    );
    expect(wrapper.get('strong').classes()).not.toContain(
      'home-stat-card__value--urgent',
    );
  });
  it('изменяет класс при изменении тона', async () => {
    const wrapper = mount(HomeStatCard, {
      props: {
        label: 'Успеваемость',
        value: '4,85/5,0',
        note: 'Средний балл за семестр',
        tone: 'urgent',
      },
    });
    await wrapper.setProps({ tone: 'success' });
    expect(wrapper.get('strong').classes()).toContain(
      'home-stat-card__value--success',
    );
    expect(wrapper.get('strong').classes()).not.toContain(
      'home-stat-card__value--urgent',
    );
  });
});
