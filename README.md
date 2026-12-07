<div align="center">

# 🪐 FRIDAY

**My money, my to-dos and my day, in one app.**

[**Live app**](https://sebitass47.com) · [LinkedIn](https://www.linkedin.com/in/smdlr/) · [Español](README.es.md)

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-20232A?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker_Compose-2496ED?logo=docker&logoColor=white)

<img src="docs/screenshots/home.jpg" alt="FRIDAY home screen" width="900">

</div>

> A personal PWA that I designed, built and run end to end, and use daily. The interface is in Spanish.

## What it does

| Module | Highlights |
|---|---|
| **Finances** | Pay-cycle budgeting, credit cards, interest-free installments, savings goals, 12-month projection and purchase simulator |
| **Shared expenses** | Split charges, track who owes you, reconcile each card statement against the bank |
| **AI assistant** | Natural language into expenses, repayments, reminders, events and lists, with undo |
| **Reminders & events** | Custom month calendar, multi-day events, subtasks, push alerts |
| **Notes, lists, habits** | Sharing between users, scheduled habit days, streaks |
| **Statistics** | Habit history, completion rates, spending against past cycles |
| **Focus space** | Pomodoro, animated Canvas and Three.js backgrounds, ambient sound mixer |
| **PWA** | Installable, web push, 10 themes synced to the account |

## Screenshots

<sub>Taken from a demo account with made-up data.</sub>

| Finances | Card statements |
|---|---|
| <img src="docs/screenshots/finanzas.jpg" alt="Finances"> | <img src="docs/screenshots/cierre.jpg" alt="Card statements"> |
| **Events** | **Statistics** |
| <img src="docs/screenshots/eventos.jpg" alt="Events"> | <img src="docs/screenshots/habitos.jpg" alt="Statistics"> |
| **Reminders** | **Lists** |
| <img src="docs/screenshots/recordatorios.jpg" alt="Reminders"> | <img src="docs/screenshots/listas.jpg" alt="Lists"> |
| **Focus** | |
| <img src="docs/screenshots/focus.jpg" alt="Focus"> | |

<div align="center">
<img src="docs/screenshots/m-home.jpg" alt="Home on a phone" width="240">
<img src="docs/screenshots/m-eventos.jpg" alt="Calendar on a phone" width="240">
<img src="docs/screenshots/m-listas.jpg" alt="Lists on a phone" width="240">
</div>

## Architecture

```mermaid
flowchart LR
  U["Browser / PWA"] -->|HTTPS| N[nginx]
  N --> F[Next.js]
  N --> A[FastAPI]
  A --> DB[(PostgreSQL)]
  A -->|enqueue| R[(Redis)]
  B[Celery Beat] --> R
  R --> W[Celery worker]
  W --> DB
  W -->|Web Push| U
  A -->|assistant| C[Claude API]
```

## Engineering decisions

- **The AI proposes, the backend decides.** The model only returns proposed actions; the server validates them again before saving, and split math is done by code. Per-minute rate limit and monthly spend cap per user.
- **Pay cycles, not calendar months.** Projections follow payday and each card's closing date.
- **Notifications without noise.** Changes to shared items are batched for 60 seconds and sent from a Celery queue, so a slow push never blocks a request.
- **Themes are just CSS.** Ten themes by redefining variables, without rewriting components.
- **Push to deploy.** GitHub Actions rebuilds the containers on the VPS and runs Alembic migrations on every push to `main`.

## Run it locally

```bash
git clone https://github.com/Sebitass47/friday.git
cd friday
cat > .env <<'EOF'
DB_PASSWORD=localdev
DATABASE_URL=postgresql://postgres:localdev@postgres:5432/friday
SECRET_KEY=change-me
REGISTRATION_SECRET=my-invite-code
EOF
docker compose up -d --build
docker compose exec backend alembic upgrade head
```

Open http://localhost:3000 and sign up with your invite code. API docs at http://localhost:8000/docs. Optional keys (assistant, push) and production setup are in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) (Spanish).

## Author

Built by Sebastián Martínez de la Rosa · [LinkedIn](https://www.linkedin.com/in/smdlr/) · [smdlr47@hotmail.com](mailto:smdlr47@hotmail.com)
