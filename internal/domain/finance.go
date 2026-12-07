package domain

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/mescherbulp/pet-productivity/internal/repository/postgres"
)

// Доменная сущность
type Transaction struct {
	ID          uuid.UUID `json:"id"`
	UserID      uuid.UUID `json:"-"` // Скрываем user_id от фронтенда (он и так знает, чьи это данные)
	Amount      float64   `json:"amount"`
	Description string    `json:"description"`
	Tags        []string  `json:"tags"`
	CreatedAt   time.Time `json:"created_at"`
}

// TransactionPage — страница ленты трат с курсором для подгрузки более старых записей.
type TransactionPage struct {
	Transactions []Transaction `json:"transactions"`
	HasMore      bool          `json:"has_more"`
}

// TransactionQuery — фильтры для ленты.
type TransactionQuery struct {
	Tag      string
	Before   time.Time
	BeforeID uuid.UUID
	Limit    int32
}

// TagCount — тег и количество трат с ним (для облака тегов).
type TagCount struct {
	Tag   string `json:"tag"`
	Count int32  `json:"count"`
}

// DaySummary — суммы по одному дню для разделителя в ленте.
type DaySummary struct {
	Income  float64 `json:"income"`
	Expense float64 `json:"expense"`
}

// Интерфейс репозитория (БД)
type FinanceRepository interface {
	CreateTransaction(ctx context.Context, arg postgres.CreateTransactionParams) (postgres.Transaction, error)
	ListTransactionsPage(ctx context.Context, arg postgres.ListTransactionsPageParams) ([]postgres.Transaction, error)
	ListAllTransactions(ctx context.Context, userID uuid.UUID) ([]postgres.Transaction, error)
	ListTags(ctx context.Context, userID uuid.UUID) ([]postgres.ListTagsRow, error)
	GetDaySummary(ctx context.Context, arg postgres.GetDaySummaryParams) (postgres.GetDaySummaryRow, error)
}

// Интерфейс бизнес-логики
type FinanceUseCase interface {
	ParseAndAdd(ctx context.Context, userID uuid.UUID, input string) (*Transaction, error)
	GetTransactions(ctx context.Context, userID uuid.UUID, query TransactionQuery) (*TransactionPage, error)
	GetAllTransactions(ctx context.Context, userID uuid.UUID) ([]Transaction, error)
	GetTags(ctx context.Context, userID uuid.UUID) ([]TagCount, error)
	GetDaySummary(ctx context.Context, userID uuid.UUID, startTime, endTime time.Time) (*DaySummary, error)

	DeleteTransaction(ctx context.Context, userID, txID uuid.UUID) error
	SuggestTags(ctx context.Context, userID uuid.UUID, input string) ([]string, error)
}
