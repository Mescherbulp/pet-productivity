package domain

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/mescherbulp/pet-productivity/internal/repository/postgres"
)

type ExpenseByTag struct {
	Tag   string  `json:"tag"`
	Total float64 `json:"total"`
}

// Структура, которую мы отдадим на фронтенд
type AnalyticsSummary struct {
	IncomeThisMonth     float64        `json:"income_this_month"`
	ExpenseThisMonth    float64        `json:"expense_this_month"`
	TotalFocusedMinutes int32          `json:"total_focused_minutes"`
	TotalHabitPoints    int32          `json:"total_habit_points"`
	ExpensesByTag       []ExpenseByTag `json:"expenses_by_tag"`
}

// Интерфейс репозитория (sqlc сгенерировал все эти методы)
type AnalyticsRepository interface {
	GetFinanceSummary(ctx context.Context, arg postgres.GetFinanceSummaryParams) (postgres.GetFinanceSummaryRow, error)
	GetPomodoroTotalTime(ctx context.Context, userID uuid.UUID) (int32, error)
	GetHabitsTotalPoints(ctx context.Context, userID uuid.UUID) (int32, error)
	GetExpensesByTag(ctx context.Context, arg postgres.GetExpensesByTagParams) ([]postgres.GetExpensesByTagRow, error)
}

type AnalyticsUseCase interface {
	GetSummary(ctx context.Context, userID uuid.UUID, monthStart, monthEnd time.Time) (*AnalyticsSummary, error)
}
