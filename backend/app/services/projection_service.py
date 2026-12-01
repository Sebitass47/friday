import calendar as cal_mod
from decimal import Decimal
from datetime import date, timedelta
from app.core.clock import today_local
from typing import List, Optional, Tuple
from uuid import UUID
from sqlalchemy.orm import Session

from app.services.monthly_income_service import get_monthly_income
from app.services.settings_service import carry_debt_forward
from app.services.recurring_expense_service import get_recurring_expenses
from app.services.installment_purchase_service import get_active_installment_purchases
from app.services.savings_goal_service import get_savings_goals
from app.models.recurring_expense import ExpenseFrequency
from app.models.expense import Expense
from app.models.income import Income
from app.models.account import AccountType
from app.models.enums import PaymentMethod
from app.models.credit_payment import CreditPayment
from app.schemas.projection import (
    MonthProjection, ProjectionResponse,
    SimulateInstallmentRequest, SimulationResponse,
)

# The nightly task (app/tasks.py) books the shortfall of a closing cycle as this expense
DEBT_CATEGORY = "Deuda"
DEBT_EXPENSE_NAME = "Deuda del ciclo anterior"

MONTHS_ES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]


# ── Cycle utilities ───────────────────────────────────────────────────────────

def _clamp_day(year: int, month: int, day: int) -> int:
    """Clamp day to the last valid day of the month (handles 29/30/31)."""
    return min(day, cal_mod.monthrange(year, month)[1])


def _cycle_date(year: int, month: int, cycle_start_day: int) -> date:
    return date(year, month, _clamp_day(year, month, cycle_start_day))


def _next_month(year: int, month: int) -> Tuple[int, int]:
    if month == 12:
        return year + 1, 1
    return year, month + 1


def _prev_month(year: int, month: int) -> Tuple[int, int]:
    if month == 1:
        return year - 1, 12
    return year, month - 1


def _next_cycle_start(cycle_start: date, cycle_start_day: int) -> date:
    ny, nm = _next_month(cycle_start.year, cycle_start.month)
    return _cycle_date(ny, nm, cycle_start_day)


def _current_cycle_start(today: date, cycle_start_day: int) -> date:
    """Return the start date of the cycle that contains today."""
    this_cycle = _cycle_date(today.year, today.month, cycle_start_day)
    if today >= this_cycle:
        return this_cycle
    py, pm = _prev_month(today.year, today.month)
    return _cycle_date(py, pm, cycle_start_day)


def _nth_cycle_bounds(n: int, today: date, cycle_start_day: int) -> Tuple[date, date]:
    """Return (start, end) for the n-th cycle from current (0 = current)."""
    start = _current_cycle_start(today, cycle_start_day)
    for _ in range(n):
        start = _next_cycle_start(start, cycle_start_day)
    end = _next_cycle_start(start, cycle_start_day) - timedelta(days=1)
    return start, end


def _cycle_label(cycle_start: date, cycle_start_day: int) -> str:
    if cycle_start_day == 1:
        return cycle_start.strftime("%-d %b %Y") if False else \
            f"{MONTHS_ES[cycle_start.month - 1]} {cycle_start.year}"
    end = _next_cycle_start(cycle_start, cycle_start_day) - timedelta(days=1)
    return (
        f"{cycle_start.day} {MONTHS_ES[cycle_start.month - 1]} – "
        f"{end.day} {MONTHS_ES[end.month - 1]}"
    )


# ── Per-cycle calculations ────────────────────────────────────────────────────

