import json
from datetime import date, datetime, time, timedelta
from decimal import Decimal, InvalidOperation
from typing import Any, Callable
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from app.core.clock import today_local
from app.services import (
    task_service, habit_service, note_service, user_list_service, expense_service, income_service,
)
from app.services.projection_service import calculate_projection
from app.services.assistant_service import handle_message, confirm, AssistantError
from app.schemas.task import TaskCreate, TaskUpdate
from app.schemas.note import NoteCreate, NoteUpdate
from app.schemas.habit import HabitUpdate
from app.schemas.user_list import ListCreate, ListUpdate, ListItemCreate, ListItemUpdate
from app.schemas.expense import ExpenseUpdate
from app.schemas.income import IncomeUpdate

_MX = ZoneInfo("America/Mexico_City")
# Same lists as frontend/lib/labels.ts
EVENT_LABELS = ["Trabajo", "Personal", "Pareja", "Familia", "Social", "Hogar", "Salud", "Finanzas", "Ocio"]
REMINDER_LABELS = ["Trabajo", "Personal", "Hogar", "Finanzas", "Salud"]
NOTE_LABELS = ["Trabajo", "Personal", "Hogar", "Finanzas", "Ideas"]


def _schema(properties: dict | None = None, required: list[str] | None = None) -> dict:
    return {
        "type": "object",
        "properties": properties or {},
        "required": list(required or []),
        "additionalProperties": False,
    }


def _tool(name: str, title: str, description: str, schema: dict, read_only: bool, idempotent: bool,
          destructive: bool = False) -> dict:
    return {
        "name": name,
        "title": title,
        "description": description,
        "inputSchema": schema,
        "annotations": {
            "readOnlyHint": read_only,
            "destructiveHint": destructive,
            "idempotentHint": idempotent,
            "openWorldHint": False,
        },
    }


_ID = {"type": "string", "format": "uuid"}
_DATE = {"type": "string", "format": "date"}


def _str(max_len: int, description: str | None = None) -> dict:
    out: dict = {"type": "string", "maxLength": max_len}
    if description:
        out["description"] = description
    return out


def _label(options: list[str]) -> dict:
    return {"type": "string", "enum": options + [""], "description": "Cadena vacía para quitarla"}


def _read(name: str, title: str, description: str, properties: dict | None = None,
          required: list[str] | None = None) -> dict:
    return _tool(name, title, description, _schema(properties, required), read_only=True, idempotent=True)


def _edit(name: str, title: str, description: str, properties: dict, required: list[str],
          idempotent: bool = True) -> dict:
    return _tool(name, title, description + " Envía solo los campos que cambian.",
                 _schema(properties, required), read_only=False, idempotent=idempotent, destructive=True)


