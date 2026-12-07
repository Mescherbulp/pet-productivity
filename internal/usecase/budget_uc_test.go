package usecase

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/mescherbulp/pet-productivity/internal/domain"
	"github.com/mescherbulp/pet-productivity/internal/repository/postgres"
)

type fakeBudgetRepo struct {
	tags         []postgres.ListTagsRow
	listParams   postgres.ListBudgetsParams
	upsertParams postgres.UpsertBudgetParams
	deleteParams postgres.DeleteBudgetParams
	listRows     []postgres.ListBudgetsRow
}

func (f *fakeBudgetRepo) ListBudgets(ctx context.Context, arg postgres.ListBudgetsParams) ([]postgres.ListBudgetsRow, error) {
	f.listParams = arg
	return f.listRows, nil
}

func (f *fakeBudgetRepo) UpsertBudget(ctx context.Context, arg postgres.UpsertBudgetParams) (postgres.UpsertBudgetRow, error) {
	f.upsertParams = arg
	return postgres.UpsertBudgetRow{
		ID:           uuid.New(),
		UserID:       arg.UserID,
		Tag:          arg.Tag,
		MonthlyLimit: 20000,
		CreatedAt:    pgtype.Timestamptz{Time: time.Now(), Valid: true},
	}, nil
}

func (f *fakeBudgetRepo) DeleteBudget(ctx context.Context, arg postgres.DeleteBudgetParams) error {
	f.deleteParams = arg
	return nil
}

func (f *fakeBudgetRepo) ListTags(ctx context.Context, userID uuid.UUID) ([]postgres.ListTagsRow, error) {
	return f.tags, nil
}

func TestSetBudgetValidatesTagAndLimit(t *testing.T) {
	uc := NewBudgetUseCase(&fakeBudgetRepo{})

	if _, err := uc.SetBudget(context.Background(), uuid.New(), "  ", 1000); !errors.Is(err, domain.ErrBudgetTagRequired) {
		t.Errorf("empty tag error = %v, want ErrBudgetTagRequired", err)
	}
	if _, err := uc.SetBudget(context.Background(), uuid.New(), "еда", 0); !errors.Is(err, domain.ErrBudgetLimit) {
		t.Errorf("zero limit error = %v, want ErrBudgetLimit", err)
	}

	repo := &fakeBudgetRepo{tags: []postgres.ListTagsRow{{Tag: "еда", Count: 3}}}
	uc = NewBudgetUseCase(repo)
	if _, err := uc.SetBudget(context.Background(), uuid.New(), "авто", 1000); !errors.Is(err, domain.ErrBudgetTagNotFound) {
		t.Errorf("unknown tag error = %v, want ErrBudgetTagNotFound", err)
	}
}

func TestSetBudgetTrimsHashAndUpserts(t *testing.T) {
	userID := uuid.New()
	repo := &fakeBudgetRepo{tags: []postgres.ListTagsRow{{Tag: "еда", Count: 3}}}
	uc := NewBudgetUseCase(repo)

	budget, err := uc.SetBudget(context.Background(), userID, " #еда ", 20000)
	if err != nil {
		t.Fatalf("SetBudget returned error: %v", err)
	}

	if repo.upsertParams.Tag != "еда" {
		t.Errorf("upsert tag = %q, want %q", repo.upsertParams.Tag, "еда")
	}
	if repo.upsertParams.UserID != userID {
		t.Errorf("upsert user = %v, want %v", repo.upsertParams.UserID, userID)
	}
	limit, err := repo.upsertParams.MonthlyLimit.Float64Value()
	if err != nil {
		t.Fatalf("limit is not numeric: %v", err)
	}
	if limit.Float64 != 20000 {
		t.Errorf("upsert limit = %v, want 20000", limit.Float64)
	}
	if budget == nil || budget.Tag != "еда" {
		t.Errorf("budget = %v, want tag 'еда'", budget)
	}
}

func TestGetBudgetsPassesBoundsAndMapsSpent(t *testing.T) {
	userID := uuid.New()
	monthStart := time.Date(2026, time.December, 1, 0, 0, 0, 0, time.UTC)
	monthEnd := monthStart.AddDate(0, 1, 0)
	repo := &fakeBudgetRepo{
		listRows: []postgres.ListBudgetsRow{{
			ID:           uuid.New(),
			UserID:       userID,
			Tag:          "еда",
			MonthlyLimit: 20000,
			Spent:        15250.5,
			CreatedAt:    pgtype.Timestamptz{Time: time.Now(), Valid: true},
		}},
	}
	uc := NewBudgetUseCase(repo)

	budgets, err := uc.GetBudgets(context.Background(), userID, monthStart, monthEnd)
	if err != nil {
		t.Fatalf("GetBudgets returned error: %v", err)
	}

	if len(budgets) != 1 || budgets[0].Spent != 15250.5 {
		t.Errorf("budgets = %+v, want one row with spent 15250.5", budgets)
	}
	if !repo.listParams.StartTime.Time.Equal(monthStart) || !repo.listParams.EndTime.Time.Equal(monthEnd) {
		t.Errorf("bounds = %v..%v, want %v..%v",
			repo.listParams.StartTime.Time, repo.listParams.EndTime.Time, monthStart, monthEnd)
	}
}

func TestDeleteBudgetPassesOwnership(t *testing.T) {
	userID := uuid.New()
	budgetID := uuid.New()
	repo := &fakeBudgetRepo{}
	uc := NewBudgetUseCase(repo)

	if err := uc.DeleteBudget(context.Background(), userID, budgetID); err != nil {
		t.Fatalf("DeleteBudget returned error: %v", err)
	}
	if repo.deleteParams.ID != budgetID || repo.deleteParams.UserID != userID {
		t.Errorf("delete params = %+v, want id %v user %v", repo.deleteParams, budgetID, userID)
	}
}
