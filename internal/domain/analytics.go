package domain

import (
	"context"
	"github.com/google/uuid"
	"github.com/mescherbulp/pet-productivity/internal/repository/postgres"
)

// Структура, которую мы отдадим на фронтенд
type AnalyticsSummary struct {
	IncomeThisMonth     float64 `json:"income_this_month"`
	ExpenseThisMonth    float64 `json:"expense_this_month"`
	TotalFocusedMinutes int32   `json:"total_focused_minutes"`
	TotalHabitPoints    int32   `json:"total_habit_points"`
}

// Интерфейс репозитория (sqlc сгенерировал все эти методы)
type AnalyticsRepository interface {
	GetFinanceSummary(ctx context.Context, userID uuid.UUID) (postgres.GetFinanceSummaryRow, error)
	GetPomodoroTotalTime(ctx context.Context, userID uuid.UUID) (int32, error)
	GetHabitsTotalPoints(ctx context.Context, userID uuid.UUID) (int32, error)
}

type AnalyticsUseCase interface {
	GetSummary(ctx context.Context, userID uuid.UUID) (*AnalyticsSummary, error)
}