MANAGE_TOOLS: list[dict] = [
    _read("list_reminders", "Todos los recordatorios",
          "Recordatorios pendientes (vencidos, de hoy, futuros y sin fecha). Con 'search' busca por título, incluidos los completados.",
          {"search": _str(100)}),
    _read("get_reminder", "Ver recordatorio", "Detalle completo de un recordatorio: notas, hora y subtareas.",
          {"id": _ID}, ["id"]),
    _edit("edit_reminder", "Editar recordatorio", "Edita un recordatorio. 'completed' lo marca o desmarca.",
          {"id": _ID, "title": _str(120), "date": {"type": "string", "description": "AAAA-MM-DD, vacío para quitarla"},
           "time": {"type": "string", "description": "HH:MM del aviso, vacío para quitarlo"},
           "notes": _str(2000), "label": _label(REMINDER_LABELS), "starred": {"type": "boolean"},
           "completed": {"type": "boolean"}}, ["id"]),
    _read("get_event", "Ver evento", "Detalle completo de un evento, incluidas las notas.", {"id": _ID}, ["id"]),
    _edit("edit_event", "Editar evento", "Edita un evento. Mover solo el inicio conserva la duración.",
          {"id": _ID, "title": _str(120), "date": _DATE,
           "time": {"type": "string", "description": "HH:MM, vacío para todo el día"},
           "end_time": {"type": "string", "description": "HH:MM, vacío para quitarla"},
           "end_date": {"type": "string", "description": "AAAA-MM-DD, vacío si dura un solo día"},
           "location": _str(200), "notes": _str(2000), "label": _label(EVENT_LABELS)}, ["id"]),
    _read("get_note", "Ver nota", "Contenido completo de una nota. Léela antes de reescribirla.", {"id": _ID}, ["id"]),
    _edit("edit_note", "Editar nota",
          "Edita una nota. 'content' reemplaza todo el contenido; 'append' agrega al final sin borrar.",
          {"id": _ID, "title": _str(120), "content": _str(10000), "append": _str(2000),
           "label": _label(NOTE_LABELS), "pinned": {"type": "boolean"}}, ["id"], idempotent=False),
    _read("list_habits", "Todos los hábitos", "Todos los hábitos con sus días (0=lunes, 6=domingo) y avance de la semana."),
    _edit("edit_habit", "Editar hábito", "Cambia el nombre o los días (0=lunes, 6=domingo) de un hábito.",
          {"id": _ID, "name": _str(100),
           "days": {"type": "array", "items": {"type": "integer", "minimum": 0, "maximum": 6}, "minItems": 1}}, ["id"]),
    _read("list_lists", "Listas", "Todas las listas (compras, películas…) con su número de pendientes."),
    _read("get_list", "Ver lista", "Elementos de una lista, con su id y si están tachados.", {"id": _ID}, ["id"]),
    _tool("create_list", "Crear lista", "Crea una lista, opcionalmente con emoji y elementos.",
          _schema({"name": _str(100), "emoji": _str(8),
                   "items": {"type": "array", "items": _str(200), "maxItems": 50}}, ["name"]),
          read_only=False, idempotent=False),
    _tool("add_list_items", "Agregar a lista", "Agrega elementos a una lista existente.",
          _schema({"id": _ID, "items": {"type": "array", "items": _str(200), "minItems": 1, "maxItems": 50}},
                  ["id", "items"]), read_only=False, idempotent=False),
    _edit("edit_list", "Editar lista", "Cambia el nombre o emoji de una lista.",
          {"id": _ID, "name": _str(100), "emoji": _str(8)}, ["id"]),
    _edit("edit_list_item", "Editar elemento", "Cambia el texto de un elemento o lo tacha/destacha con 'done'.",
          {"list_id": _ID, "item_id": _ID, "text": _str(200), "done": {"type": "boolean"}}, ["list_id", "item_id"]),
    _read("list_movements", "Gastos e ingresos",
          "Gastos e ingresos puntuales más recientes (máximo 30), con su id. 'search' filtra por nombre o categoría.",
          {"search": _str(100)}),
    _edit("edit_expense", "Editar gasto",
          "Edita un gasto y ajusta los saldos. 'amount' es la parte del usuario; lo que deben otros no cambia.",
          {"id": _ID, "name": _str(200), "amount": {"type": "number", "exclusiveMinimum": 0},
           "date": _DATE, "category": _str(50)}, ["id"]),
    _edit("edit_income", "Editar ingreso", "Edita un ingreso puntual y ajusta el saldo de su cuenta.",
          {"id": _ID, "description": _str(200), "amount": {"type": "number", "exclusiveMinimum": 0},
           "date": _DATE, "category": _str(50)}, ["id"]),
]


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
        "Lista hasta 8 notas (fijadas y recientes) con vista previa. Con 'search' busca en título y contenido.",
        _schema({"search": {"type": "string", "maxLength": 100}}),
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
    *MANAGE_TOOLS,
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
            "time": _reminder_time(t),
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
    notes = note_service.get_notes(db, user_id, search=_search(args)) or []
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


# ── View and edit ────────────────────────────────────────────────────────────

