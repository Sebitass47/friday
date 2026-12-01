from app.celery_app import celery
from app.core.database import SessionLocal
import app.models  # noqa: F401 — registers all SQLAlchemy mappers before any task runs
import logging
import calendar as cal_mod
from datetime import date, timedelta
from app.core.clock import today_local

logger = logging.getLogger(__name__)


def _current_cycle_start(today: date, cycle_start_day: int) -> date:
    """Return the start date of the financial cycle that contains today."""
    def clamp(y, m, d):
        return date(y, m, min(d, cal_mod.monthrange(y, m)[1]))

    this_cycle = clamp(today.year, today.month, cycle_start_day)
    if today >= this_cycle:
        return this_cycle
    prev_month = today.month - 1 or 12
    prev_year = today.year if today.month > 1 else today.year - 1
    return clamp(prev_year, prev_month, cycle_start_day)


@celery.task(name="app.tasks.check_payment_due_dates")
def check_payment_due_dates():
    """Check all credit cards and push a reminder 3 days before payment_day."""
    from app.services.push_service import check_and_notify_upcoming_payments
    db = SessionLocal()
    try:
        check_and_notify_upcoming_payments(db)
        logger.info("Payment due-date check completed")
    except Exception as e:
        logger.error("Error in check_payment_due_dates: %s", e)
    finally:
        db.close()


@celery.task(name="app.tasks.check_habit_reminders")
def check_habit_reminders(hour: int):
    """Send habit progress push notifications at the given hour (15, 18, 21)."""
    from app.services.push_service import check_and_notify_habits
    db = SessionLocal()
    try:
        check_and_notify_habits(db, hour)
        logger.info("Habit reminders check completed for hour %s", hour)
    except Exception as e:
        logger.error("Error in check_habit_reminders: %s", e)
    finally:
        db.close()


@celery.task(name="app.tasks.send_notification")
def send_notification(user_ids, title, body, url="/", tag="friday"):
    """Queue entry point for 'someone added you to…' pushes (enqueued by the API)."""
    from app.services.push_service import send_push_to_users
    db = SessionLocal()
    try:
        send_push_to_users(db, user_ids, title, body, url=url, tag=tag)
    except Exception as e:
        logger.error("Error in send_notification: %s", e)
        db.rollback()
    finally:
        db.close()


@celery.task(name="app.tasks.flush_resource_changes")
def flush_resource_changes(resource_type, resource_id):
    """Runs ~1 min after the first edit of a shared item and sends one summary push per person."""
    from app.services.notify_service import flush_changes
    db = SessionLocal()
    try:
        flush_changes(db, resource_type, resource_id)
    except Exception as e:
        logger.error("Error in flush_resource_changes: %s", e)
        db.rollback()
    finally:
        db.close()


@celery.task(name="app.tasks.send_weekly_digests")
def send_weekly_digests():
    """Hourly: send the Sunday / Friday summary to users whose configured hour is now."""
    from app.services.digest_service import send_due_digests
    db = SessionLocal()
    try:
        sent = send_due_digests(db)
        logger.info("send_weekly_digests: sent %d digests", sent)
    except Exception as e:
        logger.error("Error in send_weekly_digests: %s", e)
        db.rollback()
    finally:
        db.close()


def _task_subscriptions(db, task):
    """Push subscriptions of the owner AND everyone the task is shared with."""
    from app.models.push_subscription import PushSubscription
    from app.services.share_service import audience_user_ids
    ids = audience_user_ids(db, "task", task.id, task.user_id)
    return db.query(PushSubscription).filter(PushSubscription.user_id.in_(ids)).all()


