from datetime import date, datetime, time, timedelta, timezone
from typing import List, Optional
from uuid import UUID
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import and_, or_, func

from app.models.task import Task, Subtask
from app.schemas.task import TaskCreate, TaskUpdate, SubtaskCreate, SubtaskUpdate
from app.models.share import RESOURCE_TASK
from app.models.activity_log import TASK_DONE
from app.services import share_service, activity_service, notify_service


def _access(db: Session, user_id: UUID):
    """Tasks the user owns OR that were shared with them."""
    return or_(Task.user_id == user_id, Task.id.in_(share_service.shared_resource_ids(db, user_id, RESOURCE_TASK)))


def _last_day():
    """SQL: the day an item ends (multi-day events) or happens."""
    return func.coalesce(Task.end_date, Task.due_date)


def _normalize_span(task: Task) -> None:
    """Keep start/end coherent. Raises ValueError when the end comes before the start."""
    if not task.is_event or not task.due_date:
        task.end_date = None
        task.end_time = None
        return
    if task.end_date:
        if task.end_date < task.due_date:
            raise ValueError("La fecha final no puede ser antes de la inicial")
        if task.end_date == task.due_date:
            task.end_date = None
    if task.end_date:
        # Multi-day events are all-day
        task.due_time = None
        task.end_time = None
    elif not task.due_time:
        task.end_time = None
    elif task.end_time and task.end_time <= task.due_time:
        raise ValueError("La hora final debe ser después de la inicial")


def _shift_end(task: Task, changes: dict, old_date: Optional[date], old_time: Optional[time]) -> None:
    """Moving only the start keeps the duration (e.g. the assistant changing just the date or time)."""
    if "end_date" not in changes and task.end_date and old_date and task.due_date:
        task.end_date = task.end_date + (task.due_date - old_date)
    if "end_time" not in changes and task.end_time and old_time and task.due_time and task.due_time != old_time:
        base = date(2000, 1, 1)
        moved = datetime.combine(base, task.end_time) + (
            datetime.combine(base, task.due_time) - datetime.combine(base, old_time)
        )
        task.end_time = moved.time() if moved.date() == base and moved.time() > task.due_time else None


def get_tasks(
    db: Session,
    user_id: UUID,
    is_event: bool = False,
    label: Optional[str] = None,
    search: Optional[str] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
) -> List[Task]:
    q = (
        db.query(Task)
        .options(joinedload(Task.subtasks))
        .filter(_access(db, user_id), Task.is_event == is_event)
    )
    if label:
        q = q.filter(Task.label == label)
    if date_from:
        q = q.filter(_last_day() >= date_from)
    if date_to:
        q = q.filter(Task.due_date <= date_to)
    if search:
        q = q.filter(Task.title.ilike(f"%{search}%"))
    else:
        # Only hide completed tasks when not doing a search or date range lookup
        if not date_from and not date_to:
            q = q.filter(Task.is_completed == False)
    tasks = q.order_by(Task.due_date.asc().nullslast(), Task.created_at.desc()).all()
    share_service.annotate(db, RESOURCE_TASK, tasks, user_id)
    return tasks


def get_task(db: Session, task_id: UUID, user_id: UUID) -> Optional[Task]:
    task = (
        db.query(Task)
        .options(joinedload(Task.subtasks))
        .filter(Task.id == task_id, _access(db, user_id))
        .first()
    )
    if task:
        share_service.annotate(db, RESOURCE_TASK, [task], user_id)
    return task


def create_task(db: Session, data: TaskCreate, user_id: UUID) -> Task:
    task = Task(user_id=user_id, **data.model_dump())
    _normalize_span(task)
    db.add(task)
    db.commit()
    db.refresh(task)
    return get_task(db, task.id, user_id)


