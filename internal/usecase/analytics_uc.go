package usecase

import (
	"context"
	"math"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/mescherbulp/pet-productivity/internal/domain"
	"github.com/mescherbulp/pet-productivity/internal/repository/postgres"
)

type analyticsUseCase struct {
	repo domain.AnalyticsRepository
}

func NewAnalyticsUseCase(repo domain.AnalyticsRepository) domain.AnalyticsUseCase {
	return &analyticsUseCase{repo: repo}
}

func (u *analyticsUseCase) GetSummary(ctx context.Context, userID uuid.UUID, monthStart, monthEnd time.Time) (*domain.AnalyticsSummary, error) {
	startTime := pgtype.Timestamptz{Time: monthStart, Valid: true}
	endTime := pgtype.Timestamptz{Time: monthEnd, Valid: true}

	// 1. Финансы за выбранный месяц
	financeStats, err := u.repo.GetFinanceSummary(ctx, postgres.GetFinanceSummaryParams{
		UserID:    userID,
		StartTime: startTime,
		EndTime:   endTime,
	})
	if err != nil {
		return nil, err
	}

	// 2. Таймер (за всё время)
	focusedMinutes, err := u.repo.GetPomodoroTotalTime(ctx, userID)
	if err != nil {
		return nil, err
	}

	// 3. Привычки (за всё время)
	habitPoints, err := u.repo.GetHabitsTotalPoints(ctx, userID)
	if err != nil {
		return nil, err
	}

	// 4. Тэги за выбранный месяц
	pgTags, err := u.repo.GetExpensesByTag(ctx, postgres.GetExpensesByTagParams{
		UserID:    userID,
		StartTime: startTime,
		EndTime:   endTime,
	})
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
		ExpenseThisMonth:    math.Abs(financeStats.Expense),
		TotalFocusedMinutes: focusedMinutes,
		TotalHabitPoints:    habitPoints,
		ExpensesByTag:       tagsResult,
	}, nil
}
