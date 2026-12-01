# Локальный запуск

Поднять Postgres, backend, frontend и агент. Скрипт завершается сам, сервисы остаются работать, логи пишутся в `logs/`. Если порт занят, второй экземпляр не стартует.

```powershell
powershell -ExecutionPolicy Bypass -File .\dev.ps1
```
Фронт: http://localhost:3000/auth/login · API: http://localhost:3001 · Агент: http://127.0.0.1:8000/health