def update_task(db: Session, task_id: UUID, data: TaskUpdate, user_id: UUID) -> Optional[Task]:
    task = db.query(Task).filter(Task.id == task_id, _access(db, user_id)).first()
    if not task:
        return None
    was_completed = task.is_completed
    old_date, old_time = task.due_date, task.due_time
    changes = data.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(task, field, value)
    _shift_end(task, changes, old_date, old_time)
    _normalize_span(task)
    if not task.is_event and task.is_completed != was_completed:
        if task.is_completed:
            activity_service.log(db, user_id, TASK_DONE, task.id, task.due_date)
        else:
            activity_service.unlog(db, TASK_DONE, task.id)
    # Reset notification flags when reminder changes
    if data.reminder_at is not None:
        task.reminded_main = False
        task.reminded_day_before = False
    if data.due_date is not None or data.due_time is not None:
        task.reminded_3d = False
        task.reminded_1d = False
        task.reminded_1h = False
    db.commit()
    db.refresh(task)
    notify_service.record_change(db, user_id, RESOURCE_TASK, task.id)
    return get_task(db, task_id, user_id)


def delete_task(db: Session, task_id: UUID, user_id: UUID) -> bool:
    # Only the owner can delete; recipients "leave" via the unshare endpoint
    task = db.query(Task).filter(Task.id == task_id, Task.user_id == user_id).first()
    if not task:
        return False
    share_service.delete_shares_for(db, RESOURCE_TASK, task.id)
    db.delete(task)
    db.commit()
    return True


def complete_task(db: Session, task_id: UUID, user_id: UUID) -> Optional[Task]:
    task = db.query(Task).filter(Task.id == task_id, _access(db, user_id)).first()
    if not task:
        return None

    if not task.is_completed and task.recurrence and task.recurrence != 'none' and task.due_date:
        # Recurring task: advance to next occurrence instead of marking permanently complete
        activity_service.log(db, user_id, TASK_DONE, task.id, task.due_date)
        _advance_recurring_task(task)
        for sub in task.subtasks:
            sub.is_completed = False
    else:
        task.is_completed = not task.is_completed
        if not task.is_event:
            if task.is_completed:
                activity_service.log(db, user_id, TASK_DONE, task.id, task.due_date)
            else:
                activity_service.unlog(db, TASK_DONE, task.id)

    db.commit()
    db.refresh(task)
    notify_service.record_change(db, user_id, RESOURCE_TASK, task.id)
    return get_task(db, task_id, user_id)


# ── Subtasks ─────────────────────────────────────────────────────────────────

def create_subtask(db: Session, task_id: UUID, data: SubtaskCreate, user_id: UUID) -> Optional[Subtask]:
    task = db.query(Task).filter(Task.id == task_id, _access(db, user_id)).first()
    if not task:
        return None
    sub = Subtask(task_id=task_id, **data.model_dump())
    db.add(sub)
    db.commit()
    db.refresh(sub)
    notify_service.record_change(db, user_id, RESOURCE_TASK, task_id)
    return sub


def update_subtask(db: Session, task_id: UUID, subtask_id: UUID, data: SubtaskUpdate, user_id: UUID) -> Optional[Subtask]:
    task = db.query(Task).filter(Task.id == task_id, _access(db, user_id)).first()
    if not task:
        return None
    sub = db.query(Subtask).filter(Subtask.id == subtask_id, Subtask.task_id == task_id).first()
    if not sub:
        return None
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(sub, field, value)
    db.commit()
    db.refresh(sub)
    notify_service.record_change(db, user_id, RESOURCE_TASK, task_id)
    return sub


def delete_subtask(db: Session, task_id: UUID, subtask_id: UUID, user_id: UUID) -> bool:
    task = db.query(Task).filter(Task.id == task_id, _access(db, user_id)).first()
    if not task:
        return False
    sub = db.query(Subtask).filter(Subtask.id == subtask_id, Subtask.task_id == task_id).first()
    if not sub:
        return False
    db.delete(sub)
    db.commit()
    notify_service.record_change(db, user_id, RESOURCE_TASK, task_id)
    return True


# ── Notification helpers ──────────────────────────────────────────────────────

