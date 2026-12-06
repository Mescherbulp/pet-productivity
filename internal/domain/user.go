package domain

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/mescherbulp/pet-productivity/internal/repository/postgres"
)

// Ошибки аутентификации, которые хендлеры умеют превращать в HTTP-статусы.
var (
	ErrInvalidEmail       = errors.New("введите корректный email")
	ErrPasswordTooShort   = errors.New("пароль должен быть не короче 8 символов")
	ErrPasswordTooLong    = errors.New("пароль слишком длинный")
	ErrEmailTaken         = errors.New("пользователь с таким email уже существует")
	ErrInvalidCredentials = errors.New("неверный email или пароль")
)

// Структура, которую мы будем отдавать наружу (в HTTP хендлеры)
type User struct {
	ID        uuid.UUID `json:"id"`
	Email     string    `json:"email"`
	CreatedAt time.Time `json:"created_at"`
}

// UserRepository - интерфейс для работы с БД.
// Обрати внимание: он использует типы, сгенерированные sqlc!
type UserRepository interface {
	CreateUser(ctx context.Context, arg postgres.CreateUserParams) (postgres.User, error)
	GetUserByEmail(ctx context.Context, email string) (postgres.User, error)
}

// AuthUseCase - интерфейс нашей бизнес-логики
type AuthUseCase interface {
	Register(ctx context.Context, email, password string) (*User, error)
	Login(ctx context.Context, email, password string) (string, error) // возвращает JWT токен
}