def _search(args: dict) -> str | None:
    value = args.get("search")
    return value.strip()[:100] if isinstance(value, str) and value.strip() else None


def _optional(value: Any, field: str, max_len: int) -> str | None:
    """An empty string clears the field."""
    if value is None or (isinstance(value, str) and not value.strip()):
        return None
    return _text(value, field, max_len)


def _bool(value: Any, field: str) -> bool:
    if not isinstance(value, bool):
        raise ValueError(f"El argumento '{field}' debe ser verdadero o falso")
    return value


def _label_value(value: Any, options: list[str]) -> str | None:
    if value in (None, ""):
        return None
    if value not in options:
        raise ValueError(f"Etiqueta no válida. Opciones: {', '.join(options)}")
    return value


def _amount(value: Any) -> Decimal:
    try:
        amount = Decimal(str(value))
    except InvalidOperation:
        raise ValueError("El monto no es válido") from None
    if not amount.is_finite() or amount <= 0:
        raise ValueError("El monto debe ser mayor a 0")
    return amount.quantize(Decimal("0.01"))


def _items(value: Any) -> list[str]:
    if not isinstance(value, list) or len(value) > 50:
        raise ValueError("'items' debe ser una lista de hasta 50 textos")
    return [_text(item, "items", 200) for item in value]


def _require_changes(changes: dict) -> None:
    if not changes:
        raise ValueError("No enviaste ningún cambio")


def _local(moment: datetime) -> datetime:
    return moment.astimezone(_MX) if moment.tzinfo else moment


def _reminder_time(task: Any) -> str | None:
    if task.reminder_at:
        return _local(task.reminder_at).strftime("%H:%M")
    return _hhmm(task.due_time)


def _find_task(db: Session, user_id: UUID, raw_id: Any, is_event: bool):
    task = task_service.get_task(db, _uuid(raw_id), user_id)
    if task is None or task.is_event != is_event:
        raise ValueError("El evento no existe" if is_event else "El recordatorio no existe")
    return task


def _reminder_summary(task: Any) -> dict:
    return {
        "id": str(task.id),
        "title": task.title,
        "category": task.label,
        "date": _iso(task.due_date),
        "time": _reminder_time(task),
        "completed": task.is_completed,
    }


def _list_reminders(db: Session, user_id: UUID, args: dict) -> dict:
    tasks = task_service.get_tasks(db, user_id, is_event=False, search=_search(args))
    return {
        "date": today_local().isoformat(),
        "total": len(tasks),
        "reminders": [_reminder_summary(t) for t in tasks[:50]],
    }


def _get_reminder(db: Session, user_id: UUID, args: dict) -> dict:
    task = _find_task(db, user_id, args.get("id"), is_event=False)
    return {
        **_reminder_summary(task),
        "notes": task.notes,
        "starred": task.is_starred,
        "recurrence": task.recurrence,
        "subtasks": [{"title": s.title, "completed": s.is_completed} for s in task.subtasks],
    }


def _edit_reminder(db: Session, user_id: UUID, args: dict) -> dict:
    task = _find_task(db, user_id, args.get("id"), is_event=False)
    changes: dict = {}
    if "title" in args:
        changes["title"] = _text(args["title"], "title", 120)
    if "notes" in args:
        changes["notes"] = _optional(args["notes"], "notes", 2000)
    if "label" in args:
        changes["label"] = _label_value(args["label"], REMINDER_LABELS)
    if "starred" in args:
        changes["is_starred"] = _bool(args["starred"], "starred")

    if "date" in args or "time" in args:
        due = (_date(args["date"]) if args["date"] else None) if "date" in args else task.due_date
        alert = _local(task.reminder_at) if task.reminder_at else None
        at = _clock(args["time"]) if "time" in args else (alert.time() if alert else task.due_time)
        if "date" in args:
            changes["due_date"] = due
        if "time" in args:
            changes["due_time"] = at
        if at is None:
            changes["reminder_at"] = None
        else:
            # The alert may be set for another day than the due date: keep that distance
            offset = alert.date() - task.due_date if alert and task.due_date else timedelta()
            day = due + offset if due else (alert.date() if alert and "date" not in args else None)
            if day is None and "time" in args:
                raise ValueError("Para ponerle hora, el recordatorio necesita una fecha")
            changes["reminder_at"] = datetime.combine(day, at) if day else None

    done = _bool(args["completed"], "completed") if "completed" in args else None
    if not changes and done is None:
        _require_changes(changes)
    if changes:
        task = task_service.update_task(db, task.id, TaskUpdate(**changes), user_id)
    if done is not None and done != task.is_completed:
        task = task_service.complete_task(db, task.id, user_id)
    return {"ok": True, **_reminder_summary(task)}


