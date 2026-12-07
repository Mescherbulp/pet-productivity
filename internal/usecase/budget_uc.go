package usecase

import (
	"context"
	"math"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/mescherbulp/pet-productivity/internal/domain"
	"github.com/mescherbulp/pet-productivity/internal/repository/postgres"
)

type budgetUseCase struct {
	repo domain.BudgetRepository
}

func NewBudgetUseCase(repo domain.BudgetRepository) domain.BudgetUseCase {
	return &budgetUseCase{repo: repo}
}

func (u *budgetUseCase) GetBudgets(ctx context.Context, userID uuid.UUID, monthStart, monthEnd time.Time) ([]domain.Budget, error) {
	rows, err := u.repo.ListBudgets(ctx, postgres.ListBudgetsParams{
		UserID:    userID,
		StartTime: pgtype.Timestamptz{Time: monthStart, Valid: true},
		EndTime:   pgtype.Timestamptz{Time: monthEnd, Valid: true},
	})
	if err != nil {
		return nil, err
	}

	budgets := make([]domain.Budget, 0, len(rows))
	for _, row := range rows {
		budgets = append(budgets, domain.Budget{
			ID:           row.ID,
			UserID:       row.UserID,
			Tag:          row.Tag,
			MonthlyLimit: row.MonthlyLimit,
			Spent:        row.Spent,
			CreatedAt:    row.CreatedAt.Time,
		})
	}

	return budgets, nil
}

func (u *budgetUseCase) SetBudget(ctx context.Context, userID uuid.UUID, tag string, monthlyLimit float64) (*domain.Budget, error) {
	tag = strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(tag), "#"))
	if tag == "" {
		return nil, domain.ErrBudgetTagRequired
	}
	if monthlyLimit <= 0 || math.IsNaN(monthlyLimit) || math.IsInf(monthlyLimit, 0) {
		return nil, domain.ErrBudgetLimit
	}

	// Бюджет можно повесить только на уже существующий тег, чтобы не плодить пустые.
	tags, err := u.repo.ListTags(ctx, userID)
	if err != nil {
		return nil, err
	}
	found := false
	for _, t := range tags {
		if t.Tag == tag {
			found = true
			break
		}
	}
	if !found {
		return nil, domain.ErrBudgetTagNotFound
	}

	limit := pgtype.Numeric{}
	if err := limit.Scan(strconv.FormatFloat(monthlyLimit, 'f', 2, 64)); err != nil {
		return nil, domain.ErrBudgetLimit
	}

	row, err := u.repo.UpsertBudget(ctx, postgres.UpsertBudgetParams{
		UserID:       userID,
		Tag:          tag,
		MonthlyLimit: limit,
	})
	if err != nil {
		return nil, err
	}

	return &domain.Budget{
		ID:           row.ID,
		UserID:       row.UserID,
		Tag:          row.Tag,
		MonthlyLimit: row.MonthlyLimit,
		CreatedAt:    row.CreatedAt.Time,
	}, nil
}

func (u *budgetUseCase) DeleteBudget(ctx context.Context, userID, budgetID uuid.UUID) error {
	return u.repo.DeleteBudget(ctx, postgres.DeleteBudgetParams{
		ID:     budgetID,
		UserID: userID,
	})
}
