(function () {
  // ===== Навигация (мобильное меню) =====
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.getElementById('main-nav');

  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      const open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    });

    nav.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () {
        nav.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.setAttribute('aria-label', 'Открыть меню');
      });
    });
  }

  // ===== Поиск в каталоге =====
  const search = document.getElementById('game-search');
  const tools = document.getElementById('catalog-tools');
  const count = document.getElementById('catalog-count');
  const cards = Array.from(document.querySelectorAll('.game-card'));
  if (search && tools && count) {
    tools.hidden = false;
    function filterGames() {
      const query = search.value.trim().toLocaleLowerCase('ru');
      let shown = 0;
      cards.forEach(function (card) {
        const title = card.querySelector('h3').textContent;
        const genres = Array.from(card.querySelectorAll('.tag')).map(tag => tag.textContent).join(' ');
        const matches = (title + ' ' + genres).toLocaleLowerCase('ru').includes(query);
        card.hidden = !matches;
        if (matches) shown++;
      });
      count.textContent = shown ? 'Найдено игр: ' + shown + ' из ' + cards.length : 'Ничего не найдено. Попробуйте другое название или жанр.';
    }
    search.addEventListener('input', filterGames);
    filterGames();
  }
  if (nav && toggle) {
    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape' && nav.classList.contains('open')) {
        nav.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.setAttribute('aria-label', 'Открыть меню');
        toggle.focus();
      }
    });
  }

  // ===== Форма заявки -> Google Таблица (Apps Script Web App) =====
  // 1) Создайте Google Таблицу и Apps Script (см. README.md).
  // 2) Разверните скрипт как веб-приложение и вставьте URL ниже.
  const GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbz-N5qfaCW68gtx4FPuYPPDZlv8l1i_A155AGfXutitWvQHO8CskRXq2L_B7tZBgPWZFg/exec';

  const form = document.getElementById('request-form');
  const statusEl = document.getElementById('form-status');
  const submitBtn = document.getElementById('submit-btn');

  function setStatus(message, type) {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.className = 'form-status' + (type ? ' ' + type : '');
  }

  if (form) {
    form.addEventListener('submit', async function (e) {
      e.preventDefault();

      const value = function(name) { return form.elements.namedItem(name).value.trim(); };
      const name = value('name');
      const email = value('email');
      const interest = value('interest');
      const message = value('message');
      const demo = form.dataset.mode !== 'live';
      if (value('website')) return;
      if (!form.elements.namedItem('confirmation').checked) {
        setStatus(demo ? 'Подтвердите использование вымышленных данных.' : 'Необходимо согласие на обработку данных.', 'error');
        return;
      }
      if (name.length > 80 || email.length > 160 || interest.length > 120 || message.length > 1000) {
        setStatus('Слишком длинное значение в одном из полей.', 'error');
        return;
      }

      if (!name || !email || !message) {
        setStatus('Пожалуйста, заполните имя, email и сообщение.', 'error');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setStatus('Укажите корректный email.', 'error');
        return;
      }

      if (demo && !/@example\.(com|org|net)$/i.test(email)) {
        setStatus('Для учебной демонстрации используйте адрес test@example.com.', 'error');
        return;
      }

      if (demo && (!GOOGLE_SCRIPT_URL || GOOGLE_SCRIPT_URL.indexOf('PASTE_YOUR') === 0)) {
        setStatus('Форма пока не подключена: добавьте URL Google Apps Script в script.js (см. README.md).', 'error');
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Отправка...';
      setStatus('Отправляем заявку...', '');

      const payload = {
        name: name,
        email: email,
        interest: interest,
        message: message,
        submittedAt: new Date().toISOString(),
        page: window.location.origin + window.location.pathname,
        confirmation: true,
        consentVersion: demo ? 'demo' : 'v1',
        website: ''
      };

      try {
        // mode: 'no-cors' позволяет отправить данные в Apps Script с простого статического сайта.
        // Ответ Google непрозрачен: запись проверяется в таблице; российский обработчик возвращает JSON.
        const response = await fetch(demo ? GOOGLE_SCRIPT_URL : './submit.php', {
          method: 'POST',
          mode: demo ? 'no-cors' : 'same-origin',
          headers: { 'Content-Type': demo ? 'text/plain;charset=utf-8' : 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!demo) {
          const result = await response.json();
          if (!response.ok || result.ok !== true) throw new Error('Save failed');
        }
        form.reset();
        setStatus(demo ? 'Тестовая заявка отправлена. Сохранение проверьте в таблице.' : 'Заявка принята и сохранена.', 'success');
      } catch (err) {
        setStatus('Не удалось отправить заявку. Проверьте подключение и попробуйте ещё раз.', 'error');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Отправить заявку';
      }
    });
  }
})();
