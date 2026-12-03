import { test, expect, type Page } from '@playwright/test';

import { dragAndDrop, menuLink } from './helpers.ts';

// список дисциплин — Select из PrimeVue: открываем его и выбираем пункт
async function chooseCourse(page: Page, title: string): Promise<void> {
  await page.getByRole('combobox', { name: 'Дисциплина' }).click();
  await page.getByRole('option', { name: title }).click();
}

test.describe('конструктор баллов', () => {
  test('с главной преподавателя открывает выбранную дисциплину', async ({
    page,
  }) => {
    await page.goto('/?role=teacher');
    await page
      .getByRole('main')
      .getByRole('link', { name: /Разработка веб-приложений/ })
      .first()
      .click();

    await expect(page).toHaveURL('/score-builder?course=1');
    await expect(
      page.getByRole('combobox', { name: 'Дисциплина' }),
    ).toContainText('Разработка веб-приложений');
    await expect(page.getByRole('checkbox', { name: /P3322/ })).toBeChecked();
  });

  test('преподаватель открывает конструктор из меню', async ({ page }) => {
    await page.goto('/?role=teacher');

    await menuLink(page, 'Конструктор баллов').click();

    await expect(page).toHaveURL('/score-builder');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Конструктор баллов',
    );
    await expect(menuLink(page, 'Конструктор баллов')).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('студента по прямой ссылке уводит на главную', async ({ page }) => {
    await page.goto('/score-builder?role=student');

    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Панель учебы',
    );
  });
});

test.describe('конструктор баллов: дисциплина и группы', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/score-builder?role=teacher');
  });

  test('сначала нужно выбрать дисциплину, после выбора отмечены все её группы', async ({
    page,
  }) => {
    await expect(
      page.getByText(
        'Выберите дисциплину — после этого появятся её группы и работы.',
      ),
    ).toBeVisible();
    await expect(page.getByRole('checkbox')).toHaveCount(0);

    await chooseCourse(page, 'Разработка веб-приложений');

    await expect(page.getByRole('checkbox', { name: /P3322/ })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: /P3323/ })).toBeChecked();
  });

  test('отметки групп сохраняются при возврате к дисциплине', async ({
    page,
  }) => {
    await chooseCourse(page, 'Разработка веб-приложений');
    await page.getByRole('checkbox', { name: /P3323/ }).uncheck();

    await chooseCourse(page, 'Технологии программирования');
    await expect(page.getByRole('checkbox')).toHaveCount(3);

    await chooseCourse(page, 'Разработка веб-приложений');
    await expect(page.getByRole('checkbox', { name: /P3322/ })).toBeChecked();
    await expect(
      page.getByRole('checkbox', { name: /P3323/ }),
    ).not.toBeChecked();
  });
});

test.describe('конструктор баллов: работы и разделы БАРС', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/score-builder?role=teacher');
    await chooseCourse(page, 'Разработка веб-приложений');
  });

  test('работу переносят в раздел через список у чипа', async ({ page }) => {
    const pool = page.getByRole('region', { name: 'Работы курса' });
    const labs = page.getByRole('region', {
      name: 'Лабораторные работы',
      exact: true,
    });
    await expect(page.getByText('Распределено 40 из 100')).toBeVisible();
    await expect(labs.getByText('40 из 50')).toBeVisible();

    await pool.getByRole('button', { name: 'ЛР5, 10 баллов' }).click();
    await page.getByRole('menuitem', { name: 'Лабораторные работы' }).click();

    await expect(
      labs.getByRole('button', { name: 'ЛР5, 10 баллов' }),
    ).toBeVisible();
    await expect(labs.getByText('50 из 50')).toBeVisible();
    await expect(
      pool.getByRole('button', { name: 'ЛР5, 10 баллов' }),
    ).toHaveCount(0);
    await expect(page.getByText('Распределено 50 из 100')).toBeVisible();
  });

  test('работу можно перетащить в раздел и обратно', async ({ page }) => {
    const pool = page.getByRole('region', { name: 'Работы курса' });
    const exam = page.getByRole('region', { name: 'Экзамен', exact: true });

    await dragAndDrop(
      page,
      pool.getByRole('button', { name: 'Экзамен, 20 баллов' }),
      exam,
    );

    await expect(
      exam.getByRole('button', { name: 'Экзамен, 20 баллов' }),
    ).toBeVisible();
    await expect(exam.getByText('20 из 20')).toBeVisible();

    await dragAndDrop(
      page,
      exam.getByRole('button', { name: 'Экзамен, 20 баллов' }),
      pool,
    );

    await expect(
      pool.getByRole('button', { name: 'Экзамен, 20 баллов' }),
    ).toBeVisible();
    await expect(exam.getByText('0 из 20')).toBeVisible();
  });
});