def _event_detail(event: Any) -> dict:
    return {
        "id": str(event.id),
        "title": event.title,
        "category": event.label,
        "date": _iso(event.due_date),
        "time": _hhmm(event.due_time),
        "end_date": _iso(event.end_date),
        "end_time": _hhmm(event.end_time),
        "location": event.location,
        "notes": event.notes,
    }


def _get_event(db: Session, user_id: UUID, args: dict) -> dict:
    return _event_detail(_find_task(db, user_id, args.get("id"), is_event=True))


def _edit_event(db: Session, user_id: UUID, args: dict) -> dict:
    event = _find_task(db, user_id, args.get("id"), is_event=True)
    changes: dict = {}
    if "title" in args:
        changes["title"] = _text(args["title"], "title", 120)
    if "date" in args:
        if args["date"] in (None, ""):
            raise ValueError("Un evento necesita fecha")
        changes["due_date"] = _date(args["date"])
    if "time" in args:
        changes["due_time"] = _clock(args["time"])
    if "end_time" in args:
        changes["end_time"] = _clock(args["end_time"])
    if "end_date" in args:
        changes["end_date"] = _date(args["end_date"]) if args["end_date"] else None
    if "location" in args:
        changes["location"] = _optional(args["location"], "location", 200)
    if "notes" in args:
        changes["notes"] = _optional(args["notes"], "notes", 2000)
    if "label" in args:
        changes["label"] = _label_value(args["label"], EVENT_LABELS)
    _require_changes(changes)
    event = task_service.update_task(db, event.id, TaskUpdate(**changes), user_id)
    return {"ok": True, **_event_detail(event)}


def _find_note(db: Session, user_id: UUID, raw_id: Any):
    note_id = _uuid(raw_id)
    note = next((n for n in note_service.get_notes(db, user_id) if n.id == note_id), None)
    if note is None:
        raise ValueError("La nota no existe")
    return note


def _note_detail(note: Any) -> dict:
    return {
        "id": str(note.id),
        "title": note.title,
        "content": note.content or "",
        "category": note.label,
        "pinned": note.is_pinned,
    }


def _get_note(db: Session, user_id: UUID, args: dict) -> dict:
    return _note_detail(_find_note(db, user_id, args.get("id")))


def _edit_note(db: Session, user_id: UUID, args: dict) -> dict:
    note = _find_note(db, user_id, args.get("id"))
    changes: dict = {}
    if "title" in args:
        changes["title"] = _text(args["title"], "title", 120)
    if "content" in args and "append" in args:
        raise ValueError("Usa 'content' o 'append', no los dos")
    if "content" in args:
        content = args["content"]
        if not isinstance(content, str) or len(content) > 10000:
            raise ValueError("El argumento 'content' debe ser texto de hasta 10000 caracteres")
        changes["content"] = content
    if "append" in args:
        extra = _text(args["append"], "append", 2000)
        changes["content"] = f"{note.content.rstrip()}\n{extra}" if note.content else extra
    if "label" in args:
        changes["label"] = _label_value(args["label"], NOTE_LABELS)
    if "pinned" in args:
        changes["is_pinned"] = _bool(args["pinned"], "pinned")
    _require_changes(changes)
    note = note_service.update_note(db, note.id, NoteUpdate(**changes), user_id)
    return {"ok": True, **_note_detail(note)}


