package domain

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"

	"github.com/mescherbulp/pet-productivity/internal/repository/postgres"
)

var (
	ErrBudgetTagRequired = errors.New("выберите тег")
	ErrBudgetLimit       = errors.New("лимит должен быть больше нуля")
	ErrBudgetTagNotFound = errors.New("такого тега пока нет — сначала добавьте трату с ним")
)

type Budget struct {
	ID           uuid.UUID `json:"id"`
	UserID       uuid.UUID `json:"-"`
	Tag          string    `json:"tag"`
	MonthlyLimit float64   `json:"monthly_limit"`
	Spent        float64   `json:"spent"`
	CreatedAt    time.Time `json:"created_at"`
}

type BudgetRepository interface {
	ListBudgets(ctx context.Context, arg postgres.ListBudgetsParams) ([]postgres.ListBudgetsRow, error)
	UpsertBudget(ctx context.Context, arg postgres.UpsertBudgetParams) (postgres.UpsertBudgetRow, error)
	DeleteBudget(ctx context.Context, arg postgres.DeleteBudgetParams) error
	ListTags(ctx context.Context, userID uuid.UUID) ([]postgres.ListTagsRow, error)
}

type BudgetUseCase interface {
	GetBudgets(ctx context.Context, userID uuid.UUID, monthStart, monthEnd time.Time) ([]Budget, error)
	SetBudget(ctx context.Context, userID uuid.UUID, tag string, monthlyLimit float64) (*Budget, error)
	DeleteBudget(ctx context.Context, userID, budgetID uuid.UUID) error
}
