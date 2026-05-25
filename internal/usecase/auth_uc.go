package usecase

import (
	"context"
	"errors"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"

	"github.com/mescherbulp/pet-productivity/internal/domain"
	"github.com/mescherbulp/pet-productivity/internal/repository/postgres"
)

type authUseCase struct {
	userRepo  domain.UserRepository
	jwtSecret string
}

// NewAuthUseCase - конструктор (Dependency Injection)
func NewAuthUseCase(repo domain.UserRepository, secret string) domain.AuthUseCase {
	return &authUseCase{
		userRepo:  repo,
		jwtSecret: secret,
	}
}

func (u *authUseCase) Register(ctx context.Context, email, password string) (*domain.User, error) {
	// 1. Хешируем пароль
	hashedBytes, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}

	// 2. Сохраняем в БД через интерфейс
	pgUser, err := u.userRepo.CreateUser(ctx, postgres.CreateUserParams{
		Email:        email,
		PasswordHash: string(hashedBytes),
	})
	if err != nil {
		// Здесь можно обработать ошибку дубликата email (unique constraint)
		return nil, err
	}

	// 3. Возвращаем доменную сущность без хеша пароля
	return &domain.User{
		ID:        pgUser.ID,
		Email:     pgUser.Email,
		CreatedAt: pgUser.CreatedAt.Time,
	}, nil
}

func (u *authUseCase) Login(ctx context.Context, email, password string) (string, error) {
	// 1. Ищем пользователя по email
	pgUser, err := u.userRepo.GetUserByEmail(ctx, email)
	if err != nil {
		return "", errors.New("invalid email or password") // Не говорим, что именно не так (в целях безопасности)
	}

	// 2. Сравниваем пароль с хешем
	err = bcrypt.CompareHashAndPassword([]byte(pgUser.PasswordHash), []byte(password))
	if err != nil {
		return "", errors.New("invalid email or password")
	}

	// 3. Генерируем JWT токен
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"user_id": pgUser.ID.String(),
		"exp":     time.Now().Add(30 * 24 * time.Hour).Unix(), // Токен живет 30 дней
	})

	tokenString, err := token.SignedString([]byte(u.jwtSecret))
	if err != nil {
		return "", err
	}

	return tokenString, nil
}