@celery.task(name="app.tasks.check_task_reminders")
def check_task_reminders():
    """Send push notifications for due todos and upcoming events."""
    from app.services.push_service import send_push
    from app.services.task_service import (
        get_pending_todo_reminders, get_pending_event_reminders,
        get_past_recurring_events, _advance_recurring_task, _event_due_dt,
    )
    from app.models.push_subscription import PushSubscription
    from datetime import datetime, timezone, timedelta

    db = SessionLocal()
    try:
        now = datetime.now(timezone.utc)

        # ── Todo reminders ────────────────────────────────────────────────────
        for task in get_pending_todo_reminders(db):
            subs = _task_subscriptions(db, task)
            reminder_dt = task.reminder_at

            # Day-before notification
            if (
                task.remind_day_before
                and not task.reminded_day_before
                and reminder_dt
                and now >= reminder_dt - timedelta(days=1)
                and now < reminder_dt
            ):
                for sub in subs:
                    alive = send_push(sub, f"🔔 Mañana: {task.title}", "Tienes una tarea para mañana", url="/recordatorios", tag=f"todo-pre-{task.id}")
                    if not alive:
                        db.delete(sub)
                task.reminded_day_before = True

            # Main notification
            if not task.reminded_main and reminder_dt and now >= reminder_dt:
                for sub in subs:
                    alive = send_push(sub, f"✅ {task.title}", task.notes or "Es hora de esta tarea", url="/recordatorios", tag=f"todo-{task.id}")
                    if not alive:
                        db.delete(sub)
                task.reminded_main = True

        # ── Event reminders ───────────────────────────────────────────────────
        for task in get_pending_event_reminders(db):
            due_dt = _event_due_dt(task)
            if not due_dt:
                continue
            subs = _task_subscriptions(db, task)

            if not task.reminded_3d and now >= due_dt - timedelta(days=3):
                for sub in subs:
                    alive = send_push(sub, f"📅 En 3 días: {task.title}", f"El {task.due_date.strftime('%d/%m')} {'a las ' + task.due_time.strftime('%H:%M') if task.due_time else ''}", url="/events", tag=f"event-3d-{task.id}")
                    if not alive:
                        db.delete(sub)
                task.reminded_3d = True

            if not task.reminded_1d and now >= due_dt - timedelta(days=1):
                for sub in subs:
                    alive = send_push(sub, f"📅 Mañana: {task.title}", f"{'A las ' + task.due_time.strftime('%H:%M') if task.due_time else 'Todo el día'}", url="/events", tag=f"event-1d-{task.id}")
                    if not alive:
                        db.delete(sub)
                task.reminded_1d = True

            if not task.reminded_1h and now >= due_dt - timedelta(hours=1):
                for sub in subs:
                    alive = send_push(sub, f"⏰ En 1 hora: {task.title}", task.location or "", url="/events", tag=f"event-1h-{task.id}")
                    if not alive:
                        db.delete(sub)
                task.reminded_1h = True

        # ── Advance recurring events whose date has passed ────────────────────
        for task in get_past_recurring_events(db):
            _advance_recurring_task(task)
            logger.info("Advanced recurring event '%s' to next occurrence: %s", task.title, task.due_date)

        db.commit()
        logger.info("Task reminders check completed")
    except Exception as e:
        logger.error("Error in check_task_reminders: %s", e)
        db.rollback()
    finally:
        db.close()


@celery.task(name="app.tasks.auto_complete_overdue_recurring_tasks")
def auto_complete_overdue_recurring_tasks():
    """Midnight cron: advance recurring todos whose due_date passed and were never completed."""
    from app.services.task_service import _advance_recurring_task
    from app.services import activity_service
    from app.models.activity_log import TASK_MISSED
    from app.models.task import Task

    db = SessionLocal()
    try:
        today = today_local()
        tasks = (
            db.query(Task)
            .filter(
                Task.is_event == False,
                Task.is_completed == False,
                Task.recurrence != None,
                Task.recurrence != 'none',
                Task.due_date < today,
            )
            .all()
        )
        for task in tasks:
            prev_date = task.due_date
            activity_service.log(db, task.user_id, TASK_MISSED, task.id, prev_date)
            _advance_recurring_task(task)
            logger.info("Auto-advanced recurring task '%s' from %s to %s", task.title, prev_date, task.due_date)
        db.commit()
        logger.info("auto_complete_overdue_recurring_tasks: advanced %d tasks", len(tasks))
    except Exception as e:
        logger.error("Error in auto_complete_overdue_recurring_tasks: %s", e)
        db.rollback()
    finally:
        db.close()


