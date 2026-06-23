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

// Интерфейс репозитория (БД)
type FinanceRepository interface {
	CreateTransaction(ctx context.Context, arg postgres.CreateTransactionParams) (postgres.Transaction, error)
	ListTransactions(ctx context.Context, arg postgres.ListTransactionsParams) ([]postgres.Transaction, error)
	ListAllTransactions(ctx context.Context, userID uuid.UUID) ([]postgres.Transaction, error)
}

// Интерфейс бизнес-логики
type FinanceUseCase interface {
	ParseAndAdd(ctx context.Context, userID uuid.UUID, input string) (*Transaction, error)
	// Добавляем получение списка:
	GetTransactions(ctx context.Context, userID uuid.UUID, limit, offset int32) ([]Transaction, error)
	GetAllTransactions(ctx context.Context, userID uuid.UUID) ([]Transaction, error)

	DeleteTransaction(ctx context.Context, userID, txID uuid.UUID) error
	SuggestTags(ctx context.Context, userID uuid.UUID, input string) ([]string, error)
}
