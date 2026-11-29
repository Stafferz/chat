import('./main.js').catch(() => {
  document.getElementById('error').textContent =
    'Не удалось запустить чат. Проверьте соединение и версию браузера, затем обновите страницу.';
});
