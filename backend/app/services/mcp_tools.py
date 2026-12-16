import json
from datetime import date, datetime, time, timedelta
from typing import Any, Callable
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.clock import today_local
from app.services import task_service, habit_service, note_service
from app.services.projection_service import calculate_projection
from app.services.assistant_service import handle_message, confirm, AssistantError
from app.schemas.task import TaskCreate
from app.schemas.note import NoteCreate


def _schema(properties: dict | None = None, required: list[str] | None = None) -> dict:
    return {
        "type": "object",
        "properties": properties or {},
        "required": list(required or []),
        "additionalProperties": False,
    }


def _tool(name: str, title: str, description: str, schema: dict, read_only: bool, idempotent: bool) -> dict:
    return {
        "name": name,
        "title": title,
        "description": description,
        "inputSchema": schema,
        "annotations": {
            "readOnlyHint": read_only,
            "destructiveHint": False,
            "idempotentHint": idempotent,
            "openWorldHint": False,
        },
    }


TOOLS: list[dict] = [
    _tool(
        "list_today_reminders",
        "Recordatorios de hoy",
        "Lista los recordatorios (no eventos) con fecha de vencimiento hoy, completados o no.",
        _schema(),
        read_only=True,
        idempotent=True,
    ),
    _tool(
        "complete_reminder",
        "Completar recordatorio",
        "Marca como completado un recordatorio existente. No usar si ya está completado ni en tareas recurrentes con fecha futura.",
        _schema({"id": {"type": "string", "format": "uuid"}}, ["id"]),
        read_only=False,
        idempotent=True,
    ),
    _tool(
        "add_reminder",
        "Crear recordatorio",
        "Crea un recordatorio con título (máximo 120 caracteres) y fecha opcional AAAA-MM-DD (por defecto hoy).",
        _schema(
            {
                "title": {"type": "string", "maxLength": 120},
                "date": {"type": "string", "format": "date"},
            },
            ["title"],
        ),
        read_only=False,
        idempotent=False,
    ),
    _tool(
        "list_upcoming_events",
        "Próximos eventos",
        "Eventos en curso o que empiezan en los próximos 30 días, ordenados por fecha (máximo 10).",
        _schema(),
        read_only=True,
        idempotent=True,
    ),
    _tool(
        "add_event",
        "Crear evento",
        "Crea un evento. Fecha AAAA-MM-DD; opcionales: hora HH:MM, hora de fin HH:MM, fecha de fin (varios días) y lugar.",
        _schema(
            {
                "title": {"type": "string", "maxLength": 120},
                "date": {"type": "string", "format": "date"},
                "time": {"type": "string", "description": "HH:MM"},
                "end_time": {"type": "string", "description": "HH:MM"},
                "end_date": {"type": "string", "format": "date"},
                "location": {"type": "string", "maxLength": 200},
            },
            ["title", "date"],
        ),
        read_only=False,
        idempotent=False,
    ),
    _tool(
        "finance_summary",
        "Resumen financiero del ciclo",
        "Resumen del ciclo actual: disponible, ingresos, compromisos y gastos.",
        _schema(),
        read_only=True,
        idempotent=True,
    ),
    _tool(
        "list_today_habits",
        "Hábitos de hoy",
        "Lista los hábitos que aplican hoy con su estado de cumplimiento.",
        _schema(),
        read_only=True,
        idempotent=True,
    ),
    _tool(
        "set_habit",
        "Marcar hábito",
        "Define si un hábito está cumplido o no para la fecha de hoy.",
        _schema({"id": {"type": "string", "format": "uuid"}, "done": {"type": "boolean"}}, ["id", "done"]),
        read_only=False,
        idempotent=True,
    ),
    _tool(
        "list_recent_notes",
        "Notas recientes",
        "Lista hasta 8 notas recientes con título y vista previa.",
        _schema(),
        read_only=True,
        idempotent=True,
    ),
    _tool(
        "add_note",
        "Crear nota",
        "Crea una nota con título (máximo 120 caracteres) y contenido opcional (máximo 2000 caracteres).",
        _schema({"title": {"type": "string", "maxLength": 120}, "content": {"type": "string", "maxLength": 2000}}, ["title"]),
        read_only=False,
        idempotent=False,
    ),
    _tool(
        "ask_friday",
        "Preguntar a FRIDAY",
        "Envía un texto (máximo 600 caracteres) al asistente FRIDAY y ejecuta las acciones que proponga.",
        _schema({"text": {"type": "string", "maxLength": 600}}, ["text"]),
        read_only=False,
        idempotent=False,
    ),
]


def _args(args: Any) -> dict:
    if args is None:
        return {}
    if not isinstance(args, dict):
        raise ValueError("Los argumentos deben ser un objeto JSON")
    return args