def _recurring_cost_for_cycle(expenses, cycle_start: date, cycle_end: date) -> Decimal:
    total = Decimal("0")
    cycle_days = (cycle_end - cycle_start).days + 1
    for expense in expenses:
        if expense.frequency == ExpenseFrequency.MONTHLY:
            total += expense.amount
        elif expense.frequency == ExpenseFrequency.WEEKLY:
            total += expense.amount * (cycle_days // 7)
        elif expense.frequency == ExpenseFrequency.CUSTOM and expense.interval_days:
            total += expense.amount * max(1, cycle_days // expense.interval_days)
    return total


def _first_payment_cycle(purchase, cycle_start_day: int) -> int:
    """Ordinal (year*12 + month of its start) of the cycle that pays the MSI's first installment.

    With a card, the purchase date lands on a statement (same cut-off rule as card expenses) and a cycle
    collects the statements that close in the month it ends, exactly like `_credit_expenses_by_statement_month`.
    So buying on the 13th with the cut-off on the 10th puts the first payment a cycle later than the purchase.
    Without a card there is no statement: the first payment is in the cycle that contains the date.
    """
    card = purchase.account
    if card is not None and card.closing_day:
        from app.services.expense_service import _calculate_credit_statement_month
        month, year = _calculate_credit_statement_month(purchase.start_date, card.closing_day)
        # a cycle that starts after the 1st ends in the following calendar month
        return year * 12 + month - (1 if cycle_start_day > 1 else 0)
    cycle = _current_cycle_start(purchase.start_date, cycle_start_day)
    return cycle.year * 12 + cycle.month


def _installment_cost_for_cycle(
    purchases, cycle_start: date, cycle_start_day: int, today: date
) -> Decimal:
    """
    Attribute installments to cycles based on the number of cycle boundaries
    elapsed since the purchase date.

    Marking an installment as paid this cycle is only visual: it still counts as a
    commitment of the current cycle (paying it records no expense), and the
    decrement it caused is undone when attributing installments to other cycles.
    """
    total = Decimal("0")
    current_start = _current_cycle_start(today, cycle_start_day)
    current_end = _next_cycle_start(current_start, cycle_start_day) - timedelta(days=1)
    current_months = {
        (current_start.month, current_start.year),
        (current_end.month, current_end.year),
    }
    for p in purchases:
        # Cycles elapsed = months between the cycle of the first payment and the target cycle
        cycles_elapsed = (cycle_start.year * 12 + cycle_start.month) - _first_payment_cycle(p, cycle_start_day)
        if 0 <= cycles_elapsed < p.total_installments:
            installment_number = cycles_elapsed + 1
            paid_installments = p.total_installments - p.remaining_installments
            paid_this_cycle = (p.paid_month, p.paid_year) in current_months
            if paid_this_cycle:
                paid_installments -= 1
            if installment_number > paid_installments or (
                paid_this_cycle and cycle_start == current_start
            ):
                total += p.monthly_amount
    return total


def _savings_cost_for_cycle(goals, cycle_start: date, cycle_end: date, today: date) -> Decimal:
    total = Decimal("0")
    is_current = cycle_start <= today <= cycle_end
    # Months covered by this cycle (may span two calendar months)
    cycle_months = {(cycle_start.month, cycle_start.year)}
    if cycle_end.month != cycle_start.month or cycle_end.year != cycle_start.year:
        cycle_months.add((cycle_end.month, cycle_end.year))
    for g in goals:
        if is_current:
            contributed_in_cycle = (g.contributed_month, g.contributed_year) in cycle_months
            if contributed_in_cycle:
                total += g.last_contribution_amount or Decimal("0")
        else:
            total += g.monthly_contribution
    return total


def _monthly_income_counts(income_record) -> bool:
    """Returns False only when the monthly income is explicitly assigned to a savings account."""
    if income_record is None or income_record.account is None:
        return True
    return income_record.account.account_type != AccountType.SAVINGS


def _extra_income_for_cycle(
    db: Session, user_id: UUID, cycle_start: date, cycle_end: date
) -> Decimal:
    """Sum of point incomes in this cycle that are NOT in a savings account."""
    from sqlalchemy.orm import joinedload
    incomes = (
        db.query(Income)
        .options(joinedload(Income.account))
        .filter(
            Income.user_id == user_id,
            Income.date >= cycle_start,
            Income.date <= cycle_end,
        )
        .all()
    )
    total = Decimal("0")
    for inc in incomes:
        if inc.account is None or inc.account.account_type == AccountType.CHECKING:
            total += Decimal(str(inc.amount))
    return total


def _cash_debit_spent_for_cycle(
    db: Session, user_id: UUID, cycle_start: date, cycle_end: date
) -> Decimal:
    expenses = db.query(Expense).filter(
        Expense.user_id == user_id,
        Expense.payment_method.in_([PaymentMethod.CASH, PaymentMethod.DEBIT]),
        Expense.date >= cycle_start,
        Expense.date <= cycle_end,
    ).all()
    return sum((Decimal(str(e.amount)) for e in expenses), Decimal("0"))


def _credit_payments_for_cycle(
    db: Session, user_id: UUID, cycle_start: date, cycle_end: date
) -> Decimal:
    """Sum credit card payments whose payment_date falls in this cycle."""
    payments = db.query(CreditPayment).filter(
        CreditPayment.user_id == user_id,
        CreditPayment.payment_date >= cycle_start,
        CreditPayment.payment_date <= cycle_end,
    ).all()
    return sum((Decimal(str(p.amount_paid)) for p in payments), Decimal("0"))


def _credit_expenses_by_statement_month(
    db: Session, user_id: UUID, statement_month: int, statement_year: int
) -> Decimal:
    """Sum credit card expenses whose statement month/year matches the given cycle month."""
    expenses = db.query(Expense).filter(
        Expense.user_id == user_id,
        Expense.payment_method == PaymentMethod.CREDIT,
        Expense.credit_statement_month == statement_month,
        Expense.credit_statement_year == statement_year,
    ).all()
    return sum((Decimal(str(e.amount)) for e in expenses), Decimal("0"))


def _booked_debt_for_cycle(db: Session, user_id: UUID, cycle_start: date, cycle_end: date) -> Decimal:
    """Carry-over debt the nightly task already registered inside this cycle (it is counted as a cash expense)."""
    rows = db.query(Expense).filter(
        Expense.user_id == user_id,
        Expense.category == DEBT_CATEGORY,
        Expense.name == DEBT_EXPENSE_NAME,
        Expense.date >= cycle_start,
        Expense.date <= cycle_end,
    ).all()
    return sum((Decimal(str(e.amount)) for e in rows), Decimal("0"))


# ── Projection builder ────────────────────────────────────────────────────────

def _build_cycle_projection(
    db: Session,
    user_id: UUID,
    cycle_start: date,
    cycle_end: date,
    income: Decimal,
    cycle_start_day: int,
    recurring_expenses,
    installments,
    savings_goals,
    today: date,
    monthly_income_counts: bool = True,
    extra_installment: Optional[SimulateInstallmentRequest] = None,
    carried_debt: Decimal = Decimal("0"),
) -> MonthProjection:
    is_current = cycle_start <= today <= cycle_end

    rec_total = _recurring_cost_for_cycle(recurring_expenses, cycle_start, cycle_end)
    inst_total = _installment_cost_for_cycle(installments, cycle_start, cycle_start_day, today)
    sav_total = _savings_cost_for_cycle(savings_goals, cycle_start, cycle_end, today)

    # Credit expenses counted by statement month for ALL cycles (current and future).
    # A cycle Jul 14→Aug 13 collects credit expenses whose statement closes in Aug (cycle_end.month).
    credit_expenses_total = _credit_expenses_by_statement_month(
        db, user_id, cycle_end.month, cycle_end.year
    )

    # Always count registered cash/debit expenses within the cycle range.
    # For the current cycle only look up to today; future cycles use full range
    # (captures pre-registered expenses the user already knows about).
    cash_end = today if is_current else cycle_end
    cash_debit_total = _cash_debit_spent_for_cycle(db, user_id, cycle_start, cash_end)
    extra_income = Decimal("0")
    if is_current:
        extra_income = _extra_income_for_cycle(db, user_id, cycle_start, today)

    effective_income = income if monthly_income_counts else Decimal("0")

    if extra_installment:
        purchase_cycle = _current_cycle_start(extra_installment.start_date, cycle_start_day)
        cycles_elapsed = (
            (cycle_start.year - purchase_cycle.year) * 12
            + (cycle_start.month - purchase_cycle.month)
        )
        if 0 <= cycles_elapsed < extra_installment.total_installments:
            inst_total += extra_installment.monthly_amount

    available = effective_income + extra_income - rec_total - inst_total - sav_total - credit_expenses_total - cash_debit_total - carried_debt

    return MonthProjection(
        month=cycle_start.month,
        year=cycle_start.year,
        label=_cycle_label(cycle_start, cycle_start_day),
        cycle_start=cycle_start,
        cycle_end=cycle_end,
        income=effective_income,
        recurring_expenses=rec_total,
        installments=inst_total,
        savings_contributions=sav_total,
        cash_debit_spent=cash_debit_total,
        credit_spent=credit_expenses_total,
        carried_debt=carried_debt,
        available=available,
    )


# ── Public API ────────────────────────────────────────────────────────────────

def _project_cycles(
    db: Session,
    user_id: UUID,
    months: int,
    simulation: Optional[SimulateInstallmentRequest] = None,
) -> List[MonthProjection]:
    income_record = get_monthly_income(db, user_id)
    income = income_record.amount if income_record else Decimal("0")
    cycle_start_day = income_record.cycle_start_day if income_record else 1
    mi_counts = _monthly_income_counts(income_record)

    recurring = get_recurring_expenses(db, user_id)
    installments = get_active_installment_purchases(db, user_id)
    goals = get_savings_goals(db, user_id)
    carry = carry_debt_forward(db, user_id)

    today = today_local()
    result: List[MonthProjection] = []
    for i in range(months):
        cycle_start, cycle_end = _nth_cycle_bounds(i, today, cycle_start_day)

        # A negative balance has to be paid out of the next cycle. The nightly task turns it into
        # a real expense once the cycle closes; until then we subtract it here. If that expense is
        # already registered inside this cycle it is counted as a cash expense, so don't double it.
        carried = Decimal("0")
        booked = Decimal("0")
        if result:
            booked = _booked_debt_for_cycle(db, user_id, cycle_start, cycle_end)
            if carry and result[-1].available < 0:
                carried = max(Decimal("0"), -result[-1].available - booked)

        proj = _build_cycle_projection(
            db, user_id, cycle_start, cycle_end,
            income, cycle_start_day, recurring, installments, goals, today, mi_counts,
            simulation, carried,
        )
        if booked:
            # Already registered as a cash expense: show it as the "previous cycle debt" line
            # instead of hiding it inside the spent total (available is unchanged).
            proj.cash_debit_spent -= booked
        proj.carried_debt = carried + booked
        result.append(proj)
    return result


def calculate_projection(db: Session, user_id: UUID, months: int = 12) -> ProjectionResponse:
    return ProjectionResponse(months=_project_cycles(db, user_id, months), total_months=months)


def simulate_projection(
    db: Session,
    user_id: UUID,
    simulation: SimulateInstallmentRequest,
    months: int = 12,
) -> SimulationResponse:
    income_record = get_monthly_income(db, user_id)
    cycle_start_day = income_record.cycle_start_day if income_record else 1

    result = _project_cycles(db, user_id, months, simulation)

    sim_purchase_cycle = _current_cycle_start(simulation.start_date, cycle_start_day)
    impact = sum(
        simulation.monthly_amount
        for p in result
        if 0 <= (
            (p.cycle_start.year - sim_purchase_cycle.year) * 12
            + (p.cycle_start.month - sim_purchase_cycle.month)
        ) < simulation.total_installments
    )

    return SimulationResponse(months=result, total_months=months, impact_summary=Decimal(str(impact)))
