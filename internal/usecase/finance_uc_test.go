package usecase

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/mescherbulp/pet-productivity/internal/domain"
	"github.com/mescherbulp/pet-productivity/internal/repository/postgres"
)

type fakeFinanceRepo struct {
	created     postgres.CreateTransactionParams
	listParams  postgres.ListTransactionsPageParams
	listRows    []postgres.Transaction
	tags        []postgres.ListTagsRow
	allRows     []postgres.Transaction
	createError error
	dayParams   postgres.GetDaySummaryParams
	dayRow      postgres.GetDaySummaryRow
}

func (f *fakeFinanceRepo) CreateTransaction(ctx context.Context, arg postgres.CreateTransactionParams) (postgres.Transaction, error) {
	f.created = arg
	if f.createError != nil {
		return postgres.Transaction{}, f.createError
	}
	return postgres.Transaction{
		ID:          uuid.New(),
		UserID:      arg.UserID,
		Amount:      arg.Amount,
		Description: arg.Description,
		Tags:        arg.Tags,
		CreatedAt:   pgtype.Timestamptz{Time: time.Now(), Valid: true},
	}, nil
}

func (f *fakeFinanceRepo) ListTransactionsPage(ctx context.Context, arg postgres.ListTransactionsPageParams) ([]postgres.Transaction, error) {
	f.listParams = arg
	return f.listRows, nil
}

func (f *fakeFinanceRepo) ListAllTransactions(ctx context.Context, userID uuid.UUID) ([]postgres.Transaction, error) {
	return f.allRows, nil
}

func (f *fakeFinanceRepo) ListTags(ctx context.Context, userID uuid.UUID) ([]postgres.ListTagsRow, error) {
	return f.tags, nil
}

func (f *fakeFinanceRepo) GetDaySummary(ctx context.Context, arg postgres.GetDaySummaryParams) (postgres.GetDaySummaryRow, error) {
	f.dayParams = arg
	return f.dayRow, nil
}

func mustNumeric(t *testing.T, value string) pgtype.Numeric {
	t.Helper()
	var n pgtype.Numeric
	if err := n.Scan(value); err != nil {
		t.Fatalf("scan numeric %q: %v", value, err)
	}
	return n
}

func TestParseAndAdd(t *testing.T) {
	userID := uuid.New()
	repo := &fakeFinanceRepo{}
	uc := NewFinanceUseCase(repo)

	tx, err := uc.ParseAndAdd(context.Background(), userID, "-150.50 Кофе #еда #еда #утро")
	if err != nil {
		t.Fatalf("ParseAndAdd returned error: %v", err)
	}

	if tx.Amount != -150.5 {
		t.Errorf("amount = %v, want -150.5", tx.Amount)
	}
	if tx.Description != "Кофе" {
		t.Errorf("description = %q, want %q", tx.Description, "Кофе")
	}
	if len(tx.Tags) != 2 || tx.Tags[0] != "еда" || tx.Tags[1] != "утро" {
		t.Errorf("tags = %v, want [еда утро]", tx.Tags)
	}
	if repo.created.UserID != userID {
		t.Errorf("repo userID = %v, want %v", repo.created.UserID, userID)
	}
}

func TestParseAndAddRejectsInvalidInput(t *testing.T) {
	uc := NewFinanceUseCase(&fakeFinanceRepo{})

	for _, input := range []string{"", "Кофе", "-150", "abc Кофе"} {
		if _, err := uc.ParseAndAdd(context.Background(), uuid.New(), input); err == nil {
			t.Errorf("input %q: expected error, got nil", input)
		}
	}
}