def _uuid(value: Any) -> UUID:
    if isinstance(value, UUID):
        return value
    try:
        return UUID(str(value).strip())
    except Exception:
        raise ValueError("El identificador enviado no es válido") from None


def _text(value: Any, field: str, max_len: int) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"El argumento '{field}' es obligatorio")
    text = value.strip()
    if len(text) > max_len:
        raise ValueError(f"El argumento '{field}' excede {max_len} caracteres")
    return text


def _date(value: Any) -> date:
    if value in (None, ""):
        return today_local()
    try:
        return date.fromisoformat(str(value).strip())
    except Exception:
        raise ValueError("La fecha debe tener el formato AAAA-MM-DD") from None


def _iso(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, (date,)):
        return value.isoformat()
    return str(value)


def _num(value: Any) -> float:
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0.0


def _field(obj: Any, key: str) -> Any:
    if isinstance(obj, dict):
        return obj.get(key)
    return getattr(obj, key, None)


def _json_safe(value: Any) -> Any:
    return json.loads(json.dumps(value, default=str))


def _today_reminders(db: Session, user_id: UUID, args: dict) -> dict:
    today = today_local()
    tasks = task_service.get_tasks(db, user_id, is_event=False, date_from=today, date_to=today) or []
    reminders = [
        {
            "id": str(t.id),
            "title": t.title,
            "category": getattr(t, "label", None),
            "time": t.due_time.strftime("%H:%M") if getattr(t, "due_time", None) else None,
            "completed": bool(getattr(t, "is_completed", False)),
        }
        for t in tasks
        if not getattr(t, "is_event", False) and _iso(getattr(t, "due_date", None)) == today.isoformat()
    ]
    return {
        "date": today.isoformat(),
        "total": len(reminders),
        "pending": sum(1 for r in reminders if not r["completed"]),
        "reminders": reminders,
    }


def _complete_reminder(db: Session, user_id: UUID, args: dict) -> dict:
    task_id = _uuid(args.get("id"))
    task = task_service.get_task(db, task_id, user_id)
    if task is None or getattr(task, "is_event", False):
        raise ValueError("El recordatorio no existe")

    today = today_local()
    due = getattr(task, "due_date", None)
    already_done = bool(getattr(task, "is_completed", False))
    recurring_future = (
        getattr(task, "recurrence", None) not in (None, "none") and due is not None and due > today
    )

    title = task.title
    if not already_done and not recurring_future:
        updated = task_service.complete_task(db, task_id, user_id)
        if updated is None:
            raise ValueError("El recordatorio no existe")
        title = getattr(updated, "title", title)

    return {"ok": True, "title": title}


def _add_reminder(db: Session, user_id: UUID, args: dict) -> dict:
    title = _text(args.get("title"), "title", 120)
    due = _date(args.get("date")) if args.get("date") not in (None, "") else today_local()
    task = task_service.create_task(db, TaskCreate(title=title, due_date=due), user_id)
    return {"ok": True, "id": str(task.id), "title": task.title, "date": _iso(getattr(task, "due_date", None))}


def _clock(value: Any) -> time | None:
    if value in (None, ""):
        return None
    try:
        return datetime.strptime(str(value).strip(), "%H:%M").time()
    except ValueError:
        raise ValueError("La hora debe tener el formato HH:MM") from None


def _hhmm(value: time | None) -> str | None:
    return value.strftime("%H:%M") if value else None


def _upcoming_events(db: Session, user_id: UUID, args: dict) -> dict:
    today = today_local()
    events = task_service.get_tasks(db, user_id, is_event=True, date_from=today, date_to=today + timedelta(days=30))
    return {
        "date": today.isoformat(),
        "events": [
            {
                "id": str(e.id),
                "title": e.title,
                "category": e.label,
                "date": _iso(e.due_date),
                "time": _hhmm(e.due_time),
                "end_date": _iso(e.end_date),
                "end_time": _hhmm(e.end_time),
                "location": e.location,
            }
            for e in events[:10]
        ],
    }


def _add_event(db: Session, user_id: UUID, args: dict) -> dict:
    title = _text(args.get("title"), "title", 120)
    if args.get("date") in (None, ""):
        raise ValueError("El argumento 'date' es obligatorio")
    location = args.get("location")
    data = TaskCreate(
        title=title,
        is_event=True,
        due_date=_date(args["date"]),
        due_time=_clock(args.get("time")),
        end_time=_clock(args.get("end_time")),
        end_date=_date(args["end_date"]) if args.get("end_date") else None,
        location=_text(location, "location", 200) if location else None,
    )
    event = task_service.create_task(db, data, user_id)
    return {"ok": True, "id": str(event.id), "title": event.title, "date": _iso(event.due_date)}


