<div align="center">

# 🪐 FRIDAY

**Mi dinero, mis pendientes y mi día, en una sola app.**

[**Ver la app**](https://sebitass47.com) · [LinkedIn](https://www.linkedin.com/in/smdlr/) · [English](README.md)

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-20232A?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker_Compose-2496ED?logo=docker&logoColor=white)

<img src="docs/screenshots/home.jpg" alt="Pantalla de inicio de FRIDAY" width="900">

</div>

> Una PWA personal que diseñé, construí y opero de principio a fin, y que uso a diario.

## Qué hace

| Módulo | Lo principal |
|---|---|
| **Finanzas** | Presupuesto por ciclo de pago, tarjetas, meses sin intereses, metas, proyección a 12 meses y simulador de compras |
| **Gastos compartidos** | Divide cargos, lleva quién te debe y cuadra cada estado de cuenta contra el banco |
| **Asistente con IA** | Lenguaje natural a gastos, cobros, recordatorios, eventos y listas, con deshacer |
| **Recordatorios y eventos** | Calendario propio, eventos de varios días, subtareas y avisos push |
| **Notas, listas y hábitos** | Compartir entre usuarios, días programados y rachas |
| **Estadísticas** | Historial de hábitos, cumplimiento y gasto contra ciclos anteriores |
| **Espacio Focus** | Pomodoro, fondos animados con Canvas y Three.js, mezclador de sonidos |
| **PWA** | Instalable, notificaciones push, 10 temas guardados en la cuenta |

## Capturas

<sub>Tomadas de una cuenta de demostración con datos inventados.</sub>

| Finanzas | Cierre de tarjetas |
|---|---|
| <img src="docs/screenshots/finanzas.jpg" alt="Finanzas"> | <img src="docs/screenshots/cierre.jpg" alt="Cierre de tarjetas"> |
| **Eventos** | **Estadísticas** |
| <img src="docs/screenshots/eventos.jpg" alt="Eventos"> | <img src="docs/screenshots/habitos.jpg" alt="Estadísticas"> |
| **Recordatorios** | **Listas** |
| <img src="docs/screenshots/recordatorios.jpg" alt="Recordatorios"> | <img src="docs/screenshots/listas.jpg" alt="Listas"> |
| **Focus** | |
| <img src="docs/screenshots/focus.jpg" alt="Focus"> | |

<div align="center">
<img src="docs/screenshots/m-home.jpg" alt="Inicio en el celular" width="240">
<img src="docs/screenshots/m-eventos.jpg" alt="Calendario en el celular" width="240">
<img src="docs/screenshots/m-listas.jpg" alt="Listas en el celular" width="240">
</div>

## Arquitectura

```mermaid
flowchart LR
  U["Navegador / PWA"] -->|HTTPS| N[nginx]
  N --> F[Next.js]
  N --> A[FastAPI]
  A --> DB[(PostgreSQL)]
  A -->|encola| R[(Redis)]
  B[Celery Beat] --> R
  R --> W[Celery worker]
  W --> DB
  W -->|Web Push| U
  A -->|asistente| C[Claude API]
```

## Decisiones técnicas

- **La IA propone, el backend decide.** El modelo solo propone acciones; el servidor las vuelve a validar antes de guardar y las cuentas del reparto las hace el código. Límite por minuto y tope de gasto mensual por usuario.
- **Ciclos de pago, no meses.** La proyección sigue el día en que cae el ingreso y el corte de cada tarjeta.
- **Notificaciones sin ruido.** Los cambios en algo compartido se agrupan 60 segundos y salen desde una cola de Celery, sin bloquear la petición.
- **Los temas son solo CSS.** Diez temas redefiniendo variables, sin reescribir componentes.
- **Push y listo.** GitHub Actions reconstruye los contenedores en el VPS y aplica las migraciones en cada push a `main`.

## Correrla en local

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

Abre http://localhost:3000 y regístrate con tu código de invitación. La documentación de la API está en http://localhost:8000/docs. Las llaves opcionales (asistente, push) y el despliegue están en [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Autor

Hecho por Sebastián Martínez de la Rosa · [LinkedIn](https://www.linkedin.com/in/smdlr/) · [smdlr47@hotmail.com](mailto:smdlr47@hotmail.com)