def get_pending_todo_reminders(db: Session) -> List[Task]:
    """Tasks (not events) whose reminder_at is past but not yet notified."""
    now = datetime.now(timezone.utc)
    return (
        db.query(Task)
        .filter(
            Task.is_event == False,
            Task.is_completed == False,
            or_(
                and_(Task.reminder_at <= now, Task.reminded_main == False),
                and_(
                    Task.remind_day_before == True,
                    Task.reminder_at != None,
                    Task.reminder_at >= now,
                    Task.reminder_at <= now + timedelta(hours=25),
                    Task.reminded_day_before == False,
                ),
            ),
        )
        .all()
    )


def get_pending_event_reminders(db: Session) -> List[Task]:
    """Events whose due datetime is approaching but not yet notified at each threshold."""
    now = datetime.now(timezone.utc)
    tasks = (
        db.query(Task)
        .filter(
            Task.is_event == True,
            Task.due_date != None,
            or_(
                Task.reminded_3d == False,
                Task.reminded_1d == False,
                Task.reminded_1h == False,
            ),
        )
        .all()
    )
    result = []
    for t in tasks:
        due_dt = _event_due_dt(t)
        if due_dt and due_dt > now:
            result.append(t)
    return result


def _event_due_dt(task: Task) -> Optional[datetime]:
    from zoneinfo import ZoneInfo
    if not task.due_date:
        return None
    tz = ZoneInfo("America/Mexico_City")
    if task.due_time:
        naive = datetime.combine(task.due_date, task.due_time)
        return naive.replace(tzinfo=tz).astimezone(timezone.utc)
    else:
        # All-day events: anchor to 9:00 AM Mexico City time
        local_dt = datetime.combine(task.due_date, time(9, 0)).replace(tzinfo=tz)
        return local_dt.astimezone(timezone.utc)


def _advance_recurring_task(task: Task) -> None:
    """Advance due_date and reminder_at to the next occurrence and reset notification flags."""
    import calendar as cal
    from zoneinfo import ZoneInfo

    if not task.recurrence or task.recurrence == 'none':
        return

    tz = ZoneInfo("America/Mexico_City")

    if task.recurrence in ('daily', 'weekly'):
        delta = timedelta(days=1) if task.recurrence == 'daily' else timedelta(weeks=1)
        if task.due_date:
            task.due_date = task.due_date + delta
        if task.end_date:
            task.end_date = task.end_date + delta
        if task.reminder_at:
            task.reminder_at = task.reminder_at + delta

    elif task.recurrence == 'monthly':
        def _next_month(d: date) -> date:
            m = d.month % 12 + 1
            y = d.year + (1 if d.month == 12 else 0)
            return date(y, m, min(d.day, cal.monthrange(y, m)[1]))

        new_due = _next_month(task.due_date) if task.due_date else None

        if task.reminder_at and new_due:
            local_dt = task.reminder_at.astimezone(tz)
            new_local = datetime.combine(new_due, local_dt.time()).replace(tzinfo=tz)
            task.reminder_at = new_local.astimezone(timezone.utc)

        if new_due:
            if task.end_date:
                task.end_date = new_due + (task.end_date - task.due_date)
            task.due_date = new_due

    # Reset all notification flags for the next occurrence
    task.reminded_main = False
    task.reminded_day_before = False
    task.reminded_3d = False
    task.reminded_1d = False
    task.reminded_1h = False


def get_past_recurring_events(db: Session) -> List[Task]:
    """Recurring events whose due datetime has passed — ready to advance to next occurrence."""
    now = datetime.now(timezone.utc)
    tasks = (
        db.query(Task)
        .filter(
            Task.is_event == True,
            Task.due_date != None,
            Task.recurrence != None,
            Task.recurrence != 'none',
        )
        .all()
    )
    result = []
    for t in tasks:
        due_dt = _event_due_dt(t)
        # Wait 2 hours after event time before advancing so the 1h notification can fire
        if due_dt and now >= due_dt + timedelta(hours=2):
            result.append(t)
    return result