def _habit_summary(habit: dict) -> dict:
    return {
        "id": str(habit["id"]),
        "name": habit["name"],
        "days": habit["days"],
        "week_percentage": habit["week_percentage"],
    }


def _week_habits(db: Session, user_id: UUID) -> list[dict]:
    today = today_local()
    return habit_service.get_habits(db, user_id, today - timedelta(days=today.weekday()))


def _list_habits(db: Session, user_id: UUID, args: dict) -> dict:
    return {"habits": [_habit_summary(h) for h in _week_habits(db, user_id)]}


def _edit_habit(db: Session, user_id: UUID, args: dict) -> dict:
    habit_id = _uuid(args.get("id"))
    changes: dict = {}
    if "name" in args:
        changes["name"] = _text(args["name"], "name", 100)
    if "days" in args:
        changes["days"] = args["days"]
    _require_changes(changes)
    if habit_service.update_habit(db, habit_id, HabitUpdate(**changes), user_id) is None:
        raise ValueError("El hábito no existe")
    habit = next(h for h in _week_habits(db, user_id) if h["id"] == habit_id)
    return {"ok": True, **_habit_summary(habit)}


def _list_summary(lst: Any) -> dict:
    return {
        "id": str(lst.id),
        "name": lst.name,
        "emoji": lst.emoji,
        "total": len(lst.items),
        "pending": sum(1 for i in lst.items if not i.is_done),
    }


def _list_detail(lst: Any) -> dict:
    items = sorted(lst.items, key=lambda i: (i.is_done, i.position))
    return {**_list_summary(lst), "items": [{"id": str(i.id), "text": i.text, "done": i.is_done} for i in items]}


def _find_list(db: Session, user_id: UUID, raw_id: Any):
    list_id = _uuid(raw_id)
    lst = next((x for x in user_list_service.get_lists(db, user_id) if x.id == list_id), None)
    if lst is None:
        raise ValueError("La lista no existe")
    return lst


def _list_lists(db: Session, user_id: UUID, args: dict) -> dict:
    return {"lists": [_list_summary(x) for x in user_list_service.get_lists(db, user_id)]}


def _get_list(db: Session, user_id: UUID, args: dict) -> dict:
    return _list_detail(_find_list(db, user_id, args.get("id")))


def _create_list(db: Session, user_id: UUID, args: dict) -> dict:
    name = _text(args.get("name"), "name", 100)
    emoji = _text(args["emoji"], "emoji", 8) if args.get("emoji") else "📝"
    items = _items(args.get("items") or [])
    lst = user_list_service.create_list(db, ListCreate(name=name, emoji=emoji), user_id)
    for text in items:
        lst = user_list_service.add_item(db, lst.id, ListItemCreate(text=text), user_id)
    return {"ok": True, **_list_detail(lst)}


def _add_list_items(db: Session, user_id: UUID, args: dict) -> dict:
    lst = _find_list(db, user_id, args.get("id"))
    items = _items(args.get("items"))
    if not items:
        raise ValueError("El argumento 'items' es obligatorio")
    for text in items:
        lst = user_list_service.add_item(db, lst.id, ListItemCreate(text=text), user_id)
    return {"ok": True, **_list_detail(lst)}


def _edit_list(db: Session, user_id: UUID, args: dict) -> dict:
    lst = _find_list(db, user_id, args.get("id"))
    changes: dict = {}
    if "name" in args:
        changes["name"] = _text(args["name"], "name", 100)
    if "emoji" in args:
        changes["emoji"] = _text(args["emoji"], "emoji", 8)
    _require_changes(changes)
    lst = user_list_service.update_list(db, lst.id, ListUpdate(**changes), user_id)
    return {"ok": True, **_list_summary(lst)}