test.describe('конструктор баллов: редактирование работ', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/score-builder?role=teacher');
    await chooseCourse(page, 'Разработка веб-приложений');
  });

  test('преподаватель добавляет работу в «Работы курса»', async ({ page }) => {
    const pool = page.getByRole('region', { name: 'Работы курса' });

    await pool.getByRole('button', { name: 'Добавить работу' }).click();
    await pool.getByLabel('Название', { exact: true }).fill('ЛР6');
    await pool.getByLabel('Баллы', { exact: true }).fill('10');
    await pool.getByRole('button', { name: 'Добавить', exact: true }).click();

    await expect(
      pool.getByRole('button', { name: 'ЛР6, 10 баллов' }),
    ).toBeVisible();
  });

  test('занятое название не принимается', async ({ page }) => {
    const pool = page.getByRole('region', { name: 'Работы курса' });

    await pool.getByRole('button', { name: 'Добавить работу' }).click();
    await pool.getByLabel('Название', { exact: true }).fill('ЛР1');
    await pool.getByLabel('Баллы', { exact: true }).fill('10');
    await pool.getByRole('button', { name: 'Добавить', exact: true }).click();

    await expect(
      pool.getByText('Работа с таким названием уже есть'),
    ).toBeVisible();
  });

  test('баллы работы можно изменить, а работу — удалить', async ({ page }) => {
    const labs = page.getByRole('region', {
      name: 'Лабораторные работы',
      exact: true,
    });

    await labs.getByRole('button', { name: 'ЛР1, 10 баллов' }).click();
    await page.getByRole('menuitem', { name: 'Изменить баллы' }).click();
    await labs.getByLabel('ЛР1', { exact: true }).fill('15');
    await labs.getByRole('button', { name: 'Сохранить баллы' }).click();

    await expect(
      labs.getByRole('button', { name: 'ЛР1, 15 баллов' }),
    ).toBeVisible();
    await expect(labs.getByText('45 из 50')).toBeVisible();

    await labs.getByRole('button', { name: 'ЛР2, 10 баллов' }).click();
    await page.getByRole('menuitem', { name: 'Удалить работу' }).click();

    await expect(labs.getByRole('button', { name: /ЛР2/ })).toHaveCount(0);
    await expect(labs.getByText('35 из 50')).toBeVisible();
    await expect(page.getByText('Распределено 35 из 100')).toBeVisible();
  });
});

test.describe('конструктор баллов: предпросмотр ведомости', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/score-builder?role=teacher');
    await chooseCourse(page, 'Разработка веб-приложений');
  });

  test('по вкладке на группу, в таблице студенты и разложенные работы', async ({
    page,
  }) => {
    const preview = page.getByRole('region', {
      name: 'Предпросмотр ведомости',
    });
    // таблицу называет подпись группы над ней
    const table = preview.getByRole('table', {
      name: 'Группа P3322 · 6 студентов',
    });

    await expect(preview.getByRole('tab')).toHaveText(['P3322', 'P3323']);
    await expect(
      table.getByRole('columnheader', { name: 'Лабораторные работы' }),
    ).toBeVisible();
    await expect(table.getByRole('rowheader')).toHaveCount(6);

    await preview.getByRole('tab', { name: 'P3323' }).click();

    const secondTable = preview.getByRole('table', {
      name: 'Группа P3323 · 5 студентов',
    });
    await expect(secondTable.getByRole('rowheader')).toHaveCount(5);
  });

  test('работа, перенесённая в раздел, становится колонкой', async ({
    page,
  }) => {
    const table = page
      .getByRole('region', { name: 'Предпросмотр ведомости' })
      .getByRole('table');
    await expect(
      table.getByRole('columnheader', { name: /^Экзамен/ }),
    ).toHaveCount(0);

    await page
      .getByRole('region', { name: 'Работы курса' })
      .getByRole('button', { name: 'Экзамен, 20 баллов' })
      .click();
    await page.getByRole('menuitem', { name: 'Экзамен' }).click();

    await expect(
      table.getByRole('columnheader', { name: 'Экзамен из 20' }),
    ).toBeVisible();
  });

  test('снятая группа пропадает из вкладок', async ({ page }) => {
    await page.getByRole('checkbox', { name: /P3322/ }).uncheck();

    await expect(
      page
        .getByRole('region', { name: 'Предпросмотр ведомости' })
        .getByRole('tab'),
    ).toHaveText(['P3323']);
  });
});

