package usecase

import (
	"context"

	"github.com/google/uuid"
	"github.com/mescherbulp/pet-productivity/internal/domain"
)

type analyticsUseCase struct {
	repo domain.AnalyticsRepository
}

func NewAnalyticsUseCase(repo domain.AnalyticsRepository) domain.AnalyticsUseCase {
	return &analyticsUseCase{repo: repo}
}

func (u *analyticsUseCase) GetSummary(ctx context.Context, userID uuid.UUID) (*domain.AnalyticsSummary, error) {
	// 1. Финансы
	financeStats, err := u.repo.GetFinanceSummary(ctx, userID)
	if err != nil {
		return nil, err
	}

	// 2. Таймер
	focusedMinutes, err := u.repo.GetPomodoroTotalTime(ctx, userID)
	if err != nil {
		return nil, err
	}

	// 3. Привычки
	habitPoints, err := u.repo.GetHabitsTotalPoints(ctx, userID)
	if err != nil {
		return nil, err
	}

	// 4. Тэги
	pgTags, err := u.repo.GetExpensesByTag(ctx, userID)
	if err != nil {
		return nil, err
	}

	tagsResult := make([]domain.ExpenseByTag, len(pgTags))
	for i, t := range pgTags {
		tagsResult[i] = domain.ExpenseByTag{
			Tag:   t.Tag,
			Total: t.Total,
		}
	}

	return &domain.AnalyticsSummary{
		IncomeThisMonth:     financeStats.Income,
		ExpenseThisMonth:    financeStats.Expense, // Расходы у нас с минусом, так что оставим как есть
		TotalFocusedMinutes: focusedMinutes,
		TotalHabitPoints:    habitPoints,
		ExpensesByTag:       tagsResult,
	}, nil
}