def _finance_summary(db: Session, user_id: UUID, args: dict) -> dict:
    projection = calculate_projection(db, user_id, months=1)
    months = getattr(projection, "months", None) or (projection.get("months") if isinstance(projection, dict) else [])
    current = months[0] if months else {}

    commitments = sum(
        _num(_field(current, key))
        for key in ("recurring_expenses", "installments", "savings_contributions", "carried_debt")
    )
    spent = _num(_field(current, "cash_debit_spent")) + _num(_field(current, "credit_spent"))

    return {
        "cycle_start": _iso(_field(current, "cycle_start")),
        "cycle_end": _iso(_field(current, "cycle_end")),
        "available": _num(_field(current, "available")),
        "income": _num(_field(current, "income")),
        "commitments": commitments,
        "spent": spent,
    }


def _habit_done(habit: dict, today: date) -> bool:
    return today.isoformat() in (habit.get("completed_dates") or [])


def _today_habits(db: Session, user_id: UUID, args: dict) -> dict:
    today = today_local()
    week_start = today - timedelta(days=today.weekday())
    habits = habit_service.get_habits(db, user_id, week_start) or []
    items = [
        {
            "id": str(h["id"]),
            "name": h.get("name"),
            "color": h.get("color"),
            "done": _habit_done(h, today),
        }
        for h in habits
        if today.weekday() in (h.get("days") or [])
    ]
    return {
        "date": today.isoformat(),
        "total": len(items),
        "done": sum(1 for i in items if i["done"]),
        "habits": items,
    }


def _set_habit(db: Session, user_id: UUID, args: dict) -> dict:
    habit_id = _uuid(args.get("id"))
    done = args.get("done")
    if not isinstance(done, bool):
        raise ValueError("El argumento 'done' debe ser verdadero o falso")

    today = today_local()
    week_start = today - timedelta(days=today.weekday())
    habits = habit_service.get_habits(db, user_id, week_start) or []
    habit = next((h for h in habits if str(h["id"]) == str(habit_id)), None)
    if habit is None:
        raise ValueError("El hábito no existe")

    if done != _habit_done(habit, today):
        if habit_service.toggle_log(db, habit_id, today, user_id) is None:
            raise ValueError("El hábito no existe")

    return {"ok": True, "done": done}


def _recent_notes(db: Session, user_id: UUID, args: dict) -> dict:
    notes = note_service.get_notes(db, user_id) or []
    items = [
        {
            "id": str(n.id),
            "title": n.title,
            "preview": (n.content or "")[:140],
            "color": getattr(n, "color", None),
            "pinned": bool(getattr(n, "is_pinned", False)),
        }
        for n in notes[:8]
    ]
    return {"notes": items}


def _add_note(db: Session, user_id: UUID, args: dict) -> dict:
    title = _text(args.get("title"), "title", 120)
    content = None
    if args.get("content") is not None:
        if not isinstance(args["content"], str):
            raise ValueError("El argumento 'content' debe ser texto")
        if len(args["content"]) > 2000:
            raise ValueError("El argumento 'content' excede 2000 caracteres")
        content = args["content"]

    note = note_service.create_note(db, NoteCreate(title=title, content=content), user_id)
    return {"ok": True, "id": str(note.id), "title": note.title}


def _ask_friday(db: Session, user_id: UUID, args: dict) -> dict:
    text = _text(args.get("text"), "text", 600)
    try:
        result = handle_message(db, user_id, text, [])
    except AssistantError as exc:
        raise ValueError(str(exc)) from None

    done: list = []
    failed: list = []
    if result.get("actions"):
        confirmation = confirm(db, user_id, result["actions"])
        done = _json_safe(confirmation.get("done") or [])
        failed = _json_safe(confirmation.get("failed") or [])

    return {
        "reply": result.get("reply"),
        "notes": result.get("notes") or [],
        "done": done,
        "failed": failed,
    }


_HANDLERS: dict[str, Callable[[Session, UUID, dict], dict]] = {
    "list_today_reminders": _today_reminders,
    "complete_reminder": _complete_reminder,
    "add_reminder": _add_reminder,
    "list_upcoming_events": _upcoming_events,
    "add_event": _add_event,
    "finance_summary": _finance_summary,
    "list_today_habits": _today_habits,
    "set_habit": _set_habit,
    "list_recent_notes": _recent_notes,
    "add_note": _add_note,
    "ask_friday": _ask_friday,
}


def call_tool(db: Session, user_id: UUID, name: str, args: dict) -> dict:
    handler = _HANDLERS.get(name)
    if handler is None:
        raise ValueError(f"Herramienta desconocida: {name}")
    return handler(db, user_id, _args(args))