func TestGetTransactionsSetsHasMoreAndTrimsExtraRow(t *testing.T) {
	userID := uuid.New()
	now := time.Now()
	repo := &fakeFinanceRepo{
		listRows: []postgres.Transaction{
			{ID: uuid.New(), UserID: userID, Amount: mustNumeric(t, "-100"), CreatedAt: pgtype.Timestamptz{Time: now, Valid: true}},
			{ID: uuid.New(), UserID: userID, Amount: mustNumeric(t, "-200"), CreatedAt: pgtype.Timestamptz{Time: now.Add(-time.Hour), Valid: true}},
			{ID: uuid.New(), UserID: userID, Amount: mustNumeric(t, "-300"), CreatedAt: pgtype.Timestamptz{Time: now.Add(-2 * time.Hour), Valid: true}},
		},
	}
	uc := NewFinanceUseCase(repo)

	page, err := uc.GetTransactions(context.Background(), userID, domain.TransactionQuery{Limit: 2})
	if err != nil {
		t.Fatalf("GetTransactions returned error: %v", err)
	}

	if len(page.Transactions) != 2 {
		t.Errorf("transactions = %d, want 2", len(page.Transactions))
	}
	if !page.HasMore {
		t.Error("hasMore = false, want true")
	}
	if repo.listParams.PageLimit != 3 {
		t.Errorf("page limit = %d, want limit+1 = 3", repo.listParams.PageLimit)
	}
	if repo.listParams.HasCursor {
		t.Error("hasCursor = true, want false without cursor")
	}
}

func TestGetTransactionsPassesCursor(t *testing.T) {
	userID := uuid.New()
	before := time.Now().Add(-time.Hour)
	beforeID := uuid.New()
	repo := &fakeFinanceRepo{}
	uc := NewFinanceUseCase(repo)

	_, err := uc.GetTransactions(context.Background(), userID, domain.TransactionQuery{
		Tag:      "еда",
		Before:   before,
		BeforeID: beforeID,
		Limit:    50,
	})
	if err != nil {
		t.Fatalf("GetTransactions returned error: %v", err)
	}

	if !repo.listParams.HasCursor {
		t.Error("hasCursor = false, want true")
	}
	if repo.listParams.Tag != "еда" {
		t.Errorf("tag = %q, want %q", repo.listParams.Tag, "еда")
	}
	if repo.listParams.BeforeID != beforeID {
		t.Errorf("beforeID = %v, want %v", repo.listParams.BeforeID, beforeID)
	}
	if !repo.listParams.BeforeTime.Equal(before) {
		t.Errorf("beforeTime = %v, want %v", repo.listParams.BeforeTime, before)
	}
}

func TestGetTransactionsClampsLimit(t *testing.T) {
	repo := &fakeFinanceRepo{}
	uc := NewFinanceUseCase(repo)

	if _, err := uc.GetTransactions(context.Background(), uuid.New(), domain.TransactionQuery{Limit: 500}); err != nil {
		t.Fatalf("GetTransactions returned error: %v", err)
	}
	if repo.listParams.PageLimit != 101 {
		t.Errorf("page limit = %d, want clamped limit+1 = 101", repo.listParams.PageLimit)
	}
}

func TestAutoPredictTags(t *testing.T) {
	cases := []struct {
		description string
		want        string
	}{
		{"Кофе с друзьями", "еда"},
		{"Заправка на Лукойле", "авто"},
		{"Аптека и витамины", "здоровье"},
	}

	for _, tc := range cases {
		tags := autoPredictTags(tc.description)
		if !containsTag(tags, tc.want) {
			t.Errorf("autoPredictTags(%q) = %v, want tag %q", tc.description, tags, tc.want)
		}
	}
}

func TestGetDaySummaryPassesBoundsAndReturnsTotals(t *testing.T) {
	userID := uuid.New()
	start := time.Date(2026, time.December, 3, 0, 0, 0, 0, time.UTC)
	end := start.AddDate(0, 0, 1)
	repo := &fakeFinanceRepo{dayRow: postgres.GetDaySummaryRow{Income: 5000, Expense: 1250.5}}
	uc := NewFinanceUseCase(repo)

	summary, err := uc.GetDaySummary(context.Background(), userID, start, end)
	if err != nil {
		t.Fatalf("GetDaySummary returned error: %v", err)
	}

	if summary.Income != 5000 || summary.Expense != 1250.5 {
		t.Errorf("summary = %+v, want income 5000 expense 1250.5", summary)
	}
	if !repo.dayParams.StartTime.Time.Equal(start) || !repo.dayParams.EndTime.Time.Equal(end) {
		t.Errorf("bounds = %v..%v, want %v..%v",
			repo.dayParams.StartTime.Time, repo.dayParams.EndTime.Time, start, end)
	}
	if repo.dayParams.UserID != userID {
		t.Errorf("user = %v, want %v", repo.dayParams.UserID, userID)
	}
}
