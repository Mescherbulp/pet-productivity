package usecase

import (
	"context"
	"errors"
	"net/mail"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5/pgconn"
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

func normalizeEmail(email string) string {
	return strings.ToLower(strings.TrimSpace(email))
}

func isValidEmail(email string) bool {
	addr, err := mail.ParseAddress(email)
	if err != nil || addr.Address != email {
		return false
	}

	// Требуем точку в домене, иначе «a@b» проходит RFC-проверку, но это не почта.
	at := strings.LastIndex(email, "@")
	if at < 1 {
		return false
	}
	domain := email[at+1:]
	return strings.Contains(domain, ".") && !strings.HasPrefix(domain, ".") && !strings.HasSuffix(domain, ".")
}

func (u *authUseCase) Register(ctx context.Context, email, password string) (*domain.User, error) {
	email = normalizeEmail(email)
	if !isValidEmail(email) {
		return nil, domain.ErrInvalidEmail
	}
	if utf8.RuneCountInString(password) < 8 {
		return nil, domain.ErrPasswordTooShort
	}
	if len(password) > 72 {
		// bcrypt не принимает пароли длиннее 72 байт
		return nil, domain.ErrPasswordTooLong
	}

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
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return nil, domain.ErrEmailTaken
		}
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
	pgUser, err := u.userRepo.GetUserByEmail(ctx, normalizeEmail(email))
	if err != nil {
		return "", domain.ErrInvalidCredentials
	}

	// 2. Сравниваем пароль с хешем
	err = bcrypt.CompareHashAndPassword([]byte(pgUser.PasswordHash), []byte(password))
	if err != nil {
		return "", domain.ErrInvalidCredentials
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
