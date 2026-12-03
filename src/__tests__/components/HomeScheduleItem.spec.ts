import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import HomeScheduleItem from '@/components/HomeScheduleItem.vue';

const lesson = {
  time: '10:00 — 11:30',
  title: 'Веб программирование',
  room: 'Аудитория 3210',
  type: 'Лекция',
};

describe('HomeScheduleItem', () => {
  it('показывает время занятия', () => {
    const wrapper = mount(HomeScheduleItem, { props: lesson });
    expect(wrapper.get('.home-schedule-item__time').text()).toBe(lesson.time);
  });

  it('показывает название дисциплины', () => {
    const wrapper = mount(HomeScheduleItem, { props: lesson });
    expect(wrapper.get('h3').text()).toBe(lesson.title);
  });

  it('показывает аудиторию', () => {
    const wrapper = mount(HomeScheduleItem, { props: lesson });
    expect(wrapper.get('.home-schedule-item__room').text()).toBe(lesson.room);
  });

  it('показывает тип занятия', () => {
    const wrapper = mount(HomeScheduleItem, { props: lesson });
    expect(wrapper.get('.home-schedule-item__type').text()).toBe(lesson.type);
  });

  it('обновляет данные при смене занятия', async () => {
    const wrapper = mount(HomeScheduleItem, { props: lesson });
    await wrapper.setProps({
      time: '11:40 — 13:10',
      title: 'Нейроинформатика',
      room: 'Компьютерный класс 2428',
      type: 'Рубежная работа',
    });

    expect(wrapper.get('.home-schedule-item__time').text()).toBe(
      '11:40 — 13:10',
    );
    expect(wrapper.get('h3').text()).toBe('Нейроинформатика');
    expect(wrapper.get('.home-schedule-item__room').text()).toBe(
      'Компьютерный класс 2428',
    );
    expect(wrapper.get('.home-schedule-item__type').text()).toBe(
      'Рубежная работа',
    );
  });
});
