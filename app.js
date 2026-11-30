/* ==========================================================================
   Интерактив: модель процесса, артефакты, меню.
   Без зависимостей. Всё работает и без JS: вкладки в разметке показывают первый
   артефакт, схема — As-Is, описание шага 1 — статичный текст в HTML.
   ========================================================================== */
(() => {
  'use strict'

  /* ---------- данные модели процесса ---------- */

  const STEPS = [
    {
      title: 'Заявка приходит в мессенджер',
      defect:
        'Формат произвольный: часть позиций теряется в переписке, приём заказа никто не подтверждает, истории заявки нет.',
      req:
        'Система принимает заказ только из справочника номенклатуры, с количеством и адресом доставки. Магазин получает подтверждение с номером заказа автоматически.',
      metric:
        'Доля заказов, принятых без ручного ввода. As-Is — 0 %, целевое — 80 %.',
      artifact: 'US-04 · подтверждение приёма заказа',
      defectFree: false,
    },
    {
      title: 'Менеджер вручную переносит заказ в учётную систему',
      defect:
        'Перенос — это повторный ввод. Ошибка в количестве или упаковке обнаруживается на сборке, когда машина уже загружена.',
      req:
        'Если заказ оформлен в портале, отдельный ввод в учётную систему не выполняется: заказ создаётся в ней сразу и с теми же позициями.',
      metric:
        'Число расхождений «заявка ↔ документ» на 100 заказов. As-Is — ≈12, целевое — 0.',
      artifact: 'SRS FR-02 · единый источник заказа',
      defectFree: false,
    },
    {
      title: 'Остаток смотрит кладовщик отдельно',
      defect:
        'Остаток проверяется не в момент заказа, а при сборке. Магазин узнаёт об отсутствии через день, а склад — по звонку.',
      req:
        'При сохранении заказа система резервирует остаток и показывает по позиции одно из трёх: резерв, под заказ с датой, нет в наличии.',
      metric:
        'Доля заказов, отгруженных полностью с первой сборки. As-Is — 74 %, целевое — 95 %.',
      artifact: 'US-07 · резерв при оформлении',
      defectFree: false,
    },
    {
      title: 'Скидку и отсрочку согласуют в переписке',
      defect:
        'Решение по условиям нигде не фиксируется: нет ни причины, ни ответственного, ни срока. Спор с магазином разбирается по памяти.',
      req:
        'Превышение лимита или минимальной партии переводит заказ в статус «на согласовании» с контекстом: сумма, лимит, история точки. Решение и причина сохраняются.',
      metric:
        'Среднее время согласования. As-Is — 6 ч, целевое — 4 рабочих часа с эскалацией.',
      artifact: 'UC-02 · заказ сверх лимита',
      defectFree: false,
    },
    {
      title: 'Сборка идёт по бумажному листу',
      defect:
        'Бумажный лист не связан с заказом: правки на складе не попадают в систему, магазин получает не то, что подтверждал.',
      req:
        'Сборщик работает по электронной задаче, каждая замена позиции требует сканирования и причины; изменения сразу видны магазину и в заказе.',
      metric:
        'Доля заказов с заменой без согласования. As-Is — 8 %, целевое — 0.',
      artifact: 'NFR-03 · журнал изменений заказа',
      defectFree: false,
    },
    {
      title: 'ТТН и счёт готовит бухгалтерия',
      defect:
        'Документы формируются вручную из подтверждённого заказа — ещё один повторный ввод с теми же рисками.',
      req:
        'ТТН и счёт формируются из подтверждённого заказа; реквизиты берутся из карточки точки, ручное заполнение не требуется.',
      metric:
        'Число возвратов документов на исправление за месяц. As-Is — ≈20, целевое — 0.',
      artifact: 'SRS FR-05 · документы из заказа',
      defectFree: false,
    },
  ]

  /* Как выглядит тот же процесс после доработки. У каждого шага свой дефект
     исчезает, а вторая половина списка остаётся: To-Be — это не «всё хорошо», а
     другой набор рисков. Совпадающие по номеру шаги намеренно не идеальны. */
  const STEPS_TOBE = [
    {
      title: 'Заявка в портале, подтверждение автоматически',
      defect:
        'Остаточный риск: у части точек медленный интернет. Отсюда — допускается офлайн-черновик, но не приём заказа по телефону.',
      req:
        'Товаровед собирает заказ из справочника, видит цену и остаток, получает номер и подтверждение. Черновик сохраняется локально и отправляется при связи.',
      metric:
        'Доля заказов из портала. Целевое — 80 % в первый квартал, 95 % — во второй.',
      artifact: 'US-04 · приём заказа из портала',
      defectFree: true,
    },
    {
      title: 'Менеджер видит заказ, а не вводит его',
      defect:
        'Остаточный риск: нестандартные условия всё ещё требуют человека. Задача менеджера — исключение, а не поток.',
      req:
        'Заказ создаётся в учётной системе без повторного ввода. Менеджер подключается только к согласованию условий и спорным позициям.',
      metric:
        'Доля заказов, прошедших без касания менеджера. Целевое — 70 %.',
      artifact: 'SRS FR-02 · заказ без повторного ввода',
      defectFree: true,
    },
    {
      title: 'Остаток и резерв видны в момент заказа',
      defect:
        'Остаточный риск: рассинхронизация с физическим складом из-за пересорта. Закрывается сканированием при сборке.',
      req:
        'Резерв создаётся при подтверждении заказа. По каждой позиции магазин видит статус и дату поступления для «под заказ».',
      metric:
        'Полная отгрузка с первой сборки. Целевое — 95 %.',
      artifact: 'US-07 · резерв и статус позиции',
      defectFree: true,
    },
    {
      title: 'Условия согласуются по правилам с фиксацией решения',
      defect:
        'Остаточный риск: ручное изменение правил без аудита. Закрывается журналом и владельцем справочника.',
      req:
        'Типовые условия применяются автоматически по матрице скидок. Нестандарт — решение с причиной и сроком, эскалация через 4 часа.',
      metric:
        'Время согласования и число эскалаций. Целевое — 4 часа, эскалаций — не больше 5 %.',
      artifact: 'UC-02 · правила вместо переписки',
      defectFree: true,
    },
    {
      title: 'Сборка по электронной задаче',
      defect:
        'Остаточный риск: человеческая ошибка при сканировании. Закрывается контрольной проверкой на упаковке.',
      req:
        'Сборщик сканирует каждую позицию; замена требует причины и согласования с магазином. Журнал доступен товароведу.',
      metric:
        'Замены без согласования. Целевое — 0; ошибки сканирования — не больше 1 %.',
      artifact: 'NFR-03 · журнал и контроль сборки',
      defectFree: true,
    },
    {
      title: 'Документы формируются из заказа',
      defect:
        'Остаточный риск: изменения законодательства по акцизным документам. Закрывается отдельным требованием к обновлению шаблонов.',
      req:
        'ТТН и счёт формируются из подтверждённого заказа; шаблоны обновляются без выкладки новой версии системы.',
      metric:
        'Возвраты документов на исправление. Целевое — 0.',
      artifact: 'SRS FR-05 · документы из заказа',
      defectFree: true,
    },
  ]

  /* ---------- модель процесса ---------- */

  const proc = document.querySelector('.proc')
  const detailState = document.getElementById('detail-state')
  const detailTitle = document.getElementById('detail-title')
  const detailDefect = document.getElementById('detail-defect')
  const detailReq = document.getElementById('detail-req')
  const detailMetric = document.getElementById('detail-metric')
  const detailArtifact = document.getElementById('detail-artifact')

  let state = 'asis'
  let current = 0

  const data = () => (state === 'asis' ? STEPS : STEPS_TOBE)

  function render(stepIndex, { announceState = true } = {}) {
    const list = data()
    const step = list[stepIndex]
    if (!step) return
    current = stepIndex

    if (announceState) {
      detailState.textContent = `${state === 'asis' ? 'As-Is' : 'To-Be'} · шаг ${stepIndex + 1}`
    }
    detailTitle.textContent = step.title
    detailDefect.textContent = step.defect
    detailReq.textContent = step.req
    detailMetric.textContent = step.metric
    detailArtifact.textContent = `Артефакт: ${step.artifact}`

    proc.querySelectorAll('.step').forEach((btn) => {
      const on = Number(btn.dataset.step) === stepIndex
      btn.setAttribute('aria-pressed', String(on))
      btn.classList.toggle('is-defect-free', step.defectFree)
    })

    // Схема BPMN повторяет выбор, если открыта соответствующая вкладка
    document.querySelectorAll('.bnode, .bpmn-flag').forEach((el) => {
      el.classList.toggle('is-hot', Number(el.dataset.bstep) === stepIndex)
    })
  }

  if (proc && detailTitle) {
    proc.addEventListener('click', (e) => {
      const btn = e.target.closest('.step')
      if (!btn) return
      render(Number(btn.dataset.step))
    })

    proc.addEventListener('keydown', (e) => {
      if (!['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
      const btn = e.target.closest('.step')
      if (!btn) return
      e.preventDefault()
      const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1
      const buttons = [...proc.querySelectorAll('.step')]
      const next = (buttons.indexOf(btn) + dir + buttons.length) % buttons.length
      buttons[next].focus()
      render(next)
    })

    document.querySelectorAll('.switch-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state = btn.dataset.state
        document.querySelectorAll('.switch-btn').forEach((b) => {
          const on = b === btn
          b.classList.toggle('is-on', on)
          b.setAttribute('aria-selected', String(on))
          b.tabIndex = on ? 0 : -1
        })
        // As-Is → показываем тот же номер шага в новом состоянии
        render(Math.min(current, data().length - 1))
      })
    })

    render(0, { announceState: false })
  }

  /* ---------- вкладки артефактов ---------- */

  const tabs = [...document.querySelectorAll('.tab')]
  const panels = [...document.querySelectorAll('.tabpanel')]

  function selectTab(tab, { focus = false } = {}) {
    const panelId = tab.getAttribute('aria-controls')
    tabs.forEach((t) => {
      const on = t === tab
      t.classList.toggle('is-on', on)
      t.setAttribute('aria-selected', String(on))
      t.tabIndex = on ? 0 : -1
    })
    panels.forEach((p) => {
      const on = p.id === panelId
      p.classList.toggle('is-on', on)
      p.hidden = !on
    })
    if (focus) tab.focus()
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => selectTab(tab))
    tab.addEventListener('keydown', (e) => {
      const keys = { ArrowRight: 1, ArrowLeft: -1 }
      if (e.key in keys) {
        e.preventDefault()
        selectTab(tabs[(i + keys[e.key] + tabs.length) % tabs.length], { focus: true })
      } else if (e.key === 'Home') {
        e.preventDefault()
        selectTab(tabs[0], { focus: true })
      } else if (e.key === 'End') {
        e.preventDefault()
        selectTab(tabs[tabs.length - 1], { focus: true })
      }
    })
  })

  // Схема BPMN: клик по узлу выбирает шаг процесса и прокручивает к модели
  document.querySelectorAll('.bnode, .bpmn-flag').forEach((el) => {
    const index = Number(el.dataset.bstep)
    if (Number.isNaN(index)) return
    el.style.cursor = 'pointer'
    el.addEventListener('click', () => {
      const target = document.getElementById('process')
      if (!target) return
      state = 'asis'
      document.querySelectorAll('.switch-btn').forEach((b) => {
        const on = b.dataset.state === 'asis'
        b.classList.toggle('is-on', on)
        b.setAttribute('aria-selected', String(on))
        b.tabIndex = on ? 0 : -1
      })
      const btn = proc.querySelector(`.step[data-step="${index}"]`)
      if (btn) {
        render(index)
        target.scrollIntoView({ block: 'start' })
        btn.focus({ preventScroll: true })
      }
    })
  })

  /* ---------- мобильное меню ---------- */

  const menuBtn = document.querySelector('.menu-btn')
  const mobileNav = document.getElementById('mobile-nav')

  if (menuBtn && mobileNav) {
    const close = () => {
      menuBtn.setAttribute('aria-expanded', 'false')
      mobileNav.hidden = true
    }

    menuBtn.addEventListener('click', () => {
      const open = menuBtn.getAttribute('aria-expanded') === 'true'
      menuBtn.setAttribute('aria-expanded', String(!open))
      mobileNav.hidden = open
    })

    mobileNav.addEventListener('click', (e) => {
      if (e.target.closest('a')) close()
    })

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menuBtn.getAttribute('aria-expanded') === 'true') {
        close()
        menuBtn.focus()
      }
    })

    window.addEventListener('resize', () => {
      if (window.innerWidth > 900) close()
    })
  }

  /* ---------- печать: подписи панелей артефактов ---------- */

  const PRINT_TITLES = {
    'p-story': 'User Story US-04 с критериями приёмки',
    'p-srs': 'SRS, раздел 3.2 — функциональные и нефункциональные требования',
    'p-bpmn': 'BPMN 2.0 — заказ из магазина, состояние как есть',
    'p-uc': 'Use Case UC-02 — заказ сверх кредитного лимита',
  }
  panels.forEach((p) => {
    if (PRINT_TITLES[p.id]) p.dataset.printTitle = PRINT_TITLES[p.id]
  })
})()
