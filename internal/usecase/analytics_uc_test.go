package usecase

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/mescherbulp/pet-productivity/internal/repository/postgres"
)

type fakeAnalyticsRepo struct {
	financeParams postgres.GetFinanceSummaryParams
	tagParams     postgres.GetExpensesByTagParams
	financeRow    postgres.GetFinanceSummaryRow
	tagRows       []postgres.GetExpensesByTagRow
	focused       int32
	habitPoints   int32
}

func (f *fakeAnalyticsRepo) GetFinanceSummary(ctx context.Context, arg postgres.GetFinanceSummaryParams) (postgres.GetFinanceSummaryRow, error) {
	f.financeParams = arg
	return f.financeRow, nil
}

func (f *fakeAnalyticsRepo) GetPomodoroTotalTime(ctx context.Context, userID uuid.UUID) (int32, error) {
	return f.focused, nil
}

func (f *fakeAnalyticsRepo) GetHabitsTotalPoints(ctx context.Context, userID uuid.UUID) (int32, error) {
	return f.habitPoints, nil
}

func (f *fakeAnalyticsRepo) GetExpensesByTag(ctx context.Context, arg postgres.GetExpensesByTagParams) ([]postgres.GetExpensesByTagRow, error) {
	f.tagParams = arg
	return f.tagRows, nil
}

func TestGetSummaryPassesMonthBoundsAndNormalizesExpense(t *testing.T) {
	userID := uuid.New()
	monthStart := time.Date(2026, time.November, 1, 0, 0, 0, 0, time.UTC)
	monthEnd := monthStart.AddDate(0, 1, 0)

	repo := &fakeAnalyticsRepo{
		financeRow:  postgres.GetFinanceSummaryRow{Income: 120000, Expense: -54321.5},
		tagRows:     []postgres.GetExpensesByTagRow{{Tag: "еда", Total: 21000}},
		focused:     1860,
		habitPoints: 240,
	}
	uc := NewAnalyticsUseCase(repo)

	summary, err := uc.GetSummary(context.Background(), userID, monthStart, monthEnd)
	if err != nil {
		t.Fatalf("GetSummary returned error: %v", err)
	}

	if summary.IncomeThisMonth != 120000 {
		t.Errorf("income = %v, want 120000", summary.IncomeThisMonth)
	}
	if summary.ExpenseThisMonth != 54321.5 {
		t.Errorf("expense = %v, want positive 54321.5", summary.ExpenseThisMonth)
	}
	if summary.TotalFocusedMinutes != 1860 {
		t.Errorf("focused = %v, want 1860", summary.TotalFocusedMinutes)
	}
	if summary.TotalHabitPoints != 240 {
		t.Errorf("habit points = %v, want 240", summary.TotalHabitPoints)
	}
	if len(summary.ExpensesByTag) != 1 || summary.ExpensesByTag[0].Tag != "еда" {
		t.Errorf("expenses by tag = %v, want one 'еда' entry", summary.ExpensesByTag)
	}

	if !repo.financeParams.StartTime.Time.Equal(monthStart) {
		t.Errorf("finance start = %v, want %v", repo.financeParams.StartTime.Time, monthStart)
	}
	if !repo.financeParams.EndTime.Time.Equal(monthEnd) {
		t.Errorf("finance end = %v, want %v", repo.financeParams.EndTime.Time, monthEnd)
	}
	if !repo.tagParams.StartTime.Time.Equal(monthStart) || !repo.tagParams.EndTime.Time.Equal(monthEnd) {
		t.Errorf("tag bounds = %v..%v, want %v..%v",
			repo.tagParams.StartTime.Time, repo.tagParams.EndTime.Time, monthStart, monthEnd)
	}
}