test.describe('конструктор баллов: заглушки Google-таблицы', () => {
  test('импорт, экспорт и создание вкладок неактивны и подписаны', async ({
    page,
  }) => {
    await page.goto('/score-builder?role=teacher');
    await chooseCourse(page, 'Разработка веб-приложений');

    const importCard = page.getByRole('region', {
      name: 'Импорт Google-таблицы',
    });
    const exportCard = page.getByRole('region', {
      name: 'Экспорт Google-таблицы',
    });

    await expect(
      importCard.getByRole('button', { name: 'Импортировать таблицу' }),
    ).toBeDisabled();
    await expect(
      importCard.getByRole('textbox', { name: 'Ссылка на Google-таблицу' }),
    ).toBeDisabled();
    await expect(
      exportCard.getByRole('button', { name: 'Экспортировать таблицу' }),
    ).toBeDisabled();
    await expect(
      exportCard.getByRole('button', { name: 'Создать вкладки по группам' }),
    ).toBeDisabled();
    await expect(importCard.getByText('Скоро будет доступно')).toBeVisible();
    await expect(exportCard.getByText('Скоро будет доступно')).toBeVisible();
  });
});

test.describe('конструктор баллов: узкий экран', () => {
  test.beforeEach(async ({ page }) => {
    // ширина, при которой рядом с боковым меню остаётся узкая колонка
    await page.setViewportSize({ width: 760, height: 900 });
    await page.goto('/score-builder?role=teacher');
    await chooseCourse(page, 'Разработка веб-приложений');
    await expect(
      page.getByRole('region', { name: 'Предпросмотр ведомости' }),
    ).toBeVisible();
  });

  test('у страницы нет горизонтальной прокрутки, таблица прокручивается в своём блоке', async ({
    page,
  }) => {
    const hasPageScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasPageScroll).toBe(false);

    const scroll = page.getByRole('region', {
      name: 'Группа P3322 · 6 студентов',
    });
    const isScrollable = await scroll.evaluate(
      (element) => element.scrollWidth > element.clientWidth,
    );
    expect(isScrollable).toBe(true);
  });

  test('при прокрутке таблицы подпись группы и колонка ФИО остаются на месте', async ({
    page,
  }) => {
    const caption = page.getByText('Группа P3322 · 6 студентов');
    const scroll = page.getByRole('region', {
      name: 'Группа P3322 · 6 студентов',
    });
    const firstName = scroll.getByRole('rowheader').first();
    const captionBefore = await caption.boundingBox();
    const scrollBox = await scroll.boundingBox();

    await scroll.evaluate((element) => {
      element.scrollLeft = element.scrollWidth;
    });

    expect((await caption.boundingBox())?.x).toBe(captionBefore?.x);
    expect((await firstName.boundingBox())?.x).toBe(scrollBox?.x);
  });

  test('меню чипа не выводит страницу за край экрана', async ({ page }) => {
    const pool = page.getByRole('region', { name: 'Работы курса' });

    await pool
      .getByRole('button', { name: 'Активность на занятиях, 10 баллов' })
      .click();
    await expect(page.getByRole('menu')).toBeVisible();

    const hasPageScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasPageScroll).toBe(false);
  });
});