def _edit_list_item(db: Session, user_id: UUID, args: dict) -> dict:
    list_id, item_id = _uuid(args.get("list_id")), _uuid(args.get("item_id"))
    changes: dict = {}
    if "text" in args:
        changes["text"] = _text(args["text"], "text", 200)
    if "done" in args:
        changes["is_done"] = _bool(args["done"], "done")
    _require_changes(changes)
    lst = user_list_service.update_item(db, list_id, item_id, ListItemUpdate(**changes), user_id)
    if lst is None:
        raise ValueError("El elemento no existe")
    return {"ok": True, **_list_detail(lst)}


def _expense_summary(expense: Any) -> dict:
    return {
        "id": str(expense.id),
        "name": expense.name,
        "amount": _num(expense.amount),
        "total_charged": _num(expense.total_amount),
        "shared_with": [s["person_name"] if isinstance(s, dict) else s.person_name for s in expense.shares],
        "date": _iso(expense.date),
        "payment_method": getattr(expense.payment_method, "value", expense.payment_method),
        "category": expense.category,
    }


def _income_summary(income: Any) -> dict:
    return {
        "id": str(income.id),
        "description": income.description,
        "amount": _num(income.amount),
        "date": _iso(income.date),
        "category": income.category,
    }


def _list_movements(db: Session, user_id: UUID, args: dict) -> dict:
    needle = (_search(args) or "").lower()

    def recent(rows: list, name: str) -> list:
        found = [r for r in rows if needle in f"{getattr(r, name)} {r.category or ''}".lower()]
        return sorted(found, key=lambda r: (r.date, r.created_at), reverse=True)[:30]

    return {
        "expenses": [_expense_summary(e) for e in recent(expense_service.get_expenses(db, user_id), "name")],
        "incomes": [_income_summary(i) for i in recent(income_service.get_incomes(db, user_id), "description")],
    }


def _movement_changes(args: dict, name_field: str) -> dict:
    changes: dict = {}
    if name_field in args:
        changes[name_field] = _text(args[name_field], name_field, 200)
    if "amount" in args:
        changes["amount"] = _amount(args["amount"])
    if "date" in args:
        if args["date"] in (None, ""):
            raise ValueError("La fecha no puede quedar vacía")
        changes["date"] = _date(args["date"])
    if "category" in args:
        changes["category"] = _text(args["category"], "category", 50)
    _require_changes(changes)
    return changes


def _edit_expense(db: Session, user_id: UUID, args: dict) -> dict:
    expense_id = _uuid(args.get("id"))
    changes = _movement_changes(args, "name")
    expense = expense_service.update_expense(db, expense_id, ExpenseUpdate(**changes), user_id)
    if expense is None:
        raise ValueError("El gasto no existe")
    return {"ok": True, **_expense_summary(expense)}


def _edit_income(db: Session, user_id: UUID, args: dict) -> dict:
    income_id = _uuid(args.get("id"))
    changes = _movement_changes(args, "description")
    income = income_service.update_income(db, user_id, income_id, IncomeUpdate(**changes))
    if income is None:
        raise ValueError("El ingreso no existe")
    return {"ok": True, **_income_summary(income)}


_HANDLERS: dict[str, Callable[[Session, UUID, dict], dict]] = {
    "list_reminders": _list_reminders,
    "get_reminder": _get_reminder,
    "edit_reminder": _edit_reminder,
    "get_event": _get_event,
    "edit_event": _edit_event,
    "get_note": _get_note,
    "edit_note": _edit_note,
    "list_habits": _list_habits,
    "edit_habit": _edit_habit,
    "list_lists": _list_lists,
    "get_list": _get_list,
    "create_list": _create_list,
    "add_list_items": _add_list_items,
    "edit_list": _edit_list,
    "edit_list_item": _edit_list_item,
    "list_movements": _list_movements,
    "edit_expense": _edit_expense,
    "edit_income": _edit_income,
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