@celery.task(name="app.tasks.charge_recurring_expenses")
def charge_recurring_expenses():
    """
    Daily task: for each recurring expense linked to a credit card, charge the
    amount to current_balance_used if we haven't done so in the user's current
    financial cycle (determined by their cycle_start_day in monthly_income).
    """
    from decimal import Decimal
    from app.models.recurring_expense import RecurringExpense
    from app.models.account import Account, AccountType
    from app.models.monthly_income import MonthlyIncome
    from app.models.people import RecurringShare
    from app.services import debt_service

    db = SessionLocal()
    try:
        today = today_local()
        charged = 0

        # Card-linked recurrings, plus any that are split with someone (even without a card)
        has_shares = db.query(RecurringShare.recurring_id).distinct()
        expenses = (
            db.query(RecurringExpense)
            .filter((RecurringExpense.account_id.isnot(None)) | (RecurringExpense.id.in_(has_shares)))
            .all()
        )

        for expense in expenses:
            account = (
                db.query(Account).filter(Account.id == expense.account_id).first() if expense.account_id else None
            )
            is_card = bool(account and account.account_type == AccountType.CREDIT_CARD)
            split = debt_service.recurring_total(db, expense) > Decimal(str(expense.amount))
            if not is_card and not split:
                continue

            mi = db.query(MonthlyIncome).filter(MonthlyIncome.user_id == expense.user_id).first()
            cycle_start_day = mi.cycle_start_day if mi else 1
            current_cycle_start = _current_cycle_start(today, cycle_start_day)

            already_charged = (
                expense.last_charged_date is not None
                and expense.last_charged_date >= current_cycle_start
            )
            if already_charged:
                continue

            if is_card:
                # The bank charges your part + everyone else's
                total = debt_service.recurring_total(db, expense)
                account.current_balance_used = (account.current_balance_used or Decimal(0)) + total
                if account.credit_limit:
                    account.available_credit = account.credit_limit - account.current_balance_used
            expense.last_charged_date = today
            debt_service.record_recurring_charge(db, expense.user_id, expense, today)
            charged += 1

        db.commit()
        logger.info("charge_recurring_expenses: charged %d expenses", charged)
    except Exception as e:
        logger.error("Error in charge_recurring_expenses: %s", e)
        db.rollback()
    finally:
        db.close()


from app.services.projection_service import DEBT_CATEGORY, DEBT_EXPENSE_NAME  # noqa: E402


@celery.task(name="app.tasks.carry_over_negative_balance")
def carry_over_negative_balance():
    """
    Runs every night at 23:55 (Mexico City). For each user whose financial cycle
    ends today, if the available balance is negative, create a cash expense in the
    next cycle (dated on its first day) for the amount owed, so the debt carries over.
    The user can delete that expense if they don't want it.
    """
    from decimal import Decimal
    from app.models.expense import Expense
    from app.models.enums import PaymentMethod
    from app.models.monthly_income import MonthlyIncome
    from app.services.projection_service import calculate_projection
    from app.services.settings_service import carry_debt_forward

    db = SessionLocal()
    try:
        today = today_local()
        next_start = today + timedelta(days=1)
        created = 0

        for mi in db.query(MonthlyIncome).all():
            # Only users whose cycle ends today (tomorrow starts a new cycle)
            if _current_cycle_start(next_start, mi.cycle_start_day or 1) != next_start:
                continue

            if not carry_debt_forward(db, mi.user_id):
                continue

            already = db.query(Expense).filter(
                Expense.user_id == mi.user_id,
                Expense.date == next_start,
                Expense.category == DEBT_CATEGORY,
                Expense.name == DEBT_EXPENSE_NAME,
            ).first()
            if already:
                continue

            current = calculate_projection(db, mi.user_id, months=1).months[0]
            available = Decimal(str(current.available))
            if available >= 0:
                continue

            db.add(Expense(
                user_id=mi.user_id,
                account_id=None,
                name=DEBT_EXPENSE_NAME,
                amount=-available,
                date=next_start,
                payment_method=PaymentMethod.CASH,
                category=DEBT_CATEGORY,
            ))
            created += 1

        db.commit()
        logger.info("carry_over_negative_balance: created %d debt expenses", created)
    except Exception as e:
        logger.error("Error in carry_over_negative_balance: %s", e)
        db.rollback()
    finally:
        db.